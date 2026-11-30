// Which part of the shell shows an error code (Req 8.12 to 8.18). Pure, total.
import type { AdapterCapabilities, SessionError, StorageError } from '../../storage';
import type { UiErrorCode } from '../errors';

export type ErrorClass = 'conflict' | 'permission' | 'closed' | 'save' | 'open' | 'other';

export function classifyError(code: string): ErrorClass {
  switch (code) {
    case 'CONFLICT':
      return 'conflict';
    case 'PERMISSION_DENIED':
    case 'PERMISSION_PROMPT_NEEDED':
      return 'permission';
    case 'SESSION_CLOSED':
      return 'closed';
    case 'BACKUP_FAILED':
    case 'WRITE_FAILED':
    case 'QUOTA_EXCEEDED':
      return 'save';
    case 'WRONG_APP':
    case 'FOLDER_TOO_LARGE':
    case 'BLOCKED_FOLDER':
    case 'INVALID_VAULT':
      return 'open';
    default:
      return 'other';
  }
}

/** What a remembered folder can do before a session exists: it was picked with a directory handle. */
export const REMEMBERED_CAPABILITIES: AdapterCapabilities = {
  write: 'direct',
  createFolders: true,
  addFiles: true,
  backups: true,
  reconnect: true,
};

/** The code text of any session, storage or UI error. */
export function codeText(e: SessionError | StorageError | UiErrorCode): string {
  return typeof e === 'string' ? e : e.code;
}

/** The error when it is an open-time error (wrong app, too large, blocked, invalid vault), else null. */
export function openTimeError(e: SessionError | StorageError | UiErrorCode | null): SessionError | StorageError | null {
  if (e === null || classifyError(codeText(e)) !== 'open') return null;
  return e as SessionError | StorageError;
}
