import { err, ok, parseVault, reconcile, validateAppConfig } from '../../core';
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
  reload(): Promise<SessionResult<void>>;
  readFile(path: RelPath): Promise<Result<Blob, StorageError>>;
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
    reload: () =>
      enqueue(async (): Promise<SessionResult<void>> => {
        if (closed) return err('SESSION_CLOSED');
        const next = await load(adapter, config, ctx);
        if (!next.ok) return err(next.error);
        state = next.value;
        pendingVault = null;
        hasUnsavedChanges = false;
        return ok(undefined);
      }),
    readFile: (path) => adapter.readFile(path),
    close() {
      closed = true;
    },
  };
  return ok(session);
}
