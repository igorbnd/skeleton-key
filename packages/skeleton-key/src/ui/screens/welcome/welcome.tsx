// Welcome screen (Req 7). Works without a vault. Makes no request of its own: the demo manifest
// is fetched only after the user clicks "Try the demo", and the News_Link_Card only links to the News screen.
import { FileText, FolderOpen, Laptop, Lock, PlayCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { NewsLinkCard } from '../news/news-link-card';
import { useSession } from '../../app/session-provider';
import { WhereToStart } from './where-to-start';
import './welcome.css';
const MODE_NAME: Record<string, MessageKey> = {
  'read-write': 'ui.welcome.mode.name.readWrite',
  'read-only': 'ui.welcome.mode.name.readOnly',
  'demo-only': 'ui.welcome.mode.name.demoOnly',
};
const CARDS: readonly { id: string; Icon: LucideIcon; title: MessageKey; description: MessageKey; chip: MessageKey }[] = [
  {
    id: 'mode',
    Icon: Laptop,
    title: 'ui.welcome.card.mode.title',
    description: 'ui.welcome.card.mode.description',
    chip: 'ui.welcome.card.mode.chip',
  },
  {
    id: 'privacy',
    Icon: Lock,
    title: 'ui.welcome.card.privacy.title',
    description: 'ui.welcome.card.privacy.description',
    chip: 'ui.welcome.card.privacy.chip',
  },
  {
    id: 'files',
    Icon: FileText,
    title: 'ui.welcome.card.files.title',
    description: 'ui.welcome.card.files.description',
    chip: 'ui.welcome.card.files.chip',
  },
];
const STEPS: readonly { title: MessageKey; description: MessageKey }[] = [
  { title: 'ui.welcome.steps.one.title', description: 'ui.welcome.steps.one.description' },
  { title: 'ui.welcome.steps.two.title', description: 'ui.welcome.steps.two.description' },
  { title: 'ui.welcome.steps.three.title', description: 'ui.welcome.steps.three.description' },
];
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
      <section className="sk-welcome-hero" aria-labelledby="sk-welcome-privacy">
        <div className="sk-stack sk-welcome-intro">
          <p className="sk-eyebrow sk-welcome-eyebrow">{t('ui.welcome.eyebrow')}</p>
          <p className="sk-welcome-lead sk-wrap">{t('ui.welcome.lead')}</p>
        </div>
        <div className="sk-card sk-callout-card sk-stack">
          <p className="sk-welcome-promise sk-wrap">{t('ui.welcome.promise')}</p>
          <p className="sk-welcome-details">
            <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
            <span id="sk-welcome-privacy" className="sk-wrap">
              {t('ui.welcome.promise.details')}
            </span>
          </p>
          {rememberedName !== null && session === null ? (
            <div className="sk-welcome-remembered">
              <p className="sk-wrap">{t('ui.welcome.remembered', { name: rememberedName })}</p>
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
        </div>
      </section>
      <WhereToStart config={config} />
      <ul className="sk-welcome-cards">
        {CARDS.map(({ id, Icon, title, description, chip }) => (
          <li key={id} className="sk-card sk-welcome-card" data-card={id}>
            <span className="sk-welcome-card-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={1.75} />
            </span>
            <h2 className="sk-subheading sk-wrap">{t(title)}</h2>
            <p className="sk-wrap">{t(description)}</p>
            <span className="sk-chip" data-status="upcoming">
              <span>{t(chip)}</span>
            </span>
            {id === 'mode' ? (
              <div className="sk-welcome-mode" aria-labelledby="sk-welcome-mode-heading" role="group">
                <h3 id="sk-welcome-mode-heading" className="sk-welcome-mode-heading">
                  {t('ui.welcome.mode.heading')}
                </h3>
                <p className="sk-welcome-mode-name">
                  {t('ui.welcome.mode.label', { mode: t(MODE_NAME[mode.mode] ?? 'ui.welcome.mode.name.demoOnly') })}
                </p>
                <p className="sk-wrap">{t(mode.key as MessageKey)}</p>
                {mode.mode === 'read-only' ? (
                  <p className="sk-wrap">{t('ui.welcome.readOnly.explain', { dataDir: config.dataDir })}</p>
                ) : null}
                {demoOnly ? (
                  <p id="sk-welcome-mode-note" className="sk-wrap">
                    {t('ui.welcome.demoOnly.explain')}
                  </p>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <NewsLinkCard config={config} />
      <ol className="sk-welcome-steps">
        {STEPS.map(({ title, description }, index) => (
          <li key={title} className="sk-welcome-step">
            <span className="sk-welcome-step-number" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <h2 className="sk-welcome-step-title sk-wrap">{t(title)}</h2>
              <p className="sk-wrap">{t(description)}</p>
            </div>
          </li>
        ))}
      </ol>
      <footer className="sk-welcome-footer">
        <p className="sk-wrap">{t('ui.welcome.footer.privacy')}</p>
      </footer>
    </div>
  );
}
