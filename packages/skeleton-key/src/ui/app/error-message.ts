// Maps an error code to its catalogue key. Codes only: no path, name or detail ever reaches the key.
import type { MessageKey } from '../../i18n';
import { errorCode } from '../../storage';
import type { SessionError, StorageError } from '../../storage';
import { UI_ERROR_CODES } from '../errors';
import type { UiErrorCode } from '../errors';
export function errorMessageKey(e: SessionError | StorageError | UiErrorCode): MessageKey {
  if ((UI_ERROR_CODES as readonly string[]).includes(e as string)) return `ui.error.${e as UiErrorCode}` as MessageKey;
  return `storage.error.${errorCode(e as SessionError | StorageError)}` as MessageKey;
}
