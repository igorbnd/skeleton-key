// News_Slot (Req 7.7): an empty container, rendered only when `AppConfig.news` is not null.
// Spec 4 fills it. This component makes no request.
import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
export function NewsSlot({ config }: { config: AppConfig }): ReactNode {
  if (config.news === null) return null;
  return <div className="sk-news-slot" data-slot="news" />;
}
