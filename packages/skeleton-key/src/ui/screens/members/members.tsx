// Members screen (Req 18): members grouped by type, the member form, and guarded removal.
// Pure logic is in `forms/member-form.ts` and `forms/member-removal.ts`.
import { Loader, Pencil, Trash2, UserPlus } from 'lucide-react';
import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { AppConfig, FieldDef, Member, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import type { SessionResult } from '../../../storage';
import { errorMessageKey } from '../../app/error-message';
import { useAnnounce } from '../../app/live-region';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';
import { useSession } from '../../app/session-provider';
import {
  draftFromMember,
  emptyMemberDraft,
  hasMemberErrors,
  memberFromDraft,
  memberTypeOf,
  MEMBER_COLORS,
  resolveMemberColor,
  upsertMember,
  validateMemberDraft,
  withType,
} from '../../forms/member-form';
import type { MemberDraft, MemberErrors } from '../../forms/member-form';
import { removeMember } from '../../forms/member-removal';
import type { MemberRemovalError } from '../../forms/member-removal';
import { resolveIcon } from '../../icons';
import { Modal } from '../../primitives/modal';
import './members.css';

type FormTarget = { mode: 'new' } | { mode: 'edit'; member: Member };
type Blocked = MemberRemovalError & { memberId: string };

function Swatch({ color }: { color: string }): ReactNode {
  return <span className="sk-mem-swatch" data-color={resolveMemberColor(color)} aria-hidden="true" />;
}

export function MembersLoading(): ReactNode {
  const { t } = useI18n();
  return (
    <p role="status" className="sk-mem-state">
      <Loader size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>{t('ui.members.loading')}</span>
    </p>
  );
}

interface RowProps {
  member: Member;
  blocked: Blocked | null;
  busy: boolean;
  onEdit: () => void;
  onRemove: () => void;
}

function MemberRow({ member, blocked, busy, onEdit, onRemove }: RowProps): ReactNode {
  const { t, tPlural } = useI18n();
  const color = resolveMemberColor(member.color);
  return (
    <li className="sk-card sk-mem-row">
      <div className="sk-mem-main">
        <Swatch color={member.color} />
        <div className="sk-mem-text">
          <p className="sk-mem-name sk-wrap">{member.displayName}</p>
          <p className="sk-muted">{t(`ui.memberColor.${color}` as MessageKey)}</p>
        </div>
        <div className="sk-mem-actions">
          <button type="button" className="sk-button" onClick={onEdit}>
            <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.action.edit')}
            <span className="sk-visually-hidden">{`: ${member.displayName}`}</span>
          </button>
          <button type="button" className="sk-button" disabled={busy} onClick={onRemove}>
            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.action.remove')}
            <span className="sk-visually-hidden">{`: ${member.displayName}`}</span>
          </button>
        </div>
      </div>
      {blocked !== null ? (
        <div role="alert" className="sk-notice sk-notice-error sk-mem-blocked">
          <p>{t(errorMessageKey('MEMBER_IN_USE'))}</p>
          <ul className="sk-mem-uses">
            {blocked.documentCount > 0 ? (
              <li>
                {tPlural('ui.members.inUse.documents', blocked.documentCount, { n: blocked.documentCount })}{' '}
                <a className="sk-link" href={serializeHash({ screen: 'library', filter: { memberId: member.id } })}>
                  {t('ui.members.inUse.edit')}
                  <span className="sk-visually-hidden">{` (${t('ui.members.inUse.documents.link')})`}</span>
                </a>
              </li>
            ) : null}
            {blocked.dateCount > 0 ? (
              <li>
                {tPlural('ui.members.inUse.dates', blocked.dateCount, { n: blocked.dateCount })}{' '}
                <a className="sk-link" href={serializeHash({ screen: 'timeline', filter: { memberId: member.id } })}>
                  {t('ui.members.inUse.edit')}
                  <span className="sk-visually-hidden">{` (${t('ui.members.inUse.dates.link')})`}</span>
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

export interface MembersViewProps {
  vault: Vault;
  config: AppConfig;
  blocked: Blocked | null;
  busy: boolean;
  /** Already translated result of the last action, or null. */
  notice: string | null;
  onAdd: () => void;
  onEdit: (m: Member) => void;
  onRemove: (m: Member) => void;
}

export function MembersView({ vault, config, blocked, busy, notice, onAdd, onEdit, onRemove }: MembersViewProps): ReactNode {
  const { t } = useI18n();
  if (vault.members.length === 0) {
    return (
      <section className="sk-empty sk-card sk-mem-empty" aria-labelledby="sk-mem-empty">
        <UserPlus size={24} strokeWidth={1.75} aria-hidden="true" />
        <h2 id="sk-mem-empty" className="sk-subheading">
          {t('ui.members.empty.title')}
        </h2>
        <p>{t('ui.members.empty.body')}</p>
        <button type="button" className="sk-button sk-button-primary" onClick={onAdd}>
          <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('ui.members.add')}
        </button>
      </section>
    );
  }
  // Members whose type the config no longer lists still show, in a last group, so none is hidden.
  const known = new Set(config.memberTypes.map((ty) => ty.id));
  const orphans = vault.members.filter((m) => !known.has(m.type));
  return (
    <div className="sk-mem">
      <p role="status" className="sk-muted sk-mem-notice">
        {notice ?? ''}
      </p>
      <div>
        <button type="button" className="sk-button sk-button-primary" onClick={onAdd}>
          <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('ui.members.add')}
        </button>
      </div>
      {config.memberTypes.map((type) => {
        const members = vault.members.filter((m) => m.type === type.id);
        if (members.length === 0) return null;
        const Icon = resolveIcon(type.icon);
        const hid = `sk-mem-g-${type.id}`;
        return (
          <section key={type.id} aria-labelledby={hid} className="sk-stack">
            <h2 id={hid} className="sk-subheading sk-mem-group">
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              {t(type.plural as MessageKey)}
            </h2>
            <ul className="sk-mem-list">
              {members.map((m) => (
                <MemberRow
                  key={m.id}
                  member={m}
                  blocked={blocked?.memberId === m.id ? blocked : null}
                  busy={busy}
                  onEdit={() => onEdit(m)}
                  onRemove={() => onRemove(m)}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {orphans.length > 0 ? (
        <section aria-labelledby="sk-mem-g-other" className="sk-stack">
          <h2 id="sk-mem-g-other" className="sk-subheading sk-mem-group">
            {t('ui.members.otherGroup')}
          </h2>
          <ul className="sk-mem-list">
            {orphans.map((m) => (
              <MemberRow
                key={m.id}
                member={m}
                blocked={blocked?.memberId === m.id ? blocked : null}
                busy={busy}
                onEdit={() => onEdit(m)}
                onRemove={() => onRemove(m)}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ErrorLine({ id, text }: { id: string; text: string | null }): ReactNode {
  return text === null ? null : (
    <p id={id} className="sk-detail-error" role="alert">
      {text}
    </p>
  );
}

function FieldInput({ def, id, value, onChange }: { def: FieldDef; id: string; value: string; onChange: (v: string) => void }): ReactNode {
  const { t } = useI18n();
  if (def.kind === 'select') {
    return (
      <select id={id} className="sk-input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('ui.members.field.unset')}</option>
        {(def.options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      id={id}
      className="sk-input"
      type={def.kind === 'number' ? 'number' : def.kind === 'date' ? 'date' : 'text'}
      {...(def.kind === 'number' ? { inputMode: 'decimal' as const } : {})}
      value={value}
      autoComplete="off"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

interface FormProps {
  target: FormTarget;
  vault: Vault;
  config: AppConfig;
  nextId: () => string;
  onSave: (next: Vault) => Promise<SessionResult<void>>;
  onClose: (saved: Member | null) => void;
}

export function MemberForm({ target, vault, config, nextId, onSave, onClose }: FormProps): ReactNode {
  const { t } = useI18n();
  const ids = useId();
  const fid = (n: string): string => `${ids}-${n}`;
  const editing = target.mode === 'edit' ? target.member : null;
  const [draft, setDraft] = useState<MemberDraft>(() =>
    editing === null ? emptyMemberDraft(config, vault) : draftFromMember(editing),
  );
  const [errors, setErrors] = useState<MemberErrors>({});
  const [state, setState] = useState<'idle' | 'pending' | { error: MessageKey }>('idle');
  const pending = state === 'pending';
  const type = memberTypeOf(config, draft.type);
  const patch = (p: Partial<MemberDraft>): void => {
    setDraft((d) => ({ ...d, ...p }));
    setState('idle');
  };

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (pending) return;
    const found = validateMemberDraft(draft);
    setErrors(found);
    if (hasMemberErrors(found)) return;
    const member = memberFromDraft(draft, config, editing?.id ?? nextId());
    setState('pending');
    const res = await onSave(upsertMember(vault, member));
    if (res.ok) onClose(member);
    else setState({ error: errorMessageKey(res.error) });
  };

  const nameErr = errors.displayName ? t(errorMessageKey(errors.displayName)) : null;
  return (
    <Modal
      open
      onOpenChange={(o) => (o ? undefined : onClose(null))}
      title={t(editing === null ? 'ui.members.form.title.new' : 'ui.members.form.title.edit')}
      closeLabel={t('ui.action.close')}
    >
      <form className="sk-df" onSubmit={(e) => void submit(e)} noValidate aria-busy={pending}>
        <div className="sk-df-field">
          <label htmlFor={fid('name')} className="sk-tl-label">
            {t('ui.members.field.name')} <span aria-hidden="true">*</span>
          </label>
          <input
            id={fid('name')}
            className="sk-input"
            value={draft.displayName}
            autoComplete="off"
            aria-invalid={nameErr ? true : undefined}
            aria-describedby={nameErr ? `${fid('name')}-err` : undefined}
            onChange={(e) => patch({ displayName: e.target.value })}
          />
          <ErrorLine id={`${fid('name')}-err`} text={nameErr} />
        </div>

        {config.memberTypes.length > 1 ? (
          <div className="sk-df-field">
            <label htmlFor={fid('type')} className="sk-tl-label">
              {t('ui.members.field.type')}
            </label>
            <select
              id={fid('type')}
              className="sk-input"
              value={draft.type}
              onChange={(e) => {
                setDraft(withType(draft, e.target.value));
                setState('idle');
              }}
            >
              {config.memberTypes.map((ty) => (
                <option key={ty.id} value={ty.id}>
                  {t(ty.label as MessageKey)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <fieldset className="sk-df-group">
          <legend className="sk-tl-label">{t('ui.members.field.color')}</legend>
          <div className="sk-mem-colors">
            {MEMBER_COLORS.map((c) => (
              <label key={c} className="sk-mem-color">
                <input
                  type="radio"
                  name={fid('color')}
                  value={c}
                  checked={resolveMemberColor(draft.color) === c}
                  onChange={() => patch({ color: c })}
                />
                <Swatch color={c} />
                {t(`ui.memberColor.${c}` as MessageKey)}
              </label>
            ))}
          </div>
        </fieldset>

        {(type?.fields ?? []).map((def) => (
          <div key={`${draft.type}:${def.id}`} className="sk-df-field">
            <label htmlFor={fid(`f-${def.id}`)} className="sk-tl-label">
              {t(def.label as MessageKey)}
            </label>
            <FieldInput
              def={def}
              id={fid(`f-${def.id}`)}
              value={draft.fields[def.id] ?? ''}
              onChange={(v) => patch({ fields: { ...draft.fields, [def.id]: v } })}
            />
          </div>
        ))}

        <div className="sk-df-actions">
          <button type="submit" className="sk-button sk-button-primary" disabled={pending}>
            {pending ? t('ui.detail.saving') : t('ui.action.save')}
          </button>
          <button type="button" className="sk-button" disabled={pending} onClick={() => onClose(null)}>
            {t('ui.action.cancel')}
          </button>
        </div>
        <p role="status" className="sk-muted">
          {typeof state === 'object' ? t(state.error) : hasMemberErrors(errors) ? t('ui.detail.invalid') : ''}
        </p>
      </form>
    </Modal>
  );
}

export function Members({ config }: { config: AppConfig }): ReactNode {
  const { session, revision, save, nextId } = useSession();
  const { t } = useI18n();
  const announce = useAnnounce();
  const [form, setForm] = useState<FormTarget | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // `revision` changes whenever the mutable session's vault does.
  void revision;
  const vault = session?.vault ?? null;
  if (vault === null) return <MembersLoading />;

  const onRemove = async (m: Member): Promise<void> => {
    if (busy) return;
    const res = removeMember(vault, m.id);
    if (!res.ok) {
      setBlocked({ ...res.error, memberId: m.id });
      return;
    }
    setBlocked(null);
    setBusy(true);
    const saved = await save(res.value);
    setBusy(false);
    const msg = saved.ok ? t('ui.members.removed') : t(errorMessageKey(saved.error));
    setNotice(msg);
    announce(msg, saved.ok ? 'status' : 'alert');
  };

  return (
    <>
      <MembersView
        vault={vault}
        config={config}
        blocked={blocked}
        busy={busy}
        notice={notice}
        onAdd={() => {
          setBlocked(null);
          setForm({ mode: 'new' });
        }}
        onEdit={(m) => {
          setBlocked(null);
          setForm({ mode: 'edit', member: m });
        }}
        onRemove={(m) => void onRemove(m)}
      />
      {form === null ? null : (
        <MemberForm
          target={form}
          vault={vault}
          config={config}
          nextId={nextId}
          onSave={save}
          onClose={(saved) => {
            setForm(null);
            if (saved !== null) setNotice(t('ui.members.saved'));
          }}
        />
      )}
    </>
  );
}
