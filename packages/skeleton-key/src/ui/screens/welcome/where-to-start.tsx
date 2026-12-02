// "Where do I start?" block on the welcome page. It answers the question before the user chooses a folder.
// A plain list (the page already has a numbered steps row) and a link to the Guide. No request, no session.
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';

export function WhereToStart({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  return (
    <section className="sk-card sk-welcome-start" aria-labelledby="sk-welcome-start-title">
      <p className="sk-eyebrow sk-welcome-start-eyebrow">{t('ui.welcome.start.eyebrow')}</p>
      <h2 id="sk-welcome-start-title" className="sk-subheading sk-welcome-start-title">
        {t('ui.welcome.start.title')}
      </h2>
      <ul className="sk-welcome-start-list">
        <li>{t('ui.welcome.start.line1')}</li>
        <li>{t('ui.welcome.start.line2', { dataDir: config.dataDir })}</li>
        <li>{t('ui.welcome.start.line3')}</li>
      </ul>
      <a className="sk-link sk-welcome-start-link" href={serializeHash({ screen: 'guide' })}>
        {t('ui.welcome.start.link')} <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
      </a>
    </section>
  );
}
