import type { MigrationErrorCode, VaultErrorCode } from '../core';

export type StorageError =
  | 'UNSUPPORTED'
  | 'ABORTED'
  | 'BLOCKED_FOLDER'
  | 'PERMISSION_PROMPT_NEEDED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BACKUP_FAILED'
  | 'WRITE_FAILED'
  | 'QUOTA_EXCEEDED'
  | 'FOLDER_TOO_LARGE'
  | 'ALREADY_EXISTS';

export type SessionError =
  | StorageError
  | 'WRONG_APP'
  | 'NO_CATEGORY'
  | 'NO_FILES'
  | 'SESSION_CLOSED'
  | { code: 'INVALID_VAULT'; cause: VaultErrorCode | MigrationErrorCode; pointer?: string };

/** Stable upper-snake code of any error. Never carries values. */
export function errorCode(e: SessionError): string {
  return typeof e === 'string' ? e : e.code;
}

/** i18n key for an error code (Req 2.9). */
export const storageErrorKey = (e: SessionError): string => `storage.error.${errorCode(e)}`;

export type DomErrorContext = 'read' | 'write' | 'pick';
export type PermissionStateLike = 'granted' | 'denied' | 'prompt';

/** Maps a thrown value by its `name` only. `message` can contain a file name, so it is never read. */
export function mapDomError(
  e: unknown,
  ctx: DomErrorContext,
  permission?: PermissionStateLike,
): StorageError {
  const name =
    typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string'
      ? (e as { name: string }).name
      : '';
  switch (name) {
    case 'NotAllowedError':
      if (ctx === 'pick') return 'BLOCKED_FOLDER';
      return permission === 'prompt' ? 'PERMISSION_PROMPT_NEEDED' : 'PERMISSION_DENIED';
    case 'SecurityError':
      return ctx === 'pick' ? 'BLOCKED_FOLDER' : 'PERMISSION_DENIED';
    case 'NotFoundError':
      return 'NOT_FOUND';
    case 'QuotaExceededError':
      return 'QUOTA_EXCEEDED';
    case 'TypeMismatchError':
      return ctx === 'pick' ? 'UNSUPPORTED' : 'ALREADY_EXISTS';
    case 'AbortError':
      return ctx === 'pick' ? 'ABORTED' : 'WRITE_FAILED';
    case 'TypeError':
      return ctx === 'pick' ? 'UNSUPPORTED' : 'WRITE_FAILED';
    default:
      if (ctx === 'pick') return 'UNSUPPORTED';
      return ctx === 'read' ? 'NOT_FOUND' : 'WRITE_FAILED';
  }
}

export const ALL_STORAGE_ERRORS: readonly StorageError[] = [
  'UNSUPPORTED', 'ABORTED', 'BLOCKED_FOLDER', 'PERMISSION_PROMPT_NEEDED', 'PERMISSION_DENIED',
  'NOT_FOUND', 'CONFLICT', 'BACKUP_FAILED', 'WRITE_FAILED', 'QUOTA_EXCEEDED',
  'FOLDER_TOO_LARGE', 'ALREADY_EXISTS',
];

/** Literal list of every StorageError code, for i18n completeness tests. */
export const STORAGE_ERROR_CODES = [
  'UNSUPPORTED', 'ABORTED', 'BLOCKED_FOLDER', 'PERMISSION_PROMPT_NEEDED', 'PERMISSION_DENIED',
  'NOT_FOUND', 'CONFLICT', 'BACKUP_FAILED', 'WRITE_FAILED', 'QUOTA_EXCEEDED',
  'FOLDER_TOO_LARGE', 'ALREADY_EXISTS',
] as const satisfies readonly StorageError[];

/** Session-only codes (not in StorageError). `INVALID_VAULT` is the object form's `code`. */
export const SESSION_ERROR_CODES = [
  'WRONG_APP', 'NO_CATEGORY', 'NO_FILES', 'SESSION_CLOSED', 'INVALID_VAULT',
] as const;
