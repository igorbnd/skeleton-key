// Timeline screen (Req 16, 21). All grouping comes from `buildTimelineModel`; `today` is the session clock's.
import { AlertTriangle, CalendarPlus, Check, ExternalLink, FileText, Loader, Pencil } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig, DateEntry, IsoDate, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';
import { useSession } from '../../app/session-provider';
import { useHashRoute } from '../../app/use-hash-route';
import { errorMessageKey } from '../../app/error-message';
import { isDerivedId, upsertDate } from '../../forms/date-form';
import { markDone } from '../../forms/mark-done';
import { formatIsoDate } from '../../format/date';
import { StatusChip } from '../../primitives/status-chip';
import { DateForm } from './date-form';
import type { DateFormTarget } from './date-form';
import { buildTimelineModel } from './model';
import type { TimelineDateItem, TimelineGroup } from './model';
import './timeline.css';

export function TimelineLoading(): ReactNode {
  const { t } = useI18n();
  return (
    <p role="status" className="sk-tl-state">
      <Loader size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>{t('ui.timeline.loading')}</span>
    </p>
  );
}

function TimelineError(): ReactNode {
  const { t } = useI18n();
  return (
    <div role="alert" className="sk-notice sk-notice-error sk-tl-state">
      <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
      <div>
        <p>{t('storage.error.INVALID_VAULT')}</p>
        <p>{t('ui.timeline.error.safe')}</p>
      </div>
    </div>
  );
}

interface ItemRowProps {
  item: TimelineDateItem;
  vault: Vault;
  config: AppConfig;
  onEdit: (entry: DateEntry) => void;
  onDone: (entry: DateEntry) => void;
  busy: boolean;
}

