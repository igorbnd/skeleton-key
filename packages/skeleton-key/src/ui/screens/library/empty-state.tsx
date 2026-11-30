// Library empty state. Reusable: task 9 renders it when the filtered list has no documents.
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { useI18n } from '../../app/i18n-provider';
import { CreateFolders } from './create-folders';
export function LibraryEmptyState({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  return (
    <section className="sk-stack sk-empty" aria-labelledby="sk-library-empty">
      <h2 id="sk-library-empty" className="sk-subheading">
        {t('ui.library.empty.title')}
      </h2>
      <p>{t('ui.library.empty.body')}</p>
      <CreateFolders config={config} />
    </section>
  );
}
