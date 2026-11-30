import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
import { useI18n } from './i18n-provider';

/** Present on every route (Req 5.11). The name comes from config, the sentence from `ui.disclaimer`. */
export function DisclaimerFooter({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  return (
    <footer className="sk-footer">
      <p>{t('ui.disclaimer', { appName: config.name })}</p>
    </footer>
  );
}
