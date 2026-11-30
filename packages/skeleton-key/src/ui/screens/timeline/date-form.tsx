// Date form (Req 17). A modal for creating and editing a stored date, and a read-only view of a derived
// expiry date with a link to edit the document. Pure logic is in `forms/date-form.ts`.
import { ExternalLink, FileText } from 'lucide-react';
import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { AppConfig, DateEntry, IsoDate, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import type { SessionResult } from '../../../storage';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';
import {
  allowedKinds,
  documentIdOfDerived,
  draftFromEntry,
  emptyDraft,
  entryFromDraft,
  followUpEntry,
  followUpFor,
  hasDateErrors,
  isDerivedId,
  upsertDate,
  validateDateDraft,
  withKind,
  withMembers,
} from '../../forms/date-form';
import type { DateDraft, DateErrors } from '../../forms/date-form';
import { formatIsoDate } from '../../format/date';
import { Modal } from '../../primitives/modal';

export type DateFormTarget = { mode: 'new' } | { mode: 'edit'; entry: DateEntry };

export interface DateFormProps {
  target: DateFormTarget;
  vault: Vault;
  config: AppConfig;
  today: IsoDate;
  /** Member ids selected when a new date is started (the Timeline's member filter). */
  defaultMemberIds: readonly string[];
  nextId: () => string;
  /** Saves the next vault through the session provider. */
  onSave: (next: Vault) => Promise<SessionResult<void>>;
  onClose: () => void;
}

type SaveState = 'idle' | 'pending' | { error: MessageKey };

export function DateForm(props: DateFormProps): ReactNode {
  const { target, vault, config, today, defaultMemberIds, nextId, onSave, onClose } = props;
  const { t, locale } = useI18n();
  const ids = useId();
  const fid = (n: string): string => `${ids}-${n}`;
  const editing = target.mode === 'edit' ? target.entry : null;
  const derived = editing !== null && isDerivedId(editing.id);
  const [draft, setDraft] = useState<DateDraft>(() =>
    editing === null ? emptyDraft(config, vault, defaultMemberIds, today) : draftFromEntry(editing),
  );
  const [errors, setErrors] = useState<DateErrors>({});
  const [state, setState] = useState<SaveState>('idle');
  const [addFollowUp, setAddFollowUp] = useState(false);
  const pending = state === 'pending';

  const kinds = allowedKinds(config, vault, draft.memberIds);
  // An edited entry keeps its kind even when the config no longer lists it for these members.
  const kind = config.dateKinds.find((k) => k.id === draft.kind);
  const kindOptions = kind !== undefined && !kinds.some((k) => k.id === kind.id) ? [kind, ...kinds] : kinds;
  const followUp = followUpFor(kind, draft.date);

  const patch = (p: Partial<DateDraft>): void => {
    setDraft((d) => ({ ...d, ...p }));
    setState('idle');
  };

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (pending || derived) return;
    const found = validateDateDraft(draft);
    setErrors(found);
    if (hasDateErrors(found)) return;
    const entry = entryFromDraft(draft, editing?.id ?? nextId());
    let next = upsertDate(vault, entry);
    if (addFollowUp && followUp !== null) {
      next = upsertDate(next, followUpEntry(entry, followUp, t(followUp.label as MessageKey), nextId()));
    }
    setState('pending');
    const res = await onSave(next);
    if (res.ok) onClose();
    else setState({ error: errorMessageKey(res.error) });
  };

  const err = (code: DateErrors[keyof DateErrors]): string | null => (code ? t(errorMessageKey(code)) : null);
  const docId = editing === null ? null : documentIdOfDerived(editing.id);
  const title = derived ? t('ui.dateForm.title.derived') : t(editing === null ? 'ui.dateForm.title.new' : 'ui.dateForm.title.edit');

  return (
    <Modal open onOpenChange={(o) => (o ? undefined : onClose())} title={title} closeLabel={t('ui.action.close')}>
      {derived && editing !== null ? (
        <div className="sk-df">
          <p>{t('ui.dateForm.derived.body')}</p>
          <p className="sk-tl-row-title">{editing.title}</p>
          <p className="sk-muted">
            <time dateTime={editing.date}>{formatIsoDate(editing.date, locale)}</time>
          </p>
          <div className="sk-df-actions">
            {docId !== null && vault.documents.some((d) => d.id === docId) ? (
              <a className="sk-button sk-button-primary" href={serializeHash({ screen: 'library', filter: { documentId: docId } })} onClick={onClose}>
                <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
                {t('ui.dateForm.editDocument')}
              </a>
            ) : null}
            <button type="button" className="sk-button" onClick={onClose}>
              {t('ui.action.close')}
            </button>
          </div>
        </div>
      ) : (
        <form className="sk-df" onSubmit={(e) => void submit(e)} noValidate aria-busy={pending}>
          <fieldset className="sk-df-group" aria-describedby={errors.memberIds ? `${fid('m')}-err` : undefined}>
            <legend className="sk-tl-label">{t('ui.dateForm.field.members')}</legend>
            {vault.members.map((m) => (
              <label key={m.id} className="sk-tl-check">
                <input
                  type="checkbox"
                  checked={draft.memberIds.includes(m.id)}
                  onChange={(e) => {
                    const memberIds = e.target.checked ? [...draft.memberIds, m.id] : draft.memberIds.filter((x) => x !== m.id);
                    setDraft(withMembers(draft, config, vault, memberIds));
                    setState('idle');
                  }}
                />
                {m.displayName}
              </label>
            ))}
            <ErrorLine id={`${fid('m')}-err`} text={err(errors.memberIds)} />
          </fieldset>

          <div className="sk-df-field">
            <label htmlFor={fid('kind')} className="sk-tl-label">
              {t('ui.dateForm.field.kind')}
            </label>
            <select
              id={fid('kind')}
              className="sk-input"
              value={draft.kind}
              onChange={(e) => {
                setDraft(withKind(draft, config, e.target.value));
                setAddFollowUp(false);
                setState('idle');
              }}
            >
              {kindOptions.map((k) => (
                <option key={k.id} value={k.id}>
                  {t(k.label as MessageKey)}
                </option>
              ))}
            </select>
          </div>

          {kind?.officialNote !== undefined ? (
            <div className="sk-tl-note">
              <blockquote>{t(kind.officialNote as MessageKey)}</blockquote>
              <p className="sk-muted">
                {kind.officialLink !== undefined ? (
                  <a className="sk-link" href={kind.officialLink} target="_blank" rel="noopener noreferrer">
                    {t('ui.officialNote.check')}
                    <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
                  </a>
                ) : (
                  t('ui.officialNote.check')
                )}
                {kind.officialStaleNote !== undefined ? ` · ${t(kind.officialStaleNote as MessageKey)}` : ''}
              </p>
            </div>
          ) : null}

          <div className="sk-df-field">
            <label htmlFor={fid('title')} className="sk-tl-label">
              {t('ui.dateForm.field.title')} <span aria-hidden="true">*</span>
            </label>
            <input
              id={fid('title')}
              className="sk-input"
              value={draft.title}
              autoComplete="off"
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? `${fid('title')}-err` : undefined}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <ErrorLine id={`${fid('title')}-err`} text={err(errors.title)} />
          </div>

          <div className="sk-df-field">
            <label htmlFor={fid('date')} className="sk-tl-label">
              {t('ui.dateForm.field.date')}
            </label>
            <input
              id={fid('date')}
              className="sk-input"
              inputMode="numeric"
              placeholder="YYYY-MM-DD"
              value={draft.date}
              autoComplete="off"
              aria-invalid={errors.date ? true : undefined}
              aria-describedby={errors.date ? `${fid('date')}-err` : undefined}
              onChange={(e) => patch({ date: e.target.value.trim() })}
            />
            <ErrorLine id={`${fid('date')}-err`} text={err(errors.date)} />
          </div>

          <div className="sk-df-field">
            <label htmlFor={fid('lead')} className="sk-tl-label">
              {t('ui.dateForm.field.leadDays')}
            </label>
            <input
              id={fid('lead')}
              className="sk-input"
              inputMode="numeric"
              value={draft.leadDays}
              placeholder={kind === undefined ? '' : String(kind.defaultLeadDays)}
              autoComplete="off"
              aria-invalid={errors.leadDays ? true : undefined}
              aria-describedby={`${fid('lead')}-hint${errors.leadDays ? ` ${fid('lead')}-err` : ''}`}
              onChange={(e) => patch({ leadDays: e.target.value.trim() })}
            />
            <p id={`${fid('lead')}-hint`} className="sk-muted sk-df-hint">
              {t('ui.dateForm.leadDays.hint', { n: kind?.defaultLeadDays ?? 0 })}
            </p>
            <ErrorLine id={`${fid('lead')}-err`} text={err(errors.leadDays)} />
          </div>

          <fieldset className="sk-df-group">
            <legend className="sk-tl-label">{t('ui.dateForm.field.recurrence')}</legend>
            <label className="sk-tl-check">
              <input type="checkbox" checked={draft.recurring} onChange={(e) => patch({ recurring: e.target.checked })} />
              {t('ui.dateForm.recurrence.enable')}
            </label>
            {draft.recurring ? (
              <div className="sk-df-row">
                <label htmlFor={fid('every')} className="sk-tl-label">
                  {t('ui.dateForm.recurrence.every')}
                </label>
                <input
                  id={fid('every')}
                  className="sk-input sk-df-short"
                  inputMode="numeric"
                  value={draft.every}
                  autoComplete="off"
                  aria-invalid={errors.every ? true : undefined}
                  aria-describedby={errors.every ? `${fid('every')}-err` : undefined}
                  onChange={(e) => patch({ every: e.target.value.trim() })}
                />
                <select
                  className="sk-input sk-df-short"
                  aria-label={t('ui.dateForm.recurrence.unit')}
                  value={draft.unit}
                  onChange={(e) => patch({ unit: e.target.value === 'month' ? 'month' : 'year' })}
                >
                  <option value="month">{t('ui.dateForm.unit.month')}</option>
                  <option value="year">{t('ui.dateForm.unit.year')}</option>
                </select>
              </div>
            ) : null}
            <ErrorLine id={`${fid('every')}-err`} text={err(errors.every)} />
          </fieldset>

          {vault.documents.length > 0 ? (
            <fieldset className="sk-df-group sk-df-docs">
              <legend className="sk-tl-label">{t('ui.dateForm.field.documents')}</legend>
              {vault.documents.map((d) => (
                <label key={d.id} className="sk-tl-check">
                  <input
                    type="checkbox"
                    checked={draft.documentIds.includes(d.id)}
                    onChange={(e) =>
                      patch({ documentIds: e.target.checked ? [...draft.documentIds, d.id] : draft.documentIds.filter((x) => x !== d.id) })
                    }
                  />
                  {d.title}
                </label>
              ))}
            </fieldset>
          ) : null}

          <label className="sk-tl-check">
            <input type="checkbox" checked={draft.done} onChange={(e) => patch({ done: e.target.checked })} />
            {t('ui.dateForm.field.done')}
          </label>

          {followUp !== null ? (
            <div className="sk-df-suggest" role="group" aria-labelledby={fid('fu')}>
              <p id={fid('fu')} className="sk-tl-label">
                {t('ui.dateForm.followUp.heading')}
              </p>
              <p>{t('ui.dateForm.followUp.body', { label: t(followUp.label as MessageKey), date: formatIsoDate(followUp.date, locale) })}</p>
              <p className="sk-muted">{t('ui.dateForm.followUp.notDeadline')}</p>
              <label className="sk-tl-check">
                <input type="checkbox" checked={addFollowUp} onChange={(e) => setAddFollowUp(e.target.checked)} />
                {t('ui.dateForm.followUp.add')}
              </label>
            </div>
          ) : null}

          <div className="sk-df-actions">
            <button type="submit" className="sk-button sk-button-primary" disabled={pending}>
              {pending ? t('ui.detail.saving') : t('ui.action.save')}
            </button>
            <button type="button" className="sk-button" disabled={pending} onClick={onClose}>
              {t('ui.action.cancel')}
            </button>
          </div>
          <p role="status" className="sk-muted">
            {typeof state === 'object' ? t(state.error) : hasDateErrors(errors) ? t('ui.detail.invalid') : ''}
          </p>
        </form>
      )}
    </Modal>
  );
}

function ErrorLine({ id, text }: { id: string; text: string | null }): ReactNode {
  return text === null ? null : (
    <p id={id} className="sk-detail-error" role="alert">
      {text}
    </p>
  );
}
