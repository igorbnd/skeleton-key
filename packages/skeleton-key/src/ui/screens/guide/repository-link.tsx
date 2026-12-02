// A plain anchor to the app's source repository. Renders nothing when the config sets no URL.
import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { useI18n } from '../../app/i18n-provider';
import { repositoryLink } from './model';

export function RepositoryLink({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const link = repositoryLink(config);
  if (link === null) return null;
  return (
    <p className="sk-guide-repo">
      <a className="sk-link" href={link.href} rel="noopener noreferrer">
        <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" /> {t('ui.guide.source.repoLink')}
      </a>{' '}
      <span className="sk-muted">{t('ui.guide.source.external', { host: link.host })}</span>
    </p>
  );
}