function ItemRow({ item, vault, config, onEdit, onDone, busy }: ItemRowProps): ReactNode {
  const { t, locale } = useI18n();
  const { entry, status } = item;
  const kind = config.dateKinds.find((k) => k.id === entry.kind);
  const names = entry.memberIds
    .map((id) => vault.members.find((m) => m.id === id)?.displayName)
    .filter((n) => n !== undefined);
  const derived = isDerivedId(entry.id);
  const docId = derived ? entry.id.slice('exp:'.length) : null;
  const hasDoc = docId !== null && vault.documents.some((d) => d.id === docId);
  const noteId = useId();
  return (
    <li className="sk-tl-row" data-status={status}>
      <StatusChip status={status} />
      <div className="sk-tl-row-body">
        <p className="sk-tl-row-title sk-wrap">{entry.title}</p>
        <p className="sk-muted">
          {kind !== undefined ? `${t(kind.label as MessageKey)} · ` : ''}
          <time dateTime={entry.date}>{formatIsoDate(entry.date, locale)}</time>
          {names.length > 0 ? ` · ${names.join(', ')}` : ''}
        </p>
        {kind?.officialNote !== undefined ? (
          <div className="sk-tl-note" role="group" aria-labelledby={noteId}>
            <blockquote id={noteId}>{t(kind.officialNote as MessageKey)}</blockquote>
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
        {hasDoc ? (
          <a className="sk-link sk-tl-doc" href={serializeHash({ screen: 'library', filter: { documentId: docId } })}>
            <FileText size={14} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.timeline.openDocument')}
          </a>
        ) : null}
        <div className="sk-tl-actions">
          <button type="button" className="sk-button" onClick={() => onEdit(entry)}>
            <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
            {t(derived ? 'ui.timeline.row.view' : 'ui.timeline.row.edit')}
            <span className="sk-visually-hidden">{`: ${entry.title}`}</span>
          </button>
          {!derived && !entry.done ? (
            <button type="button" className="sk-button" disabled={busy} onClick={() => onDone(entry)}>
              <Check size={16} strokeWidth={1.75} aria-hidden="true" />
              {t('ui.timeline.row.markDone')}
              <span className="sk-visually-hidden">{`: ${entry.title}`}</span>
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export interface TimelineViewProps {
  vault: Vault;
  config: AppConfig;
  today: IsoDate;
  groups: TimelineGroup[];
  memberId: string | undefined;
  showDone: boolean;
  onMember: (memberId: string | undefined) => void;
  onShowDone: (next: boolean) => void;
  onAddDate: () => void;
  onEdit: (entry: DateEntry) => void;
  onDone: (entry: DateEntry) => void;
  busy: boolean;
  /** Result of the last mark-done, already translated, or null. */
  notice: string | null;
}

export function TimelineView({ vault, config, groups, memberId, showDone, onMember, onShowDone, onAddDate, onEdit, onDone, busy, notice }: TimelineViewProps): ReactNode {
  const { t } = useI18n();
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const filtered = memberId !== undefined || showDone;
  const heading: Record<TimelineGroup['period'], MessageKey> = {
    past: 'ui.timeline.group.past',
    'today-and-later': 'ui.timeline.group.later',
  };
  return (
    <div className="sk-tl">
      <p role="status" className="sk-muted sk-tl-notice">
        {notice ?? ''}
      </p>
      <div className="sk-tl-controls">
        <label className="sk-tl-field">
          <span className="sk-tl-label">{t('ui.timeline.filter.member')}</span>
          <select
            className="sk-input"
            value={memberId ?? ''}
            onChange={(e) => onMember(e.target.value || undefined)}
          >
            <option value="">{t('ui.timeline.filter.all')}</option>
            {vault.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="sk-tl-check">
          <input type="checkbox" checked={showDone} onChange={(e) => onShowDone(e.target.checked)} />
          {t('ui.timeline.showDone')}
        </label>
        {total > 0 ? (
          <button type="button" className="sk-button" onClick={onAddDate}>
            <CalendarPlus size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.timeline.addDate')}
          </button>
        ) : null}
      </div>

      {total === 0 ? (
        <section className="sk-empty sk-tl-empty" aria-labelledby="sk-tl-empty">
          <CalendarPlus size={24} strokeWidth={1.75} aria-hidden="true" />
          <h2 id="sk-tl-empty" className="sk-subheading">
            {t('ui.timeline.empty.title')}
          </h2>
          <p>{t(filtered ? 'ui.timeline.empty.filtered' : 'ui.timeline.empty.body')}</p>
          <button type="button" className="sk-button sk-button-primary" onClick={onAddDate}>
            <CalendarPlus size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.timeline.addDate')}
          </button>
        </section>
      ) : (
        groups.map((g) => {
          const id = `sk-tl-${g.period}`;
          return (
            <section key={g.period} aria-labelledby={id} className="sk-stack">
              <h2 id={id} className="sk-subheading">
                {t(heading[g.period])}
              </h2>
              {g.items.length === 0 ? (
                <p className="sk-muted">{t('ui.timeline.group.empty')}</p>
              ) : (
                <ol className="sk-tl-list">
                  {g.items.map((item) => (
                    <ItemRow key={item.entry.id} item={item} vault={vault} config={config} onEdit={onEdit} onDone={onDone} busy={busy} />
                  ))}
                </ol>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

export function Timeline({ config }: { config: AppConfig }): ReactNode {
  const { session, clock, revision, save, nextId } = useSession();
  const { t } = useI18n();
  const { route, replace } = useHashRoute();
  const [showDone, setShowDone] = useState(false);
  const [form, setForm] = useState<DateFormTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const today = clock.today();
  const vault = session?.vault ?? null;
  const memberId = route.screen === 'timeline' ? route.filter?.memberId : undefined;
  const built = useMemo(() => {
    if (vault === null) return null;
    try {
      return buildTimelineModel(vault, config, today, memberId === undefined ? { showDone } : { showDone, memberId });
    } catch {
      return 'error' as const;
    }
    // `revision` changes whenever the mutable session's vault does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault, config, today, memberId, showDone, revision]);

  if (vault === null || built === null) return <TimelineLoading />;
  if (built === 'error') return <TimelineError />;

  const onDone = async (entry: DateEntry): Promise<void> => {
    if (busy) return;
    const next = markDone(entry, today);
    if (!next.ok) {
      setNotice(t(errorMessageKey(next.error.code === 'INVALID_DATE' ? 'INVALID_DATE' : 'INVALID_RECURRENCE')));
      return;
    }
    setBusy(true);
    const res = await save(upsertDate(vault, next.value));
    setBusy(false);
    setNotice(res.ok ? t(entry.recurrence === null ? 'ui.timeline.markDone.done' : 'ui.timeline.markDone.next') : t(errorMessageKey(res.error)));
  };

  return (
    <>
    <TimelineView
      vault={vault}
      config={config}
      today={today}
      groups={built}
      memberId={memberId}
      showDone={showDone}
      onMember={(id) => replace(id === undefined ? { screen: 'timeline' } : { screen: 'timeline', filter: { memberId: id } })}
      onShowDone={setShowDone}
      onAddDate={() => setForm({ mode: 'new' })}
      onEdit={(entry) => setForm({ mode: 'edit', entry })}
      onDone={(entry) => void onDone(entry)}
      busy={busy}
      notice={notice}
    />
    {form === null ? null : (
      <DateForm
        target={form}
        vault={vault}
        config={config}
        today={today}
        defaultMemberIds={memberId === undefined ? [] : [memberId]}
        nextId={nextId}
        onSave={save}
        onClose={() => setForm(null)}
      />
    )}
    </>
  );
}
