// Read-only adapter over a directory <input> snapshot. Saves are delivered as a download.
import { err, ok } from '../../core';
import type { RelPath, Result } from '../../core';
import type { StorageError } from '../errors';
import type { FileLike } from '../fs-access/types';
import { DEFAULT_MAX_FILES, planScan, resolveEntries } from '../scan';
import type { RawEntry, ScanMeta } from '../scan';
import type {
  AdapterCapabilities,
  AdapterDeps,
  FileEntry,
  FileVersion,
  VaultAdapter,
  WriteOutcome,
} from '../types';

export type DirectoryInputFile = FileLike & { webkitRelativePath: string };

export interface FileInputDeps extends AdapterDeps {
  /** The UI supplies an `<a download>` implementation. */
  download: (name: string, text: string) => void;
}

const VAULT_FILE = 'vault.json';

const CAPABILITIES: AdapterCapabilities = {
  write: 'download',
  createFolders: false,
  addFiles: false,
  backups: false,
  reconnect: false,
};

const fold = (s: string): string => s.normalize('NFC').toLowerCase();

class FileInputAdapterImpl implements VaultAdapter {
  readonly kind = 'file-input' as const;
  readonly capabilities = CAPABILITIES;

  constructor(
    readonly displayName: string,
    private readonly entries: readonly RawEntry<FileLike>[],
    private readonly deps: FileInputDeps,
  ) {}

  async listFiles(opts?: { maxFiles?: number }): Promise<Result<FileEntry[], StorageError>> {
    const planned = planScan(this.entries, this.deps.dataDir, opts?.maxFiles ?? DEFAULT_MAX_FILES);
    if (!planned.ok) return err(planned.error);
    const meta = new Map<FileLike, ScanMeta>();
    for (const group of planned.value) {
      for (const f of group.refs) {
        meta.set(f, { size: f.size, lastModified: f.lastModified, type: f.type, rawName: f.name });
      }
    }
    return ok(resolveEntries(planned.value, meta));
  }

  async readFile(path: RelPath): Promise<Result<Blob, StorageError>> {
    const planned = planScan(this.entries, this.deps.dataDir, Number.MAX_SAFE_INTEGER);
    if (!planned.ok) return err(planned.error);
    const group = planned.value.find((g) => g.path === path);
    const file = group?.refs[0];
    if (!file) return err('NOT_FOUND');
    // Same tie-break as listFiles: greatest lastModified wins.
    let best: FileLike = file;
    for (const f of group.refs) if (f.lastModified > best.lastModified) best = f;
    return ok(best);
  }

  async readVault(): Promise<Result<{ text: string; version: FileVersion } | null, StorageError>> {
    const dataKey = fold(this.deps.dataDir);
    let found: FileLike | undefined;
    for (const e of this.entries) {
      const [dir, name, ...rest] = e.segments;
      if (rest.length > 0 || dir === undefined || name === undefined) continue;
      if (fold(dir) !== dataKey || name.normalize('NFC') !== VAULT_FILE) continue;
      if (!found || e.ref.lastModified > found.lastModified) found = e.ref;
    }
    if (!found) return ok(null);
    try {
      const bytes = new Uint8Array(await found.arrayBuffer());
      const sha256 = await this.deps.sha256(bytes);
      const text = new TextDecoder().decode(bytes);
      return ok({ text, version: { lastModified: found.lastModified, size: bytes.byteLength, sha256 } });
    } catch {
      return err('NOT_FOUND');
    }
  }

  async writeVault(text: string, _expected: FileVersion | null): Promise<Result<WriteOutcome, StorageError>> {
    try {
      this.deps.download(VAULT_FILE, text);
    } catch {
      return err('WRITE_FAILED');
    }
    return ok({ kind: 'downloaded' });
  }

  async writeConflictCopy(_text: string): Promise<Result<RelPath, StorageError>> {
    return err('UNSUPPORTED');
  }

  async createFolders(_paths: RelPath[]): Promise<Result<void, StorageError>> {
    return err('UNSUPPORTED');
  }

  async addFile(_path: RelPath, _data: Blob): Promise<Result<FileEntry, StorageError>> {
    return err('UNSUPPORTED');
  }
}

export const FileInputAdapter = {
  fromFileList(
    files: ArrayLike<DirectoryInputFile>,
    deps: FileInputDeps,
  ): Result<VaultAdapter, StorageError> {
    const snapshot = Array.from(files);
    const first = snapshot[0];
    if (!first) return err('NOT_FOUND');
    const entries: RawEntry<FileLike>[] = snapshot.map((f) => {
      const parts = f.webkitRelativePath.split('/').filter((s) => s.length > 0);
      // The first segment is the selected folder's own name.
      const segments = parts.length > 1 ? parts.slice(1) : [f.name];
      return { segments, ref: f };
    });
    const top = first.webkitRelativePath.split('/')[0] ?? '';
    return ok(new FileInputAdapterImpl(top, entries, deps));
  },
};
