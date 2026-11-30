import { err, ok, parseVault, reconcile, serializeVault, validateAppConfig } from '../../core';
import type {
  AppConfig,
  DiskFile,
  IsoDate,
  ReconcileReport,
  RelPath,
  Result,
  Vault,
} from '../../core';
import type { SessionError, StorageError } from '../errors';
import type { AdapterCapabilities, FileVersion, VaultAdapter } from '../types';
import { writeAddedFiles } from './add-documents';
import type { AddOptions, FileLike } from './add-documents';
import { createEmptyVault } from './empty-vault';

export type SessionResult<T> = Result<T, SessionError>;

export interface SessionContext {
  /** Reserved for UI selectors; the session does not read it. */
  today: IsoDate;
  /** Epoch milliseconds (createdAt, backup and conflict names). */
  now: () => number;
  /** Ids for reconcile, the empty vault and new documents. */
  nextId: () => string;
}

export interface VaultSession {
  readonly vault: Vault;
  readonly report: ReconcileReport;
  readonly capabilities: AdapterCapabilities;
  /** The version read or last written, or null when no file existed. Hashes only. */
  readonly expectedVersion: FileVersion | null;
  readonly pendingVault: Vault | null;
  readonly hasUnsavedChanges: boolean;
  save(next: Vault): Promise<SessionResult<void>>;
  reload(): Promise<SessionResult<void>>;
  resolveConflict(choice: 'reload' | 'keep-copy'): Promise<SessionResult<void>>;
  readFile(path: RelPath): Promise<Result<Blob, StorageError>>;
  /** Creates folders only. Never writes, moves or removes a file. `UNSUPPORTED` without `createFolders`. */
  createFolders(paths: RelPath[]): Promise<SessionResult<void>>;
  addDocuments(
    files: readonly FileLike[],
    opts: AddOptions,
  ): Promise<SessionResult<{ documentIds: string[] }>>;
  close(): void;
}

interface Loaded {
  vault: Vault;
  report: ReconcileReport;
  expected: FileVersion | null;
}

/** The shared load routine of `openSession` and `reload` (Req 13.1, 14.12). */
async function load(
  adapter: VaultAdapter,
  config: AppConfig,
  ctx: SessionContext,
): Promise<SessionResult<Loaded>> {
  const read = await adapter.readVault();
  if (!read.ok) return err(read.error);

  let vault: Vault;
  let expected: FileVersion | null = null;
  if (read.value === null) {
    vault = createEmptyVault(config, ctx);
  } else {
    // Core `parseVault` runs `migrate` itself, so older schema versions are accepted here.
    const parsed = parseVault(read.value.text);
    if (!parsed.ok) {
      const e = parsed.error;
      return err({
        code: 'INVALID_VAULT',
        cause: e.code,
        ...(e.pointer === undefined ? {} : { pointer: e.pointer }),
      });
    }
    vault = parsed.value;
    expected = read.value.version;
  }
  if (vault.app !== config.id) return err('WRONG_APP');

  const listed = await adapter.listFiles();
  if (!listed.ok) return err(listed.error);
  const disk: DiskFile[] = listed.value.map((f) => ({
    path: f.path,
    name: f.name,
    size: f.size,
    lastModified: f.lastModified,
  }));
  const rec = reconcile(vault, disk, { categories: config.categories, nextId: ctx.nextId });
  return ok({ vault: rec.vault, report: rec.report, expected });
}

