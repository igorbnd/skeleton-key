// News_Slot (Req 7.7, 12.1): rendered only when `AppConfig.news` is not null. With `maxItems` it hosts the
// News_Panel (Dashboard 5, Welcome 10); without it (Settings, filled by the news settings section) it stays empty.
// When `AppConfig.news` is null nothing renders and no request is made.
import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
import { NewsPanel } from '../screens/news/news-panel';

export function NewsSlot({
  config,
  maxItems,
  banner,
}: {
  config: AppConfig;
  maxItems?: number;
  /** Country_Banner (task 16.2). */
  banner?: ReactNode;
}): ReactNode {
  if (config.news === null) return null;
  if (maxItems === undefined) return <div className="sk-news-slot" data-slot="news" />;
  return (
    <div className="sk-news-slot" data-slot="news">
      <NewsPanel config={config} maxItems={maxItems} banner={banner} />
    </div>
  );
}
