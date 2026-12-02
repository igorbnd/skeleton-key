// Session state UI (Req 8): blocking state screens, persistent banners, the unsaved indicator
// and the conflict dialog. Everything shown comes from a code or a catalogue key. Nothing is logged.
import { AlertCircle, FolderX, Info, Lock, PencilLine, RefreshCw, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_MAX_FILES, errorCode } from '../../storage';
import { Modal } from '../primitives/modal';
import { classifyError, codeText } from './error-class';
import { errorMessageKey } from './error-message';
import { useI18n } from './i18n-provider';
import { useSession } from './session-provider';
import type { SessionAction, SessionViewState } from './session-view-state';
import './session-states.css';

const SCREEN_ICON: Record<SessionViewState['screen'], LucideIcon> = {
  'needs-permission': Lock,
  'wrong-app': FolderX,
  'too-large': FolderX,
  'blocked-folder': FolderX,
  'invalid-vault': TriangleAlert,
  open: Info,
  welcome: Info,
};

const ACTION_KEY = {
  reconnect: 'ui.session.action.reconnect',
  'create-folders': 'ui.session.action.createFolders',
  'choose-another': 'ui.session.action.chooseAnother',
  forget: 'ui.session.action.forget',
  'try-again': 'ui.session.action.tryAgain',
} as const satisfies Record<SessionAction, string>;

/** Blocking screen for needs-permission, wrong-app, too-large, blocked-folder and invalid-vault (Req 8.6 to 8.11, 8.16). */
export function SessionStateScreen({ view }: { view: SessionViewState }): ReactNode {
  const { t } = useI18n();
  const { mode, session, lastError, reconnect, openFolder, forgetFolder, dismissError } = useSession();
  const Icon = SCREEN_ICON[view.screen];
  const canChoose = mode.mode !== 'demo-only';
  const isOpenError = view.screen !== 'needs-permission';
  const cause =
    view.screen === 'invalid-vault' && lastError !== null && typeof lastError === 'object' ? lastError.cause : null;
  const run = (a: SessionAction): void => {
    if (a === 'reconnect') void reconnect(true);
    else if (a === 'choose-another') void openFolder(true);
    else if (a === 'forget') void forgetFolder();
  };
  // "create-folders" and "try-again" belong to other screens; the state screens show only these.
  const shown = view.actions.filter(
    (a) => a === 'reconnect' || a === 'forget' || (a === 'choose-another' && canChoose),
  );
  return (
    <section className="sk-state sk-card" data-screen={view.screen} aria-labelledby="sk-state-reason">
      <Icon size={24} strokeWidth={1.75} aria-hidden="true" className="sk-state-icon" />
      <div className="sk-stack">
        <p id="sk-state-reason" role="alert" className="sk-state-reason">
          {t(view.reasonKey)}
        </p>
        {view.screen === 'too-large' ? <p>{t('ui.session.tooLarge.limit', { max: DEFAULT_MAX_FILES })}</p> : null}
        {cause !== null ? <p>{t('ui.session.invalidVault.cause', { code: cause })}</p> : null}
        {session !== null && view.screen === 'needs-permission' ? (
          <p>{t('ui.session.editsKept')}</p>
        ) : null}
        <div className="sk-actions">
          {shown.map((a) => (
            <button
              key={a}
              type="button"
              className={a === 'reconnect' || a === 'choose-another' ? 'sk-button sk-button-primary' : 'sk-button'}
              onClick={() => run(a)}
            >
              {a === 'reconnect' ? <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" /> : null}
              {t(ACTION_KEY[a])}
            </button>
          ))}
          {isOpenError && session === null ? (
            <button type="button" className="sk-button" onClick={dismissError}>
              {t('ui.action.back')}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Banners under the header: demo, read-only, download instruction, unsaved indicator and save errors. */
export function SessionBanners(): ReactNode {
  const { t } = useI18n();
  const { session, lastError, downloadedNotice, retrySave, dismissError } = useSession();
  const [retrying, setRetrying] = useState(false);
  if (session === null) return null;
  const write = session.capabilities.write;
  const klass = lastError === null ? null : classifyError(codeText(lastError));
  const showError = lastError !== null && klass !== 'conflict' && klass !== 'permission' && klass !== 'closed';
  return (
    <div className="sk-banners">
      {write === 'memory' ? (
        <p className="sk-banner" data-kind="demo">
          <Info size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{t('ui.session.banner.demo')}</span>
        </p>
      ) : null}
      {write === 'download' ? (
        <p className="sk-banner" data-kind="read-only">
          <Info size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{t('ui.session.banner.readOnly')}</span>
        </p>
      ) : null}
      {downloadedNotice ? (
        <p className="sk-banner" data-kind="downloaded" role="status">
          <Info size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{t('ui.session.downloaded')}</span>
        </p>
      ) : null}
      {showError && lastError !== null ? (
        <div className="sk-banner sk-banner-error" data-kind="error" role="alert">
          <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{t(errorMessageKey(lastError))}</span>
          {klass === 'save' ? (
            <button
              type="button"
              className="sk-button"
              disabled={retrying}
              onClick={() => {
                setRetrying(true);
                void retrySave().finally(() => setRetrying(false));
              }}
            >
              {t('ui.session.action.tryAgain')}
            </button>
          ) : null}
          <button type="button" className="sk-button" onClick={dismissError}>
            {t('ui.action.close')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** "Unsaved changes" with an icon and text (Req 8.19). Rendered in the header. */
export function UnsavedIndicator(): ReactNode {
  const { t } = useI18n();
  const { session } = useSession();
  if (session === null || !session.hasUnsavedChanges) return null;
  return (
    <p className="sk-unsaved" role="status" data-testid="unsaved">
      <PencilLine size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>{t('ui.session.unsaved')}</span>
    </p>
  );
}

/** Opens while the session holds a pending vault after `CONFLICT` (Req 8.12 to 8.14). */
export function ConflictDialog(): ReactNode {
  const { t } = useI18n();
  const { session, resolveConflict } = useSession();
  const open = session !== null && session.pendingVault !== null;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!open) setFailed(null);
  }, [open]);
  const choose = async (choice: 'reload' | 'keep-copy'): Promise<void> => {
    setBusy(true);
    setFailed(null);
    const res = await resolveConflict(choice);
    setBusy(false);
    // On a storage code the dialog stays open and shows that code's message.
    if (!res.ok) setFailed(errorCode(res.error));
  };
  return (
    <Modal
      open={open}
      onOpenChange={() => undefined}
      dismissible={false}
      title={t('ui.session.conflict.title')}
      description={t('ui.session.conflict.body')}
      closeLabel={t('ui.action.close')}
    >
      {failed !== null ? (
        <p role="alert" className="sk-notice sk-notice-error" data-testid="conflict-error">
          {t(errorMessageKey(failed as Parameters<typeof errorMessageKey>[0]))}
        </p>
      ) : null}
      <div className="sk-actions sk-modal-actions">
        <button type="button" className="sk-button sk-button-primary" disabled={busy} onClick={() => void choose('reload')}>
          {t('ui.session.conflict.reload')}
        </button>
        <button type="button" className="sk-button" disabled={busy} onClick={() => void choose('keep-copy')}>
          {t('ui.session.conflict.keepCopy')}
        </button>
      </div>
    </Modal>
  );
}
