// Public entry of the UI (Req 1.1, 5.1): <I18nProvider><SessionProvider><Shell/></SessionProvider></I18nProvider>.
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
import type { UiErrorCode } from '../errors';
import { FlagProvider } from '../primitives/flag-icon-view';
import { applyTheme } from '../theme';
import '../tokens.css';
import './shell.css';
import { I18nProvider } from './i18n-provider';
import { LiveRegionProvider } from './live-region';
import { SessionProvider } from './session-provider';
import type { SessionEnv } from './session-provider';
import { Shell } from './shell';

export interface SkeletonKeyAppProps {
  config: AppConfig;
  /** Reports codes such as `INVALID_THEME_TOKEN` and `I18N_MISSING_KEY`. Never receives vault data. */
  onUiError?: (code: UiErrorCode) => void;
  /** Test seam: replaces the browser environment. */
  env?: SessionEnv;
}

export function SkeletonKeyApp({ config, onUiError, env }: SkeletonKeyAppProps): ReactNode {
  useEffect(() => {
    applyTheme(document.documentElement, config.theme, onUiError);
  }, [config.theme, onUiError]);
  return (
    <I18nProvider config={config} {...(onUiError ? { onUiError } : {})}>
      <LiveRegionProvider>
        <SessionProvider config={config} {...(env ? { env } : {})}>
          <FlagProvider codes={config.news === null ? [] : [config.news.defaultCountry]}>
            <Shell config={config} />
          </FlagProvider>
        </SessionProvider>
      </LiveRegionProvider>
    </I18nProvider>
  );
}
