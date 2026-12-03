// Add documents (Req 15): a Drop_Zone over the Library, an "Add documents" button, the explanation
// for modes without write access, and the Add_Dialog. Files are copied into the folder by the session
// (create-only). Nothing here deletes, renames, moves or overwrites a user file (Req 15.17).
import { FilePlus, Upload, UserPlus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { DragEvent, FormEvent, ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { useSession } from '../../app/session-provider';
import { buildAddPlan } from '../../forms/add-plan';
import { categoriesForSelection } from '../../forms/category-intersection';
import { addQuickMember } from '../../forms/member-form';
import { Modal } from '../../primitives/modal';
import './add-documents.css';

type Mode = 'one-document' | 'separate';

const stemOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

const hasFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer.types).includes('Files');

export interface AddDocumentsAreaProps {
  config: AppConfig;
  /** Called with the id of the first new document after a successful add. */
  onAdded: (documentId: string) => void;
  children: ReactNode;
}

/** Wraps the Library region: drop target (only with `addFiles`), the button and its dialogs. */
export function AddDocumentsArea({ config, onAdded, children }: AddDocumentsAreaProps): ReactNode {
  const { t } = useI18n();
  const { session } = useSession();
  const addFiles = session?.capabilities.addFiles === true;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const [explain, setExplain] = useState(false);
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const hintId = useId();

  const open = (list: FileList | File[] | null | undefined): void => {
    const arr = list ? Array.from(list) : [];
    if (arr.length > 0) setFiles(arr);
  };

  const dropProps = addFiles
    ? {
        onDragEnter: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          depth.current += 1;
          setDragging(true);
        },
        onDragOver: (e: DragEvent) => {
          if (hasFiles(e)) e.preventDefault();
        },
        onDragLeave: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) setDragging(false);
        },
        onDrop: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          depth.current = 0;
          setDragging(false);
          open(e.dataTransfer.files);
        },
      }
    : {};

  return (
    <div className="sk-dropzone" data-dragging={dragging} data-droppable={addFiles} {...dropProps}>
      <div className="sk-add-bar">
        <button
          type="button"
          className="sk-button sk-button-primary"
          aria-describedby={addFiles ? hintId : undefined}
          onClick={() => (addFiles ? inputRef.current?.click() : setExplain(true))}
        >
          <FilePlus size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('ui.add.button')}
        </button>
        {addFiles ? (
          <p id={hintId} className="sk-muted">
            {t('ui.add.hint')}
          </p>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          tabIndex={-1}
          aria-hidden="true"
          data-testid="sk-add-input"
          onChange={(e) => {
            open(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {children}
      {dragging ? (
        <div className="sk-drop-overlay" aria-hidden="true">
          <Upload size={20} strokeWidth={1.75} />
          <span>{t('ui.add.drop')}</span>
        </div>
      ) : null}
      {explain ? (
        <Modal open onOpenChange={(o) => (o ? undefined : setExplain(false))} title={t('ui.add.explain.title')} description={t('ui.add.explain.body')} closeLabel={t('ui.action.close')}>
          <div className="sk-detail-actions">
            <button type="button" className="sk-button" onClick={() => setExplain(false)}>
              {t('ui.action.close')}
            </button>
          </div>
        </Modal>
      ) : null}
      {files !== null ? (
        <AddDialog
          config={config}
          files={files}
          onClose={() => setFiles(null)}
          onAdded={(id) => {
            onAdded(id);
          }}
        />
      ) : null}
    </div>
  );
}

interface AddDialogProps {
  config: AppConfig;
  files: File[];
  onClose: () => void;
  onAdded: (documentId: string) => void;
}

function AddDialog({ config, files, onClose, onAdded }: AddDialogProps): ReactNode {
  const { t, tPlural } = useI18n();
  const announce = useAnnounce();
  const { session, addDocuments } = useSession();
  const members = session?.vault.members ?? [];
  const canAddMember = config.memberTypes.length > 0;
  // The short member form starts open when there is nobody to choose yet.
  const [memberFormOpen, setMemberFormOpen] = useState(members.length === 0);
  const memberFormId = useId();
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState(() => stemOf(files[0]?.name ?? ''));
  const [mode, setMode] = useState<Mode>('one-document');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [failed, setFailed] = useState(false);
  const [renamed, setRenamed] = useState(0);
  const [done, setDone] = useState(false);

  const memberTypes = Array.from(new Set(members.filter((m) => memberIds.includes(m.id)).map((m) => m.type)));
  const categories = categoriesForSelection(config, memberTypes);
  const chosen = config.categories.find((c) => c.id === category);
  const folder = chosen ? (chosen.uploadFolder ?? chosen.folderAliases[0] ?? '') : '';
  const effectiveMode: Mode = files.length > 1 ? mode : 'one-document';

  const toggleMember = (id: string): void => {
    const next = memberIds.includes(id) ? memberIds.filter((x) => x !== id) : [...memberIds, id];
    setMemberIds(next);
    // A category the new selection no longer offers is cleared.
    const types = Array.from(new Set(members.filter((m) => next.includes(m.id)).map((m) => m.type)));
    if (category !== '' && !categoriesForSelection(config, types).some((c) => c.id === category)) setCategory('');
    setError(null);
  };

  const confirm = async (): Promise<void> => {
    if (busy) return;
    const plan = buildAddPlan(config, { memberIds, memberTypes, category, title, files, mode: effectiveMode });
    if (!plan.ok) {
      setError(errorMessageKey(plan.error.code));
      return;
    }
    setError(null);
    setFailed(false);
    setBusy(true);
    const res = await addDocuments(files, { memberIds, category, title: title.trim(), mode: effectiveMode });
    setBusy(false);
    if (!res.ok) {
      setError(errorMessageKey(res.error));
      setFailed(true);
      return;
    }
    const ids = res.value.documentIds;
    const added = (session?.vault.documents ?? []).filter((d) => ids.includes(d.id));
    const stored = new Set(added.flatMap((d) => d.files.map((f) => f.fingerprint.name)));
    const changed = files.filter((f) => !stored.has(f.name)).length;
    announce(tPlural('ui.add.done', ids.length, { n: ids.length }));
    if (ids[0] !== undefined) onAdded(ids[0]);
    if (changed > 0) {
      setRenamed(changed);
      setDone(true);
    } else {
      onClose();
    }
  };

  return (
    <Modal
      open
      onOpenChange={(o) => (o || busy ? undefined : onClose())}
      title={t('ui.add.title')}
      description={t('ui.add.copies')}
      closeLabel={t('ui.action.close')}
      dismissible={!busy}
    >
      {done ? (
        <>
          <p role="status">{tPlural('ui.add.done', 1, { n: 1 })}</p>
          <p className="sk-muted">{tPlural('ui.add.renamed', renamed, { n: renamed })}</p>
          <div className="sk-detail-actions">
            <button type="button" className="sk-button sk-button-primary" onClick={onClose}>
              {t('ui.action.close')}
            </button>
          </div>
        </>
      ) : (
        <div className="sk-add-form">
          <p className="sk-muted">{tPlural('ui.add.files', files.length, { n: files.length })}</p>
          {members.length > 0 ? (
            <fieldset className="sk-detail-group" disabled={busy}>
              <legend className="sk-lib-label">{t('ui.add.members')}</legend>
              {members.map((m) => (
                <label key={m.id} className="sk-lib-check">
                  <input type="checkbox" checked={memberIds.includes(m.id)} onChange={() => toggleMember(m.id)} />
                  {m.displayName}
                </label>
              ))}
            </fieldset>
          ) : canAddMember ? (
            <p className="sk-muted">{t('ui.add.newMember.none')}</p>
          ) : null}
          {canAddMember && members.length > 0 ? (
            <button
              type="button"
              className="sk-button sk-add-member-toggle"
              aria-expanded={memberFormOpen}
              aria-controls={memberFormId}
              disabled={busy}
              onClick={() => setMemberFormOpen((o) => !o)}
            >
              <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
              {t('ui.members.add')}
            </button>
          ) : null}
          {canAddMember && memberFormOpen ? (
            <NewMemberForm
              id={memberFormId}
              config={config}
              disabled={busy}
              onAdded={(id) => {
                // The new member is chosen straight away; the category list follows their type.
                setMemberIds((ids) => [...ids, id]);
                setMemberFormOpen(false);
                setError(null);
              }}
            />
          ) : null}
          <label className="sk-detail-field">
            <span className="sk-lib-label">{t('ui.add.category')}</span>
            <select
              className="sk-input"
              value={category}
              disabled={busy}
              onChange={(e) => {
                setCategory(e.target.value);
                setError(null);
              }}
            >
              <option value="">{t('ui.add.categoryPlaceholder')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.label as MessageKey)}
                </option>
              ))}
            </select>
          </label>
          {folder !== '' ? <p className="sk-muted">{t('ui.add.destination', { folder })}</p> : null}
          <label className="sk-detail-field">
            <span className="sk-lib-label">{t('ui.add.titleLabel')}</span>
            <input
              className="sk-input"
              type="text"
              value={title}
              disabled={busy}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
            />
          </label>
          {files.length > 1 ? (
            <fieldset className="sk-detail-group" disabled={busy}>
              <legend className="sk-lib-label">{t('ui.add.mode')}</legend>
              <label className="sk-lib-check">
                <input type="radio" name="sk-add-mode" checked={mode === 'one-document'} onChange={() => setMode('one-document')} />
                {t('ui.add.modeOne')}
              </label>
              <label className="sk-lib-check">
                <input type="radio" name="sk-add-mode" checked={mode === 'separate'} onChange={() => setMode('separate')} />
                {t('ui.add.modeSeparate')}
              </label>
            </fieldset>
          ) : null}
          {error ? (
            <p role="alert" className="sk-detail-error">
              {t(error)}
            </p>
          ) : null}
          {failed ? <p className="sk-muted">{t('ui.add.failed')}</p> : null}
          {busy ? (
            <p role="status" className="sk-muted">
              {t('ui.add.busy')}
            </p>
          ) : null}
          <div className="sk-detail-actions">
            {failed ? null : (
              <button type="button" className="sk-button sk-button-primary" disabled={busy} aria-busy={busy} onClick={() => void confirm()}>
                {t('ui.add.confirm')}
              </button>
            )}
            <button type="button" className="sk-button" disabled={busy} onClick={onClose}>
              {failed ? t('ui.action.close') : t('ui.action.cancel')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

interface NewMemberFormProps {
  id: string;
  config: AppConfig;
  disabled: boolean;
  /** Called with the new member's id once the vault is saved. */
  onAdded: (memberId: string) => void;
}

/** A short form inside the Add_Dialog: a type (when the app has more than one) and a name. Saved at once. */
function NewMemberForm({ id, config, disabled, onAdded }: NewMemberFormProps): ReactNode {
  const { t } = useI18n();
  const announce = useAnnounce();
  const { session, save, nextId } = useSession();
  const fid = useId();
  const [type, setType] = useState(config.memberTypes[0]?.id ?? '');
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (pending || disabled || session === null) return;
    const res = addQuickMember(session.vault, config, { type, displayName: name }, nextId());
    if (!res.ok) {
      setError(errorMessageKey(res.error));
      return;
    }
    setError(null);
    setPending(true);
    const saved = await save(res.value.vault);
    setPending(false);
    if (!saved.ok) {
      setError(errorMessageKey(saved.error));
      return;
    }
    announce(t('ui.members.saved'));
    onAdded(res.value.member.id);
  };

  return (
    <form id={id} className="sk-add-member" onSubmit={(e) => void submit(e)} noValidate aria-busy={pending}>
      <fieldset className="sk-detail-group" disabled={disabled || pending}>
        <legend className="sk-lib-label">{t('ui.add.newMember.heading')}</legend>
        {config.memberTypes.length > 1 ? (
          <label className="sk-detail-field" htmlFor={`${fid}-type`}>
            <span className="sk-lib-label">{t('ui.add.newMember.type')}</span>
            <select id={`${fid}-type`} className="sk-input" value={type} onChange={(e) => setType(e.target.value)}>
              {config.memberTypes.map((mt) => (
                <option key={mt.id} value={mt.id}>
                  {t(mt.label as MessageKey)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="sk-detail-field" htmlFor={`${fid}-name`}>
          <span className="sk-lib-label">{t('ui.add.newMember.name')}</span>
          <input
            id={`${fid}-name`}
            className="sk-input"
            type="text"
            value={name}
            aria-invalid={error !== null}
            aria-describedby={error !== null ? `${fid}-error` : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
        </label>
        {error !== null ? (
          <p id={`${fid}-error`} role="alert" className="sk-detail-error">
            {t(error)}
          </p>
        ) : null}
        <div className="sk-detail-actions">
          <button type="submit" className="sk-button sk-button-primary" aria-busy={pending}>
            {t('ui.add.newMember.save')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