export async function openSession(
  adapter: VaultAdapter,
  config: AppConfig,
  ctx: SessionContext,
): Promise<SessionResult<VaultSession>> {
  // A mismatch is a programmer error, so it is checked first (Req 13.7).
  if (!validateAppConfig(config).ok || adapter.dataDir !== config.dataDir) return err('UNSUPPORTED');

  const first = await load(adapter, config, ctx);
  if (!first.ok) return err(first.error);

  let state: Loaded = first.value;
  let pendingVault: Vault | null = null;
  let hasUnsavedChanges = false;
  let closed = false;

  // Jobs run one at a time, in call order. A failed job never blocks later ones (Req 14.2, 14.6).
  let tail: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  // The text of this session's last successful write, kept until it has been preserved or is still on disk.
  let lastSaved: { text: string; sha256: string } | null = null;

  /** Reloads from disk and replaces the session state. Clears any pending edit. */
  const applyLoad = async (): Promise<SessionResult<void>> => {
    const next = await load(adapter, config, ctx);
    if (!next.ok) return err(next.error);
    state = next.value;
    pendingVault = null;
    hasUnsavedChanges = false;
    return ok(undefined);
  };

  /**
   * When the disk no longer holds the last saved text, writes that text as a conflict copy,
   * then forgets it so repeated reloads make no duplicates. A failure keeps it (Req 14.9, P29).
   */
  const preserveLastSaved = async (diskDiffers?: boolean): Promise<SessionResult<void>> => {
    if (lastSaved === null) return ok(undefined);
    let differs = diskDiffers;
    if (differs === undefined) {
      const read = await adapter.readVault();
      if (!read.ok) return err(read.error);
      differs = read.value === null || read.value.version.sha256 !== lastSaved.sha256;
    }
    if (!differs) return ok(undefined);
    const copy = await adapter.writeConflictCopy(lastSaved.text);
    if (!copy.ok) return err(copy.error);
    lastSaved = null;
    return ok(undefined);
  };

  /** The body of a save job. Callers run it inside `enqueue`. */
  const saveNow = async (next: Vault): Promise<SessionResult<void>> => {
    const text = serializeVault(next);
    // `expected` is read here, when the job starts (Req 14.6).
    const written = await adapter.writeVault(text, state.expected);
    if (!written.ok) {
      pendingVault = written.error === 'CONFLICT' ? next : pendingVault;
      hasUnsavedChanges = true;
      if (written.error === 'CONFLICT') {
        // Best effort: resolveConflict retries a failed copy.
        await preserveLastSaved(true);
      }
      return err(written.error);
    }
    const outcome = written.value;
    if (outcome.kind === 'downloaded') {
      state = { ...state, vault: next };
    } else {
      state = { ...state, vault: next, expected: outcome.version };
      lastSaved = { text, sha256: outcome.version.sha256 };
    }
    pendingVault = null;
    hasUnsavedChanges = false;
    return ok(undefined);
  };

  const session: VaultSession = {
    get vault() {
      return state.vault;
    },
    get report() {
      return state.report;
    },
    capabilities: adapter.capabilities,
    get expectedVersion() {
      return state.expected;
    },
    get pendingVault() {
      return pendingVault;
    },
    get hasUnsavedChanges() {
      return hasUnsavedChanges;
    },
    save: (next) =>
      enqueue(async (): Promise<SessionResult<void>> => {
        if (closed) return err('SESSION_CLOSED');
        return saveNow(next);
      }),
    // The whole job (file writes, record building, save) is one queue entry, so a reload or
    // another save cannot run between the file writes and the save (D-23, P6).
    addDocuments: (files, opts) =>
      enqueue(async (): Promise<SessionResult<{ documentIds: string[] }>> => {
        if (closed) return err('SESSION_CLOSED');
        const added = await writeAddedFiles(adapter, config, ctx.nextId, files, opts);
        if (!added.ok) return err(added.error);
        const { documents, error } = added.value;
        const documentIds = documents.map((d) => d.id);
        if (documents.length === 0) return error === null ? ok({ documentIds }) : err(error);
        const next: Vault = { ...state.vault, documents: [...state.vault.documents, ...documents] };
        const saved = await saveNow(next);
        if (!saved.ok) {
          // Keep the new documents in memory so the written files stay linked (Req 15.13).
          state = { ...state, vault: next };
          hasUnsavedChanges = true;
          return err(saved.error);
        }
        return error === null ? ok({ documentIds }) : err(error);
      }),
    reload: () =>
      enqueue(async (): Promise<SessionResult<void>> => {
        if (closed) return err('SESSION_CLOSED');
        const kept = await preserveLastSaved();
        if (!kept.ok) return kept;
        return applyLoad();
      }),
    resolveConflict: (choice) =>
      enqueue(async (): Promise<SessionResult<void>> => {
        if (closed) return err('SESSION_CLOSED');
        const pending = pendingVault;
        if (pending === null) return err('NOT_FOUND');
        if (choice === 'keep-copy') {
          const copy = await adapter.writeConflictCopy(serializeVault(pending));
          if (!copy.ok) return err(copy.error);
        }
        const kept = await preserveLastSaved();
        if (!kept.ok) return kept;
        return applyLoad();
      }),
    readFile: (path) => adapter.readFile(path),
    createFolders: async (paths) => {
      if (closed) return err('SESSION_CLOSED');
      return adapter.createFolders(paths);
    },
    close() {
      closed = true;
    },
  };
  return ok(session);
}
