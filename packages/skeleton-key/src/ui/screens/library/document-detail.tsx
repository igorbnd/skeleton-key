// Document detail panel and form (Req 11). Keyed by document id by the caller, so the reveal
// state and the draft reset when the selection changes (Req 11.3). Nothing is logged, and the
// page title and the URL hash never carry document values (Req 11.12).
import { Eye, EyeOff, FileCheck, FileX } from 'lucide-react';
import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { AppConfig, Document, FieldDef, RelPath, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import type { SessionResult } from '../../../storage';
import {
  UNCATEGORISED,
  applyDraft,
  draftFromDocument,
  hasErrors,
  offeredCategoryIds,
  replaceDocument,
  validateDraft,
} from '../../forms/document-form';
import type { DocumentDraft, DraftErrors } from '../../forms/document-form';
import { maskNumber } from '../../format/mask';
import { DocumentPreviewSlot } from './preview-slot';

export interface DocumentDetailProps {
  doc: Document;
  vault: Vault;
  config: AppConfig;
  /** Saves the next vault through the session provider (`session.save`). */
  onSave: (next: Vault) => Promise<SessionResult<void>>;
  /** Asks the Library to confirm splitting the file at this path off into a new document (Req 12.3). */
  onSplit: (path: RelPath) => void;
}

type SaveState = 'idle' | 'pending' | 'saved' | { error: MessageKey };

export function DocumentDetail({ doc, vault, config, onSave, onSplit }: DocumentDetailProps): ReactNode {
  const { t } = useI18n();
  const ids = useId();
  const [draft, setDraft] = useState<DocumentDraft>(() => draftFromDocument(doc, config));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [reveal, setReveal] = useState(false);
  const [state, setState] = useState<SaveState>('idle');
  const pending = state === 'pending';
  const fid = (name: string): string => `${ids}-${name}`;

  const patch = (p: Partial<DocumentDraft>): void => {
    setDraft((d) => ({ ...d, ...p }));
    setState('idle');
  };
  const offered = offeredCategoryIds(config, vault, draft.memberIds);
  const categoryOptions = config.categories.filter((c) => offered.includes(c.id));
  const showUncategorised = doc.category === UNCATEGORISED || draft.category === UNCATEGORISED;

  const toggleMember = (id: string, on: boolean): void => {
    const memberIds = on ? [...draft.memberIds, id] : draft.memberIds.filter((m) => m !== id);
    const nextOffered = offeredCategoryIds(config, vault, memberIds);
    const keep = draft.category === UNCATEGORISED || nextOffered.includes(draft.category);
    patch({ memberIds, category: keep ? draft.category : '' });
  };

  const submit = async (markReviewed: boolean): Promise<void> => {
    if (pending) return;
    const found = validateDraft(draft, config, vault);
    setErrors(found);
    if (hasErrors(found)) {
      setState('idle');
      return;
    }
    setState('pending');
    const next = replaceDocument(vault, applyDraft(doc, draft, config, markReviewed ? true : doc.reviewed));
    const res = await onSave(next);
    setState(res.ok ? 'saved' : { error: errorMessageKey(res.error) });
  };

  const onSubmit = (e: FormEvent): void => {
    e.preventDefault();
    void submit(false);
  };

  const errText = (code: DraftErrors[keyof DraftErrors]): string | null => (code ? t(errorMessageKey(code)) : null);
  const number = draft.number.trim();
  const canSplit = doc.files.length >= 2;

  return (
    <form className="sk-detail sk-card" aria-labelledby={fid('h')} onSubmit={onSubmit} noValidate aria-busy={pending}>
      <h2 id={fid('h')} className="sk-subheading">
        {t('ui.detail.title')}
      </h2>

      <TextField id={fid('title')} label={t('ui.detail.field.title')} error={errText(errors.title)} required>
        <input
          id={fid('title')}
          className="sk-input"
          value={draft.title}
          autoComplete="off"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? `${fid('title')}-err` : undefined}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </TextField>

      <fieldset className="sk-detail-group">
        <legend className="sk-lib-label">{t('ui.detail.field.members')}</legend>
        {vault.members.map((m) => (
          <label key={m.id} className="sk-lib-check">
            <input
              type="checkbox"
              checked={draft.memberIds.includes(m.id)}
              onChange={(e) => toggleMember(m.id, e.target.checked)}
            />
            {m.displayName}
          </label>
        ))}
      </fieldset>

      <TextField id={fid('category')} label={t('ui.detail.field.category')} error={errText(errors.category)}>
        <select
          id={fid('category')}
          className="sk-input"
          value={draft.category}
          aria-invalid={errors.category ? true : undefined}
          aria-describedby={errors.category ? `${fid('category')}-err` : undefined}
          onChange={(e) => patch({ category: e.target.value })}
        >
          {draft.category === '' ? <option value="">{t('ui.detail.category.choose')}</option> : null}
          {showUncategorised ? <option value={UNCATEGORISED}>{t('ui.detail.category.uncategorised')}</option> : null}
          {categoryOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {t(c.label as MessageKey)}
            </option>
          ))}
        </select>
      </TextField>

      <div className="sk-detail-field">
        <label htmlFor={fid('number')} className="sk-lib-label">
          {t('ui.detail.field.number')}
        </label>
        {reveal ? (
          <div className="sk-detail-number">
            <input
              id={fid('number')}
              className="sk-input"
              value={draft.number}
              autoComplete="off"
              onChange={(e) => patch({ number: e.target.value })}
            />
            <button type="button" className="sk-button" onClick={() => setReveal(false)}>
              <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
              {t('ui.action.hide')}
            </button>
          </div>
        ) : (
          <div className="sk-detail-number">
            <output id={fid('number')} className="sk-input sk-detail-masked">
              {number === '' ? t('ui.detail.number.none') : maskNumber(number)}
            </output>
            <button
              type="button"
              className="sk-button"
              aria-label={t('ui.detail.number.show')}
              onClick={() => setReveal(true)}
            >
              <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
              {t('ui.action.reveal')}
            </button>
          </div>
        )}
      </div>

      <div className="sk-detail-row">
        <TextField id={fid('issued')} label={t('ui.detail.field.issuedOn')} error={errText(errors.issuedOn)} hint={t('ui.detail.field.dateHint')}>
          <input
            id={fid('issued')}
            className="sk-input"
            inputMode="numeric"
            placeholder="YYYY-MM-DD"
            value={draft.issuedOn}
            aria-invalid={errors.issuedOn ? true : undefined}
            aria-describedby={describe(fid('issued'), errors.issuedOn !== undefined)}
            onChange={(e) => patch({ issuedOn: e.target.value.trim() })}
          />
        </TextField>
        <TextField id={fid('expires')} label={t('ui.detail.field.expiresOn')} error={errText(errors.expiresOn)} hint={t('ui.detail.field.dateHint')}>
          <input
            id={fid('expires')}
            className="sk-input"
            inputMode="numeric"
            placeholder="YYYY-MM-DD"
            value={draft.expiresOn}
            aria-invalid={errors.expiresOn ? true : undefined}
            aria-describedby={describe(fid('expires'), errors.expiresOn !== undefined)}
            onChange={(e) => patch({ expiresOn: e.target.value.trim() })}
          />
        </TextField>
      </div>

      {config.documentFields.map((f) => (
        <ConfigField
          key={f.id}
          def={f}
          id={fid(`f-${f.id}`)}
          value={draft.fields[f.id] ?? ''}
          error={errText(errors[`field:${f.id}`])}
          onChange={(v) => patch({ fields: { ...draft.fields, [f.id]: v } })}
        />
      ))}

      <TextField id={fid('tags')} label={t('ui.detail.field.tags')} hint={t('ui.detail.field.tagsHint')} error={null}>
        <input
          id={fid('tags')}
          className="sk-input"
          value={draft.tags}
          autoComplete="off"
          aria-describedby={`${fid('tags')}-hint`}
          onChange={(e) => patch({ tags: e.target.value })}
        />
      </TextField>

      <TextField id={fid('notes')} label={t('ui.detail.field.notes')} error={null}>
        <textarea
          id={fid('notes')}
          className="sk-input sk-detail-notes"
          rows={4}
          value={draft.notes}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </TextField>

      <fieldset className="sk-detail-group">
        <legend className="sk-lib-label">{t('ui.detail.files.title')}</legend>
        <ol className="sk-detail-files">
          {doc.files.map((f, i) => {
            const missing = f.status === 'missing';
            const Icon = missing ? FileX : FileCheck;
            return (
              <li key={`${i}`} className="sk-detail-file">
                <span className="sk-detail-file-order">{t('ui.detail.files.item', { n: i + 1 })}</span>
                <input
                  className="sk-input"
                  aria-label={t('ui.detail.files.label', { n: i + 1 })}
                  value={draft.labels[i] ?? ''}
                  autoComplete="off"
                  onChange={(e) => patch({ labels: draft.labels.map((l, j) => (j === i ? e.target.value : l)) })}
                />
                <span className="sk-doc-status" data-doc-status={missing ? 'missing' : 'ok'}>
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>{t(missing ? 'ui.docStatus.missing' : 'ui.docStatus.linked')}</span>
                </span>
                <button
                  type="button"
                  className="sk-button"
                  disabled={pending || !canSplit}
                  aria-describedby={canSplit ? undefined : `${fid('split')}-why`}
                  onClick={() => onSplit(f.path)}
                >
                  {t('ui.split.action')}
                </button>
              </li>
            );
          })}
        </ol>
        {canSplit ? null : (
          <p id={`${fid('split')}-why`} className="sk-muted sk-detail-hint">
            {t('ui.split.reason')}
          </p>
        )}
      </fieldset>

      <DocumentPreviewSlot doc={doc} />

      <div className="sk-detail-actions">
        <button type="submit" className="sk-button sk-button-primary" disabled={pending}>
          {pending ? t('ui.detail.saving') : t('ui.detail.save')}
        </button>
        {!doc.reviewed ? (
          <button type="button" className="sk-button" disabled={pending} onClick={() => void submit(true)}>
            {t('ui.detail.markReviewed')}
          </button>
        ) : null}
      </div>
      <p role="status" className="sk-muted sk-detail-status">
        {state === 'pending'
          ? t('ui.detail.saving')
          : state === 'saved'
            ? t('ui.detail.saved')
            : typeof state === 'object'
              ? t(state.error)
              : hasErrors(errors)
                ? t('ui.detail.invalid')
                : ''}
      </p>
    </form>
  );
}

