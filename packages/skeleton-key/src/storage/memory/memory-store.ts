import { err, ok } from '../../core';
import type { RelPath, Result } from '../../core';
import type { StorageError } from '../errors';
import type { FileStore, StatInfo, StoredFile } from '../file-store';
import type { RawEntry } from '../scan';

export type MemoryFailureOp = 'backup' | 'write' | 'addFile' | 'createFolders' | 'listFiles' | 'readFile';

export interface MemoryFileSeed {
  bytes: Uint8Array | string;
  lastModified?: number;
  type?: string;
}

const encoder = new TextEncoder();

function toBytes(data: Blob | Uint8Array | string): Promise<Uint8Array> | Uint8Array {
  if (typeof data === 'string') return encoder.encode(data);
  if (data instanceof Uint8Array) return data.slice();
  return data.arrayBuffer().then((b) => new Uint8Array(b));
}

/** In-memory FileStore. Keys are raw path strings, so NFC and NFD siblings can coexist. */
export class MemoryStore implements FileStore {
  private readonly files = new Map<string, StoredFile>();
  private readonly folders = new Set<string>();
  private readonly inFlight = new Set<string>();
  private readonly failures = new Map<MemoryFailureOp, StorageError[]>();
  private readonly vaultPath: string;
  private readonly backupsPrefix: string;

  constructor(
    private readonly args: {
      dataDir: string;
      now: () => number;
      seed?: Record<string, MemoryFileSeed>;
    },
  ) {
    this.vaultPath = `${args.dataDir}/vault.json`;
    this.backupsPrefix = `${args.dataDir}/backups/`;
    for (const [path, s] of Object.entries(args.seed ?? {})) {
      const bytes = typeof s.bytes === 'string' ? encoder.encode(s.bytes) : s.bytes.slice();
      this.files.set(path, { bytes, lastModified: s.lastModified ?? args.now(), type: s.type ?? '' });
      this.addAncestors(path);
    }
  }

  // ---- test hooks -------------------------------------------------------

  /** One-shot failure for the next matching operation. */
  failNext(op: MemoryFailureOp, code: StorageError): void {
    const q = this.failures.get(op) ?? [];
    q.push(code);
    this.failures.set(op, q);
  }

  /** Replace vault.json bytes with a new lastModified from the clock. */
  externalReplace(text: string): void {
    const prev = this.files.get(this.vaultPath);
    this.files.set(this.vaultPath, {
      bytes: encoder.encode(text),
      lastModified: Math.max((prev?.lastModified ?? -1) + 1, this.args.now()),
      type: prev?.type ?? '',
    });
    this.addAncestors(this.vaultPath);
  }

  /** Change vault.json lastModified only. */
  touch(): void {
    const prev = this.files.get(this.vaultPath);
    if (!prev) return;
    this.files.set(this.vaultPath, {
      ...prev,
      lastModified: Math.max(prev.lastModified + 1, this.args.now()),
    });
  }

  snapshot(): ReadonlyMap<string, Uint8Array> {
    return new Map([...this.files].map(([k, v]) => [k, v.bytes.slice()]));
  }

  // ---- FileStore --------------------------------------------------------

  async walk(_cap: number): Promise<Result<RawEntry<unknown>[], StorageError>> {
    const f = this.takeFailure('listFiles');
    if (f) return err(f);
    return ok([...this.files.keys()].map((p) => ({ segments: p.split('/'), ref: p })));
  }

  async stat(refs: readonly unknown[]): Promise<Result<Map<unknown, StatInfo>, StorageError>> {
    const out = new Map<unknown, StatInfo>();
    for (const ref of refs) {
      const file = typeof ref === 'string' ? this.files.get(ref) : undefined;
      if (!file || typeof ref !== 'string') return err('NOT_FOUND');
      out.set(ref, {
        size: file.bytes.length,
        lastModified: file.lastModified,
        type: file.type,
        rawName: ref.slice(ref.lastIndexOf('/') + 1),
      });
    }
    return ok(out);
  }

  async read(path: RelPath): Promise<Result<StoredFile, StorageError>> {
    const f = this.files.get(path);
    if (!f) return err('NOT_FOUND');
    return ok({ bytes: f.bytes.slice(), lastModified: f.lastModified, type: f.type });
  }

  async blob(refOrPath: unknown): Promise<Result<Blob, StorageError>> {
    const failure = this.takeFailure('readFile');
    if (failure) return err(failure);
    const f = typeof refOrPath === 'string' ? this.files.get(refOrPath) : undefined;
    if (!f) return err('NOT_FOUND');
    return ok(new Blob([f.bytes.slice()], { type: f.type }));
  }

  async writeAtomic(
    path: RelPath,
    data: Blob | Uint8Array,
    mode: 'replace' | 'create-only',
  ): Promise<Result<{ lastModified: number }, StorageError>> {
    const key: string = path;
    if (mode === 'create-only') {
      if (this.inFlight.has(key) || this.files.has(key) || this.folders.has(key)) {
        return err('ALREADY_EXISTS');
      }
      this.inFlight.add(key);
    }
    try {
      const bytes = await toBytes(data);
      const op: MemoryFailureOp = key.startsWith(this.backupsPrefix)
        ? 'backup'
        : key === this.vaultPath
          ? 'write'
          : 'addFile';
      const failure = this.takeFailure(op);
      if (failure) return err(failure);
      if (this.folders.has(key)) return err(mode === 'create-only' ? 'ALREADY_EXISTS' : 'WRITE_FAILED');
      if (mode === 'create-only' && this.files.has(key)) return err('ALREADY_EXISTS');
      const prev = this.files.get(key);
      const lastModified = Math.max((prev?.lastModified ?? -1) + 1, this.args.now());
      const type = data instanceof Blob ? data.type : (prev?.type ?? '');
      this.files.set(key, { bytes, lastModified, type });
      this.addAncestors(key);
      return ok({ lastModified });
    } finally {
      if (mode === 'create-only') this.inFlight.delete(key);
    }
  }

  async mkdirs(paths: readonly RelPath[]): Promise<Result<void, StorageError>> {
    const failure = this.takeFailure('createFolders');
    if (failure) return err(failure);
    for (const p of paths) {
      if (this.files.has(p)) return err('ALREADY_EXISTS');
    }
    for (const p of paths) {
      this.folders.add(p);
      this.addAncestors(`${p}/x`);
    }
    return ok(undefined);
  }

  async list(dir: RelPath): Promise<Result<string[], StorageError>> {
    const prefix = dir === '' ? '' : `${dir}/`;
    const names: string[] = [];
    for (const key of this.files.keys()) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      if (rest !== '' && !rest.includes('/')) names.push(rest);
    }
    return ok(names);
  }

  async remove(path: RelPath): Promise<Result<void, StorageError>> {
    return this.files.delete(path) ? ok(undefined) : err('NOT_FOUND');
  }

  // ---- internals --------------------------------------------------------

  private takeFailure(op: MemoryFailureOp): StorageError | undefined {
    return this.failures.get(op)?.shift();
  }

  private addAncestors(filePath: string): void {
    const parts = filePath.split('/');
    for (let i = 1; i < parts.length; i++) this.folders.add(parts.slice(0, i).join('/'));
  }
}
