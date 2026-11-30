// One save algorithm for every adapter that writes straight to a folder (D-5, D-22).
import { err, ok, toRelPath } from '../core';
import type { RelPath, Result } from '../core';
import { compareBackupNames, nextBackupName, parseBackupName } from './backup-names';
import type { StorageError } from './errors';
import type { FileStore } from './file-store';
import { DEFAULT_MAX_FILES, planScan, resolveEntries } from './scan';
import type { ScanMeta } from './scan';
import type {
  AdapterCapabilities,
  AdapterDeps,
  FileEntry,
  FileVersion,
  VaultAdapter,
  WriteOutcome,
} from './types';

const MAX_BACKUPS = 10;
const MAX_NAME_RETRIES = 3;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const isPermission = (e: StorageError): boolean =>
  e === 'PERMISSION_DENIED' || e === 'PERMISSION_PROMPT_NEEDED';

function rel(path: string): Result<RelPath, StorageError> {
  const r = toRelPath(path);
  return r.ok ? ok(r.value) : err('UNSUPPORTED');
}

export class DirectAdapter implements VaultAdapter {
  readonly kind: 'fs-access' | 'memory';
  readonly capabilities: AdapterCapabilities;
  readonly displayName: string;
  private readonly store: FileStore;
  private readonly deps: AdapterDeps;
  private readonly dataDir: string;

  constructor(args: {
    kind: 'fs-access' | 'memory';
    store: FileStore;
    displayName: string;
    capabilities: AdapterCapabilities;
    deps: AdapterDeps;
  }) {
    this.kind = args.kind;
    this.store = args.store;
    this.displayName = args.displayName;
    this.capabilities = args.capabilities;
    this.deps = args.deps;
    this.dataDir = args.deps.dataDir;
  }

  private get vaultPath(): string {
    return `${this.dataDir}/vault.json`;
  }

  async listFiles(opts?: { maxFiles?: number }): Promise<Result<FileEntry[], StorageError>> {
    const cap = opts?.maxFiles ?? DEFAULT_MAX_FILES;
    const walked = await this.store.walk(cap);
    if (!walked.ok) return walked;
    const planned = planScan(walked.value, this.dataDir, cap);
    if (!planned.ok) return err(planned.error);
    const refs = planned.value.flatMap((p) => p.refs);
    const stats = await this.store.stat(refs);
    if (!stats.ok) return stats;
    return ok(resolveEntries(planned.value, stats.value as ReadonlyMap<unknown, ScanMeta>));
  }

  async readFile(path: RelPath): Promise<Result<Blob, StorageError>> {
    return this.store.blob(path);
  }

  async readVault(): Promise<Result<{ text: string; version: FileVersion } | null, StorageError>> {
    const p = rel(this.vaultPath);
    if (!p.ok) return p;
    const r = await this.store.read(p.value);
    if (!r.ok) return r.error === 'NOT_FOUND' ? ok(null) : r;
    const { bytes, lastModified } = r.value;
    const sha256 = await this.deps.sha256(bytes);
    return ok({
      text: decoder.decode(bytes),
      version: { lastModified, size: bytes.length, sha256 },
    });
  }

  async writeVault(
    text: string,
    expected: FileVersion | null,
  ): Promise<Result<WriteOutcome, StorageError>> {
    const vp = rel(this.vaultPath);
    if (!vp.ok) return vp;
    const current = await this.store.read(vp.value);
    let existing: Uint8Array | null = null;
    if (current.ok) existing = current.value.bytes;
    else if (current.error !== 'NOT_FOUND') return current;

    if (existing === null) {
      if (expected !== null) return err('CONFLICT');
    } else {
      if (expected === null) return err('CONFLICT');
      // Always compare content: a touch-only change passes, a same-size same-time edit does not.
      const hash = await this.deps.sha256(existing);
      if (hash !== expected.sha256) return err('CONFLICT');
      const backed = await this.backup(existing);
      if (!backed.ok) return backed;
    }

    const bytes = encoder.encode(text);
    const written = await this.store.writeAtomic(vp.value, bytes, 'replace');
    if (!written.ok) {
      const e = written.error;
      return err(isPermission(e) || e === 'QUOTA_EXCEEDED' ? e : 'WRITE_FAILED');
    }
    const version: FileVersion = {
      lastModified: written.value.lastModified,
      size: bytes.length,
      sha256: await this.deps.sha256(bytes),
    };
    return ok(
      this.capabilities.write === 'memory'
        ? { kind: 'in-memory', version }
        : { kind: 'written', version },
    );
  }

