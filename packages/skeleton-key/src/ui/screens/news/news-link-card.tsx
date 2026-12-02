// News_Link_Card (news-page Req 6, 7): one compact link to `#/news` on Welcome and the Dashboard.
// Reads the stored country choice only. It requests nothing and writes nothing.
import { ArrowRight, Newspaper } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { useI18n } from '../../app/i18n-provider';
import { FlagIcon, FlagProvider } from '../../primitives/flag-icon-view';
import { newsLinkModel } from './news-link-model';
import { useNewsCountry } from './use-news-country';
import './news-link.css';

export function NewsLinkCard({ config }: { config: AppConfig }): ReactNode {
  if (config.news === null) return null;
  return <NewsLinkCardInner config={config} />;
}

function NewsLinkCardInner({ config }: { config: AppConfig }): ReactNode {
  const { t, locale } = useI18n();
  const { country, source, ready } = useNewsCountry(config, { suggest: false });
  const headingId = useId();
  const model = newsLinkModel({ explicitCountry: ready && source === 'explicit' ? country : null, locale });
  return (
    <FlagProvider codes={model.countryCode === null ? [] : [model.countryCode]}>
      <section className="sk-card sk-news-link" aria-labelledby={headingId} data-slot="news-link">
        <span className="sk-news-link-icon" aria-hidden="true">
          <Newspaper size={20} strokeWidth={1.75} />
        </span>
        <h2 id={headingId} className="sk-subheading sk-wrap">
          {t('ui.news.card.title')}
        </h2>
        <p className="sk-wrap">{t('ui.news.card.body')}</p>
        {model.countryCode !== null ? (
          <p className="sk-news-link-country">
            <FlagIcon code={model.countryCode} />
            <span className="sk-wrap">{t('ui.news.card.country', { country: model.countryName ?? model.countryCode })}</span>
          </p>
        ) : null}
        <a className="sk-link sk-news-link-action" href={model.href}>
          {t('ui.news.card.link')} <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </section>
    </FlagProvider>
  );
}
