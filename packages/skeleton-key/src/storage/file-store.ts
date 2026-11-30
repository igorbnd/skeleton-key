// Internal primitive under DirectAdapter. Not exported from the storage index.
import type { RelPath, Result } from '../core';
import type { StorageError } from './errors';
import type { RawEntry } from './scan';

export interface StoredFile {
  bytes: Uint8Array;
  lastModified: number;
  type: string;
}

export interface StatInfo {
  size: number;
  lastModified: number;
  type: string;
  rawName: string;
}

export interface FileStore {
  /** Every file in the folder (all depths), unfiltered. May abort early with FOLDER_TOO_LARGE past `cap`. */
  walk(cap: number): Promise<Result<RawEntry<unknown>[], StorageError>>;
  stat(refs: readonly unknown[]): Promise<Result<Map<unknown, StatInfo>, StorageError>>;
  /** NOT_FOUND when missing. */
  read(path: RelPath): Promise<Result<StoredFile, StorageError>>;
  blob(refOrPath: RelPath | unknown): Promise<Result<Blob, StorageError>>;
  /** Replace-or-create. All-or-nothing: on any error the previous content is untouched. */
  writeAtomic(
    path: RelPath,
    data: Blob | Uint8Array,
    mode: 'replace' | 'create-only',
  ): Promise<Result<{ lastModified: number }, StorageError>>;
  mkdirs(paths: readonly RelPath[]): Promise<Result<void, StorageError>>;
  /** File names in one folder; [] when the folder is missing. */
  list(dir: RelPath): Promise<Result<string[], StorageError>>;
  /** Internal only: backups/ rotation and cleanup of a file the caller just created. */
  remove(path: RelPath): Promise<Result<void, StorageError>>;
}