  /** Copies the bytes already read into backups/, then rotates. Failure leaves vault.json untouched. */
  private async backup(bytes: Uint8Array): Promise<Result<void, StorageError>> {
    const dir = rel(`${this.dataDir}/backups`);
    if (!dir.ok) return err('BACKUP_FAILED');
    const listed = await this.store.list(dir.value);
    if (!listed.ok) return err(isPermission(listed.error) ? listed.error : 'BACKUP_FAILED');
    // nextBackupName returns null past 999 names in one stamp: that maps to BACKUP_FAILED.
    const name = nextBackupName(this.deps.now(), listed.value);
    if (name === null) return err('BACKUP_FAILED');
    const target = rel(`${this.dataDir}/backups/${name}`);
    if (!target.ok) return err('BACKUP_FAILED');
    const w = await this.store.writeAtomic(target.value, bytes, 'create-only');
    if (!w.ok) return err(isPermission(w.error) ? w.error : 'BACKUP_FAILED');

    const names = [...listed.value, name]
      .filter((n) => parseBackupName(n) !== null)
      .sort(compareBackupNames);
    for (const old of names.slice(0, Math.max(0, names.length - MAX_BACKUPS))) {
      const p = rel(`${this.dataDir}/backups/${old}`);
      if (p.ok) await this.store.remove(p.value); // failure ignored; the next save retries
    }
    return ok(undefined);
  }

  async writeConflictCopy(text: string): Promise<Result<RelPath, StorageError>> {
    const dir = rel(`${this.dataDir}/conflicts`);
    if (!dir.ok) return dir;
    const listed = await this.store.list(dir.value);
    if (!listed.ok) return listed;
    const taken = [...listed.value];
    const bytes = encoder.encode(text);
    for (let attempt = 0; attempt <= MAX_NAME_RETRIES; attempt++) {
      const name = nextBackupName(this.deps.now(), taken);
      if (name === null) return err('WRITE_FAILED');
      const target = rel(`${this.dataDir}/conflicts/${name}`);
      if (!target.ok) return target;
      const w = await this.store.writeAtomic(target.value, bytes, 'create-only');
      if (w.ok) return ok(target.value);
      if (w.error !== 'ALREADY_EXISTS') {
        const e = w.error;
        return err(isPermission(e) || e === 'QUOTA_EXCEEDED' ? e : 'WRITE_FAILED');
      }
      taken.push(name);
    }
    return err('WRITE_FAILED');
  }

  async createFolders(paths: RelPath[]): Promise<Result<void, StorageError>> {
    if (!this.capabilities.createFolders) return err('UNSUPPORTED');
    return this.store.mkdirs(paths);
  }

  /** Tail of the addFile queue. Calls run one at a time so the existence check and the create cannot interleave. */
  private addQueue: Promise<unknown> = Promise.resolve();

  addFile(path: RelPath, data: Blob): Promise<Result<FileEntry, StorageError>> {
    const run = this.addQueue.then(() => this.addFileNow(path, data));
    this.addQueue = run.catch(() => undefined);
    return run;
  }

  private async addFileNow(path: RelPath, data: Blob): Promise<Result<FileEntry, StorageError>> {
    if (!this.capabilities.addFiles) return err('UNSUPPORTED');
    const key = path.normalize('NFC').toLowerCase();
    const dataKey = this.dataDir.normalize('NFC').toLowerCase();
    if (key === dataKey || key.startsWith(`${dataKey}/`)) return err('UNSUPPORTED');

    const slash = path.lastIndexOf('/');
    if (slash > 0) {
      const parent = rel(path.slice(0, slash));
      if (!parent.ok) return parent;
      const made = await this.store.mkdirs([parent.value]);
      if (!made.ok) return made;
    }
    // The store removes a file entry it created itself if the write then fails.
    const w = await this.store.writeAtomic(path, data, 'create-only');
    if (!w.ok) return w;
    return ok({
      path,
      name: path.slice(slash + 1),
      size: data.size,
      lastModified: w.value.lastModified,
      type: data.type,
    });
  }
}
