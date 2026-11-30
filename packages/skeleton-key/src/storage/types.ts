import type { RelPath, Result } from '../core';
import type { StorageError } from './errors';
import type { Hasher } from './hash';

export type { Hasher };

export interface AdapterCapabilities {
  write: 'direct' | 'download' | 'memory';
  createFolders: boolean;
  addFiles: boolean;
  backups: boolean;
  reconnect: boolean;
}

export type FileEntry = { path: RelPath; name: string; size: number; lastModified: number; type: string };
/** `sha256` is lower-case hex. */
export type FileVersion = { lastModified: number; size: number; sha256: string };
export type WriteOutcome =
  | { kind: 'written'; version: FileVersion }
  | { kind: 'downloaded' }
  | { kind: 'in-memory'; version: FileVersion };

export interface VaultAdapter {
  readonly kind: 'fs-access' | 'file-input' | 'memory';
  readonly capabilities: AdapterCapabilities;
  /** The folder's own name, never a path. */
  readonly displayName: string;
  /** The data folder this adapter was built for. `openSession` checks it against the config. */
  readonly dataDir: string;
  listFiles(opts?: { maxFiles?: number }): Promise<Result<FileEntry[], StorageError>>;
  readFile(path: RelPath): Promise<Result<Blob, StorageError>>;
  readVault(): Promise<Result<{ text: string; version: FileVersion } | null, StorageError>>;
  writeVault(text: string, expected: FileVersion | null): Promise<Result<WriteOutcome, StorageError>>;
  writeConflictCopy(text: string): Promise<Result<RelPath, StorageError>>;
  createFolders(paths: RelPath[]): Promise<Result<void, StorageError>>;
  addFile(path: RelPath, data: Blob): Promise<Result<FileEntry, StorageError>>;
}

export interface AdapterDeps {
  dataDir: `_${string}`;
  sha256: Hasher;
  /** Epoch milliseconds, injected. */
  now: () => number;
}
