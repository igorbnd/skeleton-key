// News_Panel (Req 12). Fetches only `/api/news?country=<code>` (same origin, a country code and nothing else).
// Text children only: nothing from the response is ever parsed as markup. Links open the original in a new tab.
import { AlertTriangle, ExternalLink, Loader, Newspaper } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { useI18n } from '../../app/i18n-provider';
import { CountryBanner } from './country-banner';
import { capItems, formatNewsDate, parseNewsResponse, sourceLabelKey } from './news-model';
import type { NewsView } from './news-model';
import { useNewsCountry } from './use-news-country';
import './news-panel.css';

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; view: NewsView };

export interface NewsPanelProps {
  config: AppConfig;
  /** Absent: every item is shown. A number caps the list through `capItems`. */
  maxItems?: number;
  /** Overrides the built-in Country_Banner. Rendered above the list in every state. */
  banner?: ReactNode;
  /** The page already has an h1 with the same text: hide the panel's own h2 and label the section instead. */
  hideHeading?: boolean;
}

/** Looks a key up in the app's own messages only, so an absent optional key is never reported as missing. */
function appMessage(config: AppConfig, locale: string, key: string): string | undefined {
  return config.locales[locale]?.[key] ?? config.locales.en?.[key];
}

export function NewsPanel(props: NewsPanelProps): ReactNode {
  if (props.config.news === null) return null;
  return <NewsPanelInner {...props} />;
}

function NewsPanelInner({ config, maxItems, banner, hideHeading }: NewsPanelProps): ReactNode {
  const { t, tPlural, locale } = useI18n();
  const { country, source, ready, choose } = useNewsCountry(config, { suggest: true });
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const headingId = useId();

  useEffect(() => {
    if (!ready || country === null) return;
    const ctl = new AbortController();
    setLoad({ state: 'loading' });
    void (async () => {
      try {
        const res = await globalThis.fetch(`/api/news?country=${encodeURIComponent(country)}`, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: ctl.signal,
        });
        if (!res.ok) throw new Error('NEWS_UNAVAILABLE');
        const view = parseNewsResponse(await res.json());
        if (view === null) throw new Error('NEWS_UNAVAILABLE');
        if (!ctl.signal.aborted) setLoad({ state: 'ready', view });
      } catch {
        if (!ctl.signal.aborted) setLoad({ state: 'error' });
      }
    })();
    return () => ctl.abort();
  }, [country, ready, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const externalCue = appMessage(config, locale, 'c.news.external') ?? t('ui.news.external');
  const attributionLabel = appMessage(config, locale, 'c.news.attribution.label');
  const sourceLabel = (source: string): string =>
    appMessage(config, locale, sourceLabelKey(source)) ?? source;

  let body: ReactNode;
  if (load.state === 'loading') {
    body = (
      <p className="sk-news-state">
        <Loader size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>{t('ui.news.loading')}</span>
      </p>
    );
  } else if (load.state === 'error') {
    body = (
      <div role="alert" className="sk-notice sk-notice-error sk-news-state">
        <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
        <div>
          <p>{t('ui.news.error')}</p>
          <button type="button" className="sk-button" onClick={retry}>
            {t('ui.news.retry')}
          </button>
        </div>
      </div>
    );
  } else if (load.view.kind === 'unconfigured') {
    body = (
      <div className="sk-news-state">
        <Newspaper size={18} strokeWidth={1.75} aria-hidden="true" />
        <div>
          <p className="sk-news-state-title">{t('ui.news.unconfigured.title')}</p>
          <p className="sk-muted">{t('ui.news.unconfigured.body')}</p>
        </div>
      </div>
    );
  } else if (load.view.kind === 'empty') {
    body = (
      <div className="sk-news-state">
        <Newspaper size={18} strokeWidth={1.75} aria-hidden="true" />
        <div>
          <p className="sk-news-state-title">{t('ui.news.empty.title')}</p>
          <p className="sk-muted">{t('ui.news.empty.body')}</p>
        </div>
      </div>
    );
  } else {
    const { items, updatedAt, attribution } = load.view;
    const shown = maxItems === undefined ? items : capItems(items, maxItems);
    body = (
      <>
        <p className="sk-muted sk-news-count">{tPlural('ui.news.count', shown.length, { n: shown.length })}</p>
        <ul className="sk-news-list" aria-label={t('ui.news.list.label')}>
          {shown.map((item) => (
            <li key={item.id} className="sk-news-item sk-wrap">
              <a href={item.url} rel="noopener noreferrer" target="_blank" className="sk-news-link">
                <span className="sk-news-title sk-wrap">{item.title}</span>
                <span className="sk-news-external">
                  <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
                  {externalCue}
                </span>
              </a>
              <p className="sk-news-meta">
                {item.kind === 'page-updated' ? (
                  <span className="sk-news-badge">{t('ui.news.pageUpdated')}</span>
                ) : null}
                <span>{t('ui.news.published', { date: formatNewsDate(item.publishedAt, locale) })}</span>
                <span>{t('ui.news.source', { source: sourceLabel(item.source) })}</span>
              </p>
              {item.summary !== '' ? <p className="sk-news-summary">{item.summary}</p> : null}
            </li>
          ))}
        </ul>
        <p className="sk-muted sk-news-foot">
          {attribution !== null ? (
            <span>
              {attributionLabel !== undefined ? `${attributionLabel} ` : ''}
              {attribution}
            </span>
          ) : null}
          {updatedAt !== null ? (
            <span>{t('ui.news.updatedAt', { when: formatNewsDate(updatedAt, locale, true) })}</span>
          ) : null}
        </p>
        <p className="sk-muted sk-news-foot">{t('ui.news.notAdvice')}</p>
      </>
    );
  }

  return (
    <section
      className="sk-news-panel"
      aria-labelledby={hideHeading === true ? undefined : headingId}
      aria-label={hideHeading === true ? t('ui.news.title') : undefined}
      aria-busy={load.state === 'loading' ? 'true' : 'false'}
      data-slot="news"
    >
      {hideHeading === true ? null : (
        <h2 id={headingId} className="sk-news-heading">
          {t('ui.news.title' satisfies MessageKey)}
        </h2>
      )}
      {banner ??
        (country !== null && source !== null ? (
          <CountryBanner
            country={country}
            source={source}
            countries={[config.news?.defaultCountry ?? country, country]}
            onChoose={choose}
          />
        ) : null)}
      {body}
    </section>
  );
}
