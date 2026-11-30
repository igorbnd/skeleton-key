import type { MessageKey } from '../../i18n/types';
import type { Mode, PermissionState } from '../../platform';
import type { AdapterCapabilities, SessionError, StorageError } from '../../storage';

export type SessionAction = 'reconnect' | 'create-folders' | 'choose-another' | 'forget' | 'try-again';

export interface SessionViewState {
  screen: 'needs-permission' | 'wrong-app' | 'too-large' | 'blocked-folder' | 'invalid-vault' | 'open' | 'welcome';
  /** Always resolvable in en.json and uk.json. */
  reasonKey: MessageKey;
  actions: readonly SessionAction[];
}

type Base = { screen: SessionViewState['screen']; reasonKey: MessageKey; actions: SessionAction[] };

function codeOf(e: SessionError | StorageError): string {
  return typeof e === 'string' ? e : e.code;
}

function base(permission: PermissionState, code: string | null): Base {
  switch (code) {
    case 'WRONG_APP':
      return { screen: 'wrong-app', reasonKey: 'ui.session.wrongApp', actions: ['choose-another', 'forget'] };
    case 'FOLDER_TOO_LARGE':
      return { screen: 'too-large', reasonKey: 'ui.session.tooLarge', actions: ['choose-another', 'forget'] };
    case 'BLOCKED_FOLDER':
      return { screen: 'blocked-folder', reasonKey: 'ui.session.blockedFolder', actions: ['choose-another'] };
    case 'INVALID_VAULT':
      return {
        screen: 'invalid-vault',
        reasonKey: 'ui.session.invalidVault',
        actions: ['try-again', 'choose-another', 'forget'],
      };
    case 'PERMISSION_PROMPT_NEEDED':
      return { screen: 'needs-permission', reasonKey: 'ui.session.needsPermission', actions: ['forget'] };
    case 'PERMISSION_DENIED':
      return {
        screen: 'needs-permission',
        reasonKey: 'storage.error.PERMISSION_DENIED',
        actions: ['choose-another', 'forget'],
      };
    default:
      break;
  }
  if (permission === 'needs-permission') {
    return { screen: 'needs-permission', reasonKey: 'ui.session.needsPermission', actions: ['forget'] };
  }
  if (permission === 'denied') {
    return {
      screen: 'needs-permission',
      reasonKey: 'storage.error.PERMISSION_DENIED',
      actions: ['choose-another', 'forget'],
    };
  }
  const screen = permission === 'open' ? 'open' : 'welcome';
  const quiet: MessageKey = screen === 'open' ? 'ui.session.open' : 'ui.session.welcome';
  // No code, or a code that never shows a banner (ABORTED): the plain state message.
  if (code === null || code === 'ABORTED') return { screen, reasonKey: quiet, actions: [] };
  const key = `storage.error.${code}` as MessageKey;
  return { screen, reasonKey: key, actions: ['try-again'] };
}

/** Total mapping from session state to what the shell shows (Req 8.1 to 8.3). */
export function toSessionViewState(
  permission: PermissionState,
  _mode: Mode,
  capabilities: AdapterCapabilities | null,
  errorCode: SessionError | StorageError | null,
): SessionViewState {
  const b = base(permission, errorCode === null ? null : codeOf(errorCode));
  const actions = b.actions.filter((a) => a !== 'reconnect' && a !== 'create-folders');
  const flagged: SessionAction[] = [];
  if (capabilities?.reconnect === true) flagged.push('reconnect');
  if (capabilities?.createFolders === true) flagged.push('create-folders');
  return { screen: b.screen, reasonKey: b.reasonKey, actions: [...flagged, ...actions] };
}
