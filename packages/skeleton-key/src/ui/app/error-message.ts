// Maps an error code to its catalogue key. Codes only: no path, name or detail ever reaches the key.
import type { MessageKey } from '../../i18n';
import type { DocumentErrorCode } from '../../core';
import { errorCode } from '../../storage';
import type { SessionError, StorageError } from '../../storage';
import { UI_ERROR_CODES } from '../errors';
import type { UiErrorCode } from '../errors';
export function errorMessageKey(e: SessionError | StorageError | UiErrorCode): MessageKey {
  if ((UI_ERROR_CODES as readonly string[]).includes(e as string)) return `ui.error.${e as UiErrorCode}` as MessageKey;
  return `storage.error.${errorCode(e as SessionError | StorageError)}` as MessageKey;
}

/** Catalogue key of a core document code (merge and split). */
export function documentErrorKey(code: DocumentErrorCode): MessageKey {
  return `core.error.${code}` as MessageKey;
}
