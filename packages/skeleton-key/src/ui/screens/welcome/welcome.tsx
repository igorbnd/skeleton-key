// Welcome screen (Req 7). Works without a vault. Makes no request of its own: the demo manifest
// is fetched only after the user clicks "Try the demo", and the News_Slot is empty here.
import { FolderOpen, PlayCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { NewsSlot } from '../../app/news-slot';
import { useSession } from '../../app/session-provider';
import './welcome.css';
const MODE_NAME: Record<string, MessageKey> = {
  'read-write': 'ui.welcome.mode.name.readWrite',
  'read-only': 'ui.welcome.mode.name.readOnly',
  'demo-only': 'ui.welcome.mode.name.demoOnly',
};
export function Welcome({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const { mode, capabilityReport, rememberedName, lastError, openDemo, openFolder, reconnect, session } = useSession();
  const [demo, setDemo] = useState<'idle' | 'loading' | 'failed'>('idle');
  const demoOnly = mode.mode === 'demo-only';
  const loading = demo === 'loading';
  const startDemo = async (): Promise<void> => {
    setDemo('loading');
    const opened = await openDemo();
    setDemo(opened ? 'idle' : 'failed');
  };
  return (
    <div className="sk-welcome">
      <section className="sk-stack sk-welcome-main" aria-labelledby="sk-welcome-privacy">
        <p className="sk-welcome-promise">{t('ui.welcome.promise')}</p>
        <p className="sk-welcome-details">
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
          <span id="sk-welcome-privacy">{t('ui.welcome.promise.details')}</span>
        </p>
        {rememberedName !== null && session === null ? (
          <div className="sk-welcome-remembered">
            <p>{t('ui.welcome.remembered', { name: rememberedName })}</p>
            {capabilityReport.fsAccess ? (
              <button type="button" className="sk-button" onClick={() => void reconnect(true)}>
                <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                {t('ui.session.action.reconnect')}
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="sk-actions">
          <button
            type="button"
            className="sk-button sk-button-primary"
            disabled={demoOnly || loading}
            {...(demoOnly ? { 'aria-describedby': 'sk-welcome-mode-note' } : {})}
            onClick={() => void openFolder(true)}
          >
            <FolderOpen size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.welcome.openFolder')}
          </button>
          <button type="button" className="sk-button" disabled={loading} onClick={() => void startDemo()}>
            <PlayCircle size={16} strokeWidth={1.75} aria-hidden="true" />
            {t('ui.welcome.tryDemo')}
          </button>
        </div>
        {loading ? (
          <p role="status" className="sk-welcome-loading">
            {t('ui.welcome.demoLoading')}
          </p>
        ) : null}
        {!loading && session === null && (demo === 'failed' || lastError !== null) ? (
          <div role="alert" className="sk-notice sk-notice-error">
            {demo === 'failed' ? <p>{t('ui.welcome.demoFailed')}</p> : null}
            {lastError !== null ? <p>{t(errorMessageKey(lastError))}</p> : null}
          </div>
        ) : null}
        <NewsSlot config={config} maxItems={10} />
      </section>
      <aside className="sk-welcome-mode" aria-labelledby="sk-welcome-mode-heading">
        <h2 id="sk-welcome-mode-heading" className="sk-subheading">
          {t('ui.welcome.mode.heading')}
        </h2>
        <p className="sk-welcome-mode-name">
          {t('ui.welcome.mode.label', { mode: t(MODE_NAME[mode.mode] ?? 'ui.welcome.mode.name.demoOnly') })}
        </p>
        <p>{t(mode.key as MessageKey)}</p>
        {mode.mode === 'read-only' ? (
          <p>{t('ui.welcome.readOnly.explain', { dataDir: config.dataDir })}</p>
        ) : null}
        {demoOnly ? <p id="sk-welcome-mode-note">{t('ui.welcome.demoOnly.explain')}</p> : null}
      </aside>
    </div>
  );
}
