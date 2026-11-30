// Public entry point of the storage module.
export type { StorageError, SessionError, DomErrorContext } from './errors';
export { errorCode, storageErrorKey, mapDomError } from './errors';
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
