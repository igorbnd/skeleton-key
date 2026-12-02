// Dashboard screen (Req 9). All numbers come from `buildDashboardModel`; `today` is the session clock's.
import { AlertTriangle, FilePlus, FileWarning, Inbox, Loader, UserPlus } from 'lucide-react';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { diffDays, resolveLeadDays, statusOf } from '../../../core';
import type { AppConfig, DateEntry, IsoDate, Status, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { useI18n } from '../../app/i18n-provider';
import { NewsSlot } from '../../app/news-slot';
import { serializeHash } from '../../app/route';
import { useSession } from '../../app/session-provider';
import { formatIsoDate, formatRelativeDays } from '../../format/date';
import { resolveIcon } from '../../icons';
import { StatusChip } from '../../primitives/status-chip';
import { buildDashboardModel } from './model';
import type { DashboardModel } from './model';
import './dashboard.css';

const STATUS_ORDER: readonly Status[] = ['overdue', 'due-soon', 'upcoming', 'done'];

export function DashboardLoading(): ReactNode {
  const { t } = useI18n();
  return (
    <p role="status" className="sk-dash-state">
      <Loader size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>{t('ui.dashboard.loading')}</span>
    </p>
  );
}

function DashboardError(): ReactNode {
  const { t } = useI18n();
  return (
    <div role="alert" className="sk-notice sk-notice-error sk-dash-state">
      <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
      <div>
        <p>{t('storage.error.INVALID_VAULT')}</p>
        <p>{t('ui.dashboard.error.safe')}</p>
      </div>
    </div>
  );
}

export interface DashboardViewProps {
  vault: Vault;
  config: AppConfig;
  today: IsoDate;
  addFiles: boolean;
  model: DashboardModel;
}

export function DashboardView({ vault, config, today, addFiles, model }: DashboardViewProps): ReactNode {
  const { t, tPlural, locale } = useI18n();
  const noMembers = vault.members.length === 0;
  const empty = vault.documents.length === 0 && vault.dates.length === 0;
  const memberName = new Map(vault.members.map((m) => [m.id, m.displayName]));
  const kindLabel = new Map(config.dateKinds.map((k) => [k.id, k.label]));

  const statusFor = (entry: DateEntry): Status =>
    statusOf(entry, today, resolveLeadDays(entry, vault.settings, config.dateKinds));

  return (
    <div className="sk-dash">
      {empty ? (
        <section className="sk-empty sk-dash-empty" aria-labelledby="sk-dash-empty">
          <Inbox size={24} strokeWidth={1.75} aria-hidden="true" />
          <h2 id="sk-dash-empty" className="sk-subheading">
            {t('ui.dashboard.empty.title')}
          </h2>
          {addFiles ? (
            <>
              <p>{t('ui.dashboard.empty.addDocuments')}</p>
              <a className="sk-button sk-button-primary" href={serializeHash({ screen: 'library' })}>
                <FilePlus size={16} strokeWidth={1.75} aria-hidden="true" />
                {t('ui.dashboard.addDocuments')}
              </a>
            </>
          ) : (
            <p>{t('ui.dashboard.empty.copyFiles')}</p>
          )}
        </section>
      ) : null}

      {noMembers ? (
        <section className="sk-empty sk-dash-empty" aria-labelledby="sk-dash-nomembers">
          <UserPlus size={24} strokeWidth={1.75} aria-hidden="true" />
          <h2 id="sk-dash-nomembers" className="sk-subheading">
            {t('ui.dashboard.members.empty.title')}
          </h2>
          <p>{t('ui.dashboard.members.empty.body')}</p>
          <a className="sk-button sk-button-primary" href={serializeHash({ screen: 'members' })}>
            <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.dashboard.members.add')}
          </a>
        </section>
      ) : null}

      {!empty ? (
        <>
          <section aria-labelledby="sk-dash-counts" className="sk-stack">
            <h2 id="sk-dash-counts" className="sk-subheading">
              {t('ui.dashboard.counts.heading')}
            </h2>
            <ul className="sk-dash-counts">
              {STATUS_ORDER.map((s) => (
                <li key={s}>
                  <a
                    className="sk-dash-count"
                    href={serializeHash({ screen: 'library', filter: { status: s } })}
                  >
                    <StatusChip status={s} count={model.counts[s]} />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="sk-dash-next" className="sk-stack">
            <h2 id="sk-dash-next" className="sk-subheading">
              {t('ui.dashboard.next.heading')}
            </h2>
            {model.next.length === 0 ? (
              <p className="sk-muted">{t('ui.dashboard.next.empty')}</p>
            ) : (
              <ol className="sk-dash-next">
                {model.next.map((entry) => {
                  const days = diffDays(today, entry.date);
                  const names = entry.memberIds.map((id) => memberName.get(id)).filter((n) => n !== undefined);
                  const label = kindLabel.get(entry.kind);
                  return (
                    <li key={entry.id} className="sk-dash-row">
                      <StatusChip status={statusFor(entry)} />
                      <div className="sk-dash-row-body">
                        <p className="sk-dash-row-title sk-wrap">{entry.title}</p>
                        <p className="sk-muted">
                          {label !== undefined ? `${t(label as MessageKey)} · ` : ''}
                          <time dateTime={entry.date}>{formatIsoDate(entry.date, locale)}</time>
                          {days.ok ? ` · ${formatRelativeDays(days.value, locale, tPlural)}` : ''}
                          {names.length > 0 ? ` · ${names.join(', ')}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            <a className="sk-link" href={serializeHash({ screen: 'timeline' })}>
              {t('ui.dashboard.next.all')}
            </a>
          </section>

          <section aria-labelledby="sk-dash-warnings" className="sk-stack">
            <h2 id="sk-dash-warnings" className="sk-subheading">
              {t('ui.dashboard.warnings.heading')}
            </h2>
            {model.missingExpiryCount === 0 && model.missingFilesCount === 0 ? (
              <p className="sk-muted">{t('ui.dashboard.warnings.none')}</p>
            ) : (
              <ul className="sk-dash-warnings">
                {model.missingExpiryCount > 0 ? (
                  <li>
                    <a className="sk-dash-warning" href={serializeHash({ screen: 'library', filter: { missingExpiry: true } })}>
                      <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" />
                      {tPlural('ui.dashboard.warn.noExpiry', model.missingExpiryCount, {
                        n: model.missingExpiryCount,
                      })}
                    </a>
                  </li>
                ) : null}
                {model.missingFilesCount > 0 ? (
                  <li>
                    <a className="sk-dash-warning" href={serializeHash({ screen: 'library', filter: { missingFiles: true } })}>
                      <FileWarning size={16} strokeWidth={1.75} aria-hidden="true" />
                      {tPlural('ui.dashboard.warn.missingFiles', model.missingFilesCount, {
                        n: model.missingFilesCount,
                      })}
                    </a>
                  </li>
                ) : null}
              </ul>
            )}
          </section>

          {!noMembers ? (
            <section aria-labelledby="sk-dash-members" className="sk-stack">
              <h2 id="sk-dash-members" className="sk-subheading">
                {t('ui.dashboard.members.heading')}
              </h2>
              {config.memberTypes.map((type) => {
                const members = vault.members.filter((m) => m.type === type.id);
                if (members.length === 0) return null;
                const Icon = resolveIcon(type.icon);
                const headingId = `sk-dash-type-${type.id}`;
                return (
                  <div key={type.id} role="group" aria-labelledby={headingId} className="sk-dash-type">
                    <h3 id={headingId} className="sk-dash-type-heading">
                      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                      {t(type.plural as MessageKey)}
                    </h3>
                    <ul className="sk-dash-members">
                      {members.map((m) => {
                        const counts = model.perMember.find((p) => p.memberId === m.id)?.counts;
                        const shown = counts ? STATUS_ORDER.filter((s) => counts[s] > 0) : [];
                        return (
                          <li key={m.id} className="sk-dash-member">
                            <a
                              className="sk-link"
                              href={serializeHash({ screen: 'timeline', filter: { memberId: m.id } })}
                            >
                              {m.displayName}
                            </a>
                            <span className="sk-dash-member-chips">
                              {counts && shown.length > 0 ? (
                                shown.map((s) => <StatusChip key={s} status={s} count={counts[s]} />)
                              ) : (
                                <span className="sk-muted">{t('ui.dashboard.member.noDates')}</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </section>
          ) : null}
        </>
      ) : null}

      <NewsSlot config={config} maxItems={5} />
    </div>
  );
}

export function Dashboard({ config }: { config: AppConfig }): ReactNode {
  const { session, clock, revision } = useSession();
  const today = clock.today();
  const vault = session?.vault ?? null;
  const built = useMemo(() => {
    if (vault === null) return null;
    try {
      return buildDashboardModel(vault, config, today);
    } catch {
      return 'error' as const;
    }
    // `revision` changes whenever the mutable session's vault does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault, config, today, revision]);

  if (session === null || vault === null || built === null) return <DashboardLoading />;
  if (built === 'error') return <DashboardError />;
  return (
    <DashboardView
      vault={vault}
      config={config}
      today={today}
      addFiles={session.capabilities.addFiles}
      model={built}
    />
  );
}
