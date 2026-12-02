// Public entry point of the storage module.
export type { StorageError, SessionError, DomErrorContext } from './errors';
export {
  errorCode,
  storageErrorKey,
  mapDomError,
  STORAGE_ERROR_CODES,
  SESSION_ERROR_CODES,
} from './errors';
export type {
  AdapterCapabilities,
  AdapterDeps,
  FileEntry,
  FileVersion,
  Hasher,
  VaultAdapter,
  WriteOutcome,
} from './types';
export { subtleSha256, toHex } from './hash';
export { mapLimit } from './pool';
export type { SessionContext, SessionResult, VaultSession } from './session/session';
export type { AddOptions, FileLike } from './session/add-documents';
export { openSession } from './session/session';
export { createEmptyVault } from './session/empty-vault';
export { DEFAULT_MAX_FILES } from './scan';
export { MAX_BACKUPS } from './direct-adapter';
export { FsAccessAdapter } from './fs-access/adapter';
export type { FsAccessDeps } from './fs-access/adapter';
export type { DirHandleLike, FileHandleLike, PermissionStateLike, WritableLike } from './fs-access/types';
export { FileInputAdapter } from './file-input/adapter';
export type { DirectoryInputFile, FileInputDeps } from './file-input/adapter';
export { MemoryAdapter } from './memory/adapter';
export type { FetchLike, MemoryAdapterDeps, MemoryFailureOp, MemoryFileSeed } from './memory/adapter';
