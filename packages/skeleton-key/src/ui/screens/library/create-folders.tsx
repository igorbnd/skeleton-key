// "Create recommended folders" (Req 7.10 to 7.12, 6.7). Offered only when the open session has
// `capabilities.createFolders`. A confirmation shows the template's disclaimer, its official link and
// "check the official guidance" before anything is created. Only folders are created.
import { FolderPlus } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { toRelPath } from '../../../core';
import type { AppConfig, FolderTemplate, RelPath } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { useSession } from '../../app/session-provider';
import { Modal } from '../../primitives/modal';
/** Template folders as RelPaths, or null when any name is not a valid path. */
export function templatePaths(template: FolderTemplate): RelPath[] | null {
  const paths: RelPath[] = [];
  for (const folder of template.folders) {
    const r = toRelPath(folder);
    if (!r.ok) return null;
    paths.push(r.value);
  }
  return paths;
}
export function CreateFolders({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const { session, createFolders } = useSession();
  const announce = useAnnounce();
  const [chosen, setChosen] = useState<FolderTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  if (session === null || !session.capabilities.createFolders || config.folderTemplates.length === 0) return null;
  const close = (): void => {
    setChosen(null);
    setFailure(null);
  };
  const confirm = async (): Promise<void> => {
    if (chosen === null) return;
    const paths = templatePaths(chosen);
    if (paths === null) {
      setFailure('ui.createFolders.invalidPath');
      return;
    }
    setBusy(true);
    const res = await createFolders(paths);
    setBusy(false);
    if (!res.ok) {
      setFailure(errorMessageKey(res.error));
      return;
    }
    announce(t('ui.createFolders.done'));
    close();
  };
  return (
    <>
      <div className="sk-actions">
        {config.folderTemplates.map((template) => (
          <button
            key={template.id}
            type="button"
            className="sk-button"
            onClick={() => {
              setFailure(null);
              setChosen(template);
            }}
          >
            <FolderPlus size={16} strokeWidth={1.75} aria-hidden="true" />
            {config.folderTemplates.length === 1
              ? t('ui.session.action.createFolders')
              : `${t('ui.session.action.createFolders')}: ${t(template.label as MessageKey)}`}
          </button>
        ))}
      </div>
      <Modal
        open={chosen !== null}
        onOpenChange={(open) => {
          if (!open && !busy) close();
        }}
        title={t('ui.createFolders.confirmTitle', { template: chosen ? t(chosen.label as MessageKey) : '' })}
        description={t('ui.createFolders.body')}
        closeLabel={t('ui.createFolders.close')}
      >
        {chosen === null ? null : (
          <div className="sk-stack">
            <ul aria-label={t('ui.createFolders.list')} className="sk-folder-list">
              {chosen.folders.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {chosen.disclaimer === undefined ? null : <p>{t(chosen.disclaimer as MessageKey)}</p>}
            {chosen.officialLink === undefined ? null : (
              <p>
                <a className="sk-link" href={chosen.officialLink} target="_blank" rel="noopener noreferrer">
                  {t('ui.officialNote.check')}
                </a>
              </p>
            )}
            {failure === null ? null : (
              <p role="alert" className="sk-notice sk-notice-error">
                {t(failure)}
              </p>
            )}
            <div className="sk-actions">
              <button type="button" className="sk-button sk-button-primary" disabled={busy} onClick={() => void confirm()}>
                {t('ui.createFolders.confirm')}
              </button>
              <button type="button" className="sk-button" disabled={busy} onClick={close}>
                {t('ui.createFolders.cancel')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