function describe(id: string, hasError: boolean): string {
  return hasError ? `${id}-err ${id}-hint` : `${id}-hint`;
}

interface TextFieldProps {
  id: string;
  label: string;
  error: string | null;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

function TextField({ id, label, error, hint, required, children }: TextFieldProps): ReactNode {
  return (
    <div className="sk-detail-field">
      <label htmlFor={id} className="sk-lib-label">
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="sk-muted sk-detail-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="sk-detail-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface ConfigFieldProps {
  def: FieldDef;
  id: string;
  value: string;
  error: string | null;
  onChange: (v: string) => void;
}

function ConfigField({ def, id, value, error, onChange }: ConfigFieldProps): ReactNode {
  const { t } = useI18n();
  const label = t(def.label as MessageKey);
  const common = { id, className: 'sk-input', 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-err` : undefined } as const;
  return (
    <TextField id={id} label={label} error={error}>
      {def.kind === 'select' ? (
        <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('ui.library.filter.all')}</option>
          {(def.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...common}
          type={def.kind === 'number' ? 'number' : 'text'}
          inputMode={def.kind === 'date' ? 'numeric' : undefined}
          placeholder={def.kind === 'date' ? 'YYYY-MM-DD' : undefined}
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(def.kind === 'date' ? e.target.value.trim() : e.target.value)}
        />
      )}
    </TextField>
  );
}
