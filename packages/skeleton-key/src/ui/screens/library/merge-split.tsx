// Merge and split dialogs (Req 12). Core does the work; each confirmed action is one session save.
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { mergeDocuments, splitFile } from '../../../core';
import type { Document, RelPath, Vault } from '../../../core';
import type { SessionResult } from '../../../storage';
import { documentErrorKey, errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { Modal } from '../../primitives/modal';
import type { MessageKey } from '../../../i18n';

interface CommonProps {
  vault: Vault;
  onSave: (next: Vault) => Promise<SessionResult<void>>;
  /** Called with the id of the resulting document after a successful save. */
  onDone: (resultId: string) => void;
  onClose: () => void;
}

export interface MergeDialogProps extends CommonProps {
  /** Ids of the selected documents, in list order (at least two). */
  ids: readonly string[];
}

export function MergeDialog({ vault, ids, onSave, onDone, onClose }: MergeDialogProps): ReactNode {
  const { t, tPlural } = useI18n();
  const announce = useAnnounce();
  const name = useId();
  const docs = ids.map((id) => vault.documents.find((d) => d.id === id)).filter((d): d is Document => d !== undefined);
  const [target, setTarget] = useState(docs[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const confirm = async (): Promise<void> => {
    if (busy) return;
    const merged = mergeDocuments(vault, target, ids.filter((id) => id !== target));
    if (!merged.ok) {
      setError(documentErrorKey(merged.error.code));
      return;
    }
    setBusy(true);
    const res = await onSave(merged.value);
    setBusy(false);
    if (!res.ok) {
      setError(errorMessageKey(res.error));
      return;
    }
    const title = docs.find((d) => d.id === target)?.title ?? '';
    announce(tPlural('ui.merge.done', ids.length - 1, { n: ids.length - 1, title }));
    onDone(target);
  };

  return (
    <Modal open onOpenChange={(o) => (o ? undefined : onClose())} title={t('ui.merge.title')} description={t('ui.merge.body')} closeLabel={t('ui.action.close')}>
      <fieldset className="sk-detail-group">
        <legend className="sk-lib-label">{t('ui.merge.target')}</legend>
        {docs.map((d) => (
          <label key={d.id} className="sk-lib-check">
            <input type="radio" name={name} value={d.id} checked={target === d.id} onChange={() => setTarget(d.id)} />
            {d.title}
          </label>
        ))}
      </fieldset>
      {error ? (
        <p role="alert" className="sk-detail-error">
          {t(error)}
        </p>
      ) : null}
      <div className="sk-detail-actions">
        <button type="button" className="sk-button sk-button-primary" disabled={busy} onClick={() => void confirm()}>
          {t('ui.merge.confirm')}
        </button>
        <button type="button" className="sk-button" disabled={busy} onClick={onClose}>
          {t('ui.action.cancel')}
        </button>
      </div>
    </Modal>
  );
}

export interface SplitDialogProps extends CommonProps {
  documentId: string;
  path: RelPath;
  newId: () => string;
}

export function SplitDialog({ vault, documentId, path, newId, onSave, onDone, onClose }: SplitDialogProps): ReactNode {
  const { t } = useI18n();
  const announce = useAnnounce();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const confirm = async (): Promise<void> => {
    if (busy) return;
    const id = newId();
    const split = splitFile(vault, documentId, path, id);
    if (!split.ok) {
      setError(documentErrorKey(split.error.code));
      return;
    }
    setBusy(true);
    const res = await onSave(split.value);
    setBusy(false);
    if (!res.ok) {
      setError(errorMessageKey(res.error));
      return;
    }
    announce(t('ui.split.done'));
    onDone(id);
  };

  return (
    <Modal open onOpenChange={(o) => (o ? undefined : onClose())} title={t('ui.split.title')} description={t('ui.split.body')} closeLabel={t('ui.action.close')}>
      {error ? (
        <p role="alert" className="sk-detail-error">
          {t(error)}
        </p>
      ) : null}
      <div className="sk-detail-actions">
        <button type="button" className="sk-button sk-button-primary" disabled={busy} onClick={() => void confirm()}>
          {t('ui.split.confirm')}
        </button>
        <button type="button" className="sk-button" disabled={busy} onClick={onClose}>
          {t('ui.action.cancel')}
        </button>
      </div>
    </Modal>
  );
}
