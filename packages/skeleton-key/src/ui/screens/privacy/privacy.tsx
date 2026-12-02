// Privacy panel (Req 20.1, 20.2, 20.8 to 20.14). Counts come from the live observer only.
// Nothing here logs: URLs are reduced to origins by `groupByOrigin` and never leave this component.
import { CheckCircle2, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { groupByOrigin, observeNetwork } from '../../../platform/network-monitor';
import type { OriginGroup, ResourceEntryLike } from '../../../platform/network-monitor';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { serializeHash } from '../../app/route';
import { ForgetFolder } from '../settings/vault-data';
import { initiatorList, summarizeGroups } from './model';
import './privacy.css';
type Monitor = { state: 'starting' } | { state: 'unsupported' } | { state: 'live'; groups: OriginGroup[] };
export function Privacy({ config }: { config: AppConfig }): ReactNode {
  const { t, tPlural } = useI18n();
  const announce = useAnnounce();
  const [monitor, setMonitor] = useState<Monitor>({ state: 'starting' });
  const announceRef = useRef(announce);
  announceRef.current = announce;
  const labelRef = useRef<(n: number) => string>(() => '');
  labelRef.current = (n) => (n === 0 ? t('ui.privacy.thirdParty.none') : tPlural('ui.privacy.thirdParty', n, { n }));
  useEffect(() => {
    const entries: ResourceEntryLike[] = [];
    let frame = 0;
    let lastOther: number | null = null;
    const pageOrigin = window.location.origin;
    const flush = (): void => {
      frame = 0;
      const groups = groupByOrigin(entries, pageOrigin);
      const other = summarizeGroups(groups).otherCount;
      // Polite announcement only when the other-site count changes (Req 20.10).
      if (lastOther !== null && other !== lastOther) announceRef.current(labelRef.current(other), 'status');
      lastOther = other;
      setMonitor({ state: 'live', groups });
    };
    const handle = observeNetwork((batch) => {
      entries.push(...batch);
      if (frame === 0) frame = requestAnimationFrame(flush);
    });
    if (handle === null) {
      setMonitor({ state: 'unsupported' });
      return undefined;
    }
    // Show the live (possibly empty) result even if no entry arrives.
    if (frame === 0) frame = requestAnimationFrame(flush);
    return () => {
      handle.stop();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, []);
  const summary = monitor.state === 'live' ? summarizeGroups(monitor.groups) : null;
  return (
    <div className="sk-priv">
      <section className="sk-priv-section" aria-labelledby="sk-priv-where">
        <h2 id="sk-priv-where" className="sk-subheading">
          {t('ui.privacy.where.heading')}
        </h2>
        <p>{t('ui.privacy.files')}</p>
        <p>{t('ui.privacy.metadata', { dataDir: config.dataDir })}</p>
        <p>
          <a className="sk-link" href={serializeHash({ screen: 'guide' })}>
            {t('ui.privacy.guideLink')}
          </a>
        </p>
        <p>{t('ui.privacy.browser')}</p>
        <p>{t('ui.privacy.host')}</p>
      </section>
      <section className="sk-priv-section" aria-labelledby="sk-priv-monitor">
        <h2 id="sk-priv-monitor" className="sk-subheading">
          {t('ui.privacy.monitor.heading')}
        </h2>
        <p className="sk-muted">{t('ui.privacy.monitor.help')}</p>
        {monitor.state === 'unsupported' ? (
          <p role="status">{t('ui.error.NETWORK_MONITOR_UNSUPPORTED')}</p>
        ) : summary === null ? (
          <p className="sk-muted" aria-busy="true">
            {t('ui.privacy.monitor.loading')}
          </p>
        ) : (
          <>
            <p className="sk-priv-total" data-testid="other-sites">
              {summary.otherCount === 0 ? (
                <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Globe size={18} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {summary.otherCount === 0
                  ? t('ui.privacy.thirdParty.none')
                  : tPlural('ui.privacy.thirdParty', summary.otherCount, { n: summary.otherCount })}
              </span>
            </p>
            <ul className="sk-priv-groups">
              {[...(summary.same ? [summary.same] : []), ...summary.others].map((g) => (
                <li key={g.origin} className="sk-priv-group">
                  <strong>{g.origin}</strong>{' '}
                  <span className="sk-muted">
                    {g.sameOrigin ? t('ui.privacy.monitor.thisSite') : t('ui.privacy.monitor.otherSite')}
                    {' · '}
                    {tPlural('ui.privacy.monitor.requests', g.count, { n: g.count })}
                  </span>
                  <ul>
                    {initiatorList(g).map((i) => (
                      <li key={i.type}>
                        {i.type === '' ? t('ui.privacy.monitor.initiator.unknown') : i.type}: {i.count}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {config.news !== null ? (
        <section className="sk-priv-section" aria-labelledby="sk-priv-news" data-slot="privacy-news">
          <h2 id="sk-priv-news" className="sk-subheading">
            {t('ui.privacy.news.heading')}
          </h2>
          <p>{t('ui.privacy.news.text')}</p>
          <p>{t('ui.privacy.news.api')}</p>
          <p>{t('ui.privacy.news.where')}</p>
          <p>{t('ui.privacy.news.sources')}</p>
          <p>
            <a className="sk-link" href={serializeHash({ screen: 'news' })}>
              {t('ui.privacy.news.link')}
            </a>
          </p>
        </section>
      ) : null}
      <ForgetFolder />
    </div>
  );
}
