// News screen (news-page): the full headline list, reached from `#/news`. The Shell supplies the h1.
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';
import type { Route } from '../../app/route';
import { NewsPanel } from './news-panel';

export interface NewsScreenProps {
  config: AppConfig;
  backTo: Route;
}

export function NewsScreen({ config, backTo }: NewsScreenProps): ReactNode {
  const { t } = useI18n();
  const backKey: MessageKey = backTo.screen === 'dashboard' ? 'ui.news.back.dashboard' : 'ui.news.back.welcome';
  return (
    <div className="sk-news-screen">
      <p className="sk-news-back">
        <a className="sk-link" href={serializeHash(backTo)}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> {t(backKey)}
        </a>
      </p>
      <NewsPanel config={config} hideHeading />
    </div>
  );
}
