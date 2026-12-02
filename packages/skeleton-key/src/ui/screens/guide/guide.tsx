// The Guide screen ("How your folder works"). Static and synchronous: it reads only the AppConfig and
// named constants, makes no request and holds no session state. Wording lives in the i18n catalogue.
import { AlertTriangle, ArrowLeft, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';
import type { Route } from '../../app/route';
import { EXAMPLE_ANNOTATIONS, exampleVaultText } from './example-vault';
import { FIELD_TABLES } from './field-tables';
import {
  BACKUP_NAME_PATTERN,
  CONFLICT_NAME_PATTERN,
  GUIDE_SECTIONS,
  SKIPPED_NAME_PATTERNS,
  categoryRows,
  guideAnchorId,
  guideParams,
  templateRows,
} from './model';
import type { GuideBlock, GuideSection, Slot } from './model';
import { RepositoryLink } from './repository-link';
import { Toc } from './toc';
import './guide.css';

const MODE_ROWS: readonly { name: MessageKey; meaning: MessageKey }[] = [
  { name: 'ui.welcome.mode.name.readWrite', meaning: 'platform.mode.FS_ACCESS' },
  { name: 'ui.welcome.mode.name.readOnly', meaning: 'platform.mode.NO_FS_ACCESS' },
  { name: 'ui.welcome.mode.name.demoOnly', meaning: 'platform.mode.NO_DIRECTORY_SUPPORT' },
];

export interface GuideProps {
  config: AppConfig;
  /** Where the back link points. The Shell chooses it from the session state. */
  backTo: Route;
}

export function Guide({ config, backTo }: GuideProps): ReactNode {
  const { t } = useI18n();
  const backKey: MessageKey = backTo.screen === 'dashboard' ? 'ui.guide.back.dashboard' : 'ui.guide.back.welcome';
  return (
    <div className="sk-guide">
      <p className="sk-guide-back">
        <a className="sk-link" href={serializeHash(backTo)}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> {t(backKey)}
        </a>
      </p>
      <p className="sk-guide-intro">{t('ui.guide.intro')}</p>
      <div className="sk-guide-layout">
        <Toc />
        <div className="sk-guide-sections">
          {GUIDE_SECTIONS.map((section) => (
            <Section key={section.id} section={section} config={config} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Section({ section, config }: { section: GuideSection; config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const anchor = guideAnchorId(section.id);
  const headingId = `${anchor}-title`;
  return (
    <section className="sk-guide-section" aria-labelledby={headingId}>
      <h2 id={anchor} className="sk-subheading sk-guide-heading" tabIndex={-1}>
        <span id={headingId}>{t(section.title)}</span>
      </h2>
      {section.blocks.map((block, i) => (
        <Block key={i} block={block} config={config} />
      ))}
    </section>
  );
}

function pickParams(config: AppConfig, slots: readonly Slot[] | undefined): Record<string, string | number> {
  const all = guideParams(config);
  const out: Record<string, string | number> = {};
  for (const slot of slots ?? []) {
    const v = all[slot];
    if (v !== undefined) out[slot] = v;
  }
  return out;
}

function Block({ block, config }: { block: GuideBlock; config: AppConfig }): ReactNode {
  const { t, tPlural } = useI18n();
  const params = guideParams(config);
  switch (block.kind) {
    case 'text':
      return <p>{t(block.key, pickParams(config, block.slots))}</p>;
    case 'heading':
      return <h3 className="sk-guide-subheading">{t(block.key)}</h3>;
    case 'plural': {
      const n = Number(params[block.n]);
      return <p>{tPlural(block.key, n, { n })}</p>;
    }
    case 'list':
      return (
        <ul className="sk-guide-list">
          {block.items.map((item) => (
            <li key={item.key}>{t(item.key, pickParams(config, item.slots))}</li>
          ))}
        </ul>
      );
    case 'note':
      return <Note tone={block.tone}>{t(block.key, pickParams(config, block.slots))}</Note>;
    case 'skipped-files':
      return (
        <>
          <p>{t('ui.guide.skipped.intro')}</p>
          <ul className="sk-guide-list">
            <li>{t('ui.guide.skipped.dataDir', { dataDir: config.dataDir })}</li>
            {SKIPPED_NAME_PATTERNS.map((p) => (
              <li key={p.pattern}>
                <code>{p.pattern}</code> <span className="sk-muted">{t(p.kind)}</span>
              </li>
            ))}
            <li>{t('ui.guide.skipped.unsafe')}</li>
          </ul>
        </>
      );
    case 'data-layout': {
      const n = Number(params.backupCount);
      return (
        <>
          <p>{t('ui.guide.writes.intro')}</p>
          <ul className="sk-guide-list">
            <li>
              <code>{`${config.dataDir}/vault.json`}</code> <span className="sk-muted">{t('ui.guide.writes.layout.vault')}</span>
            </li>
            <li>
              <code>{`${config.dataDir}/backups/${BACKUP_NAME_PATTERN}`}</code>{' '}
              <span className="sk-muted">{tPlural('ui.guide.backups.count', n, { n })}</span>
            </li>
            <li>
              <code>{`${config.dataDir}/conflicts/${CONFLICT_NAME_PATTERN}`}</code>{' '}
              <span className="sk-muted">{t('ui.guide.writes.layout.conflicts')}</span>
            </li>
            <li>{t('ui.guide.writes.layout.added')}</li>
            <li>{t('ui.guide.writes.layout.folders')}</li>
          </ul>
        </>
      );
    }
    case 'folder-templates': {
      const rows = templateRows(config);
      if (rows.length === 0) return <p>{t('ui.guide.structure.noTemplate')}</p>;
      return (
        <>
          <p>{t('ui.guide.structure.templates')}</p>
          {rows.map((row) => (
            <div key={row.id} className="sk-guide-template">
              <p className="sk-guide-template-title">{t(row.label as MessageKey)}</p>
              <ul className="sk-guide-list">
                {row.folders.map((f) => (
                  <li key={f}>
                    <code>{f}</code>
                  </li>
                ))}
              </ul>
              {row.disclaimer !== undefined ? <p className="sk-muted">{t(row.disclaimer as MessageKey)}</p> : null}
              {row.officialLink !== undefined ? (
                <p>
                  <a className="sk-link" href={row.officialLink} target="_blank" rel="noopener noreferrer">
                    {t('ui.officialNote.check')}
                  </a>
                </p>
              ) : null}
            </div>
          ))}
        </>
      );
    }
    case 'category-folders': {
      const rows = categoryRows(config);
      if (rows.length === 0) return <p>{t('ui.guide.structure.noCategories')}</p>;
      return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users scroll the table
        <div className="sk-guide-table-wrap" role="region" aria-label={t('ui.guide.structure.caption')} tabIndex={0}>
          <table className="sk-guide-table">
            <caption>{t('ui.guide.structure.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('ui.guide.structure.col.category')}</th>
                <th scope="col">{t('ui.guide.structure.col.folders')}</th>
                <th scope="col">{t('ui.guide.structure.col.upload')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.categoryId}>
                  <th scope="row">{t(row.label as MessageKey)}</th>
                  <td>
                    {row.folders.length === 0
                      ? t('ui.guide.structure.none')
                      : row.folders.map((f, i) => (
                          <span key={f}>
                            {i > 0 ? ', ' : ''}
                            <code>{f}</code>
                          </span>
                        ))}
                  </td>
                  <td>{row.uploadFolder === null ? t('ui.guide.structure.none') : <code>{row.uploadFolder}</code>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'mode-table':
      return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users scroll the table
        <div className="sk-guide-table-wrap" role="region" aria-label={t('ui.guide.modes.title')} tabIndex={0}>
          <table className="sk-guide-table">
            <thead>
              <tr>
                <th scope="col">{t('ui.guide.modes.col.mode')}</th>
                <th scope="col">{t('ui.guide.modes.col.meaning')}</th>
              </tr>
            </thead>
            <tbody>
              {MODE_ROWS.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{t(row.name)}</th>
                  <td>{t(row.meaning)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'example-vault':
      return <ExampleVault config={config} />;
    case 'field-reference':
      return (
        <>
          <p>{t('ui.guide.fields.intro')}</p>
          {FIELD_TABLES.map(({ heading, docs }) => (
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users scroll the table
            <div key={heading} className="sk-guide-table-wrap" role="region" aria-label={t(heading)} tabIndex={0}>
              <table className="sk-guide-table">
                <caption>
                  <code>{t(heading)}</code>
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t('ui.guide.fields.col.key')}</th>
                    <th scope="col">{t('ui.guide.fields.col.meaning')}</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(docs).map(([name, key]) => (
                    <tr key={name}>
                      <th scope="row">
                        <code>{name}</code>
                      </th>
                      <td>{t(key)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      );
    case 'privacy-link':
      return (
        <p>
          <a className="sk-link" href={serializeHash({ screen: 'privacy' })}>
            {t('ui.guide.privacyLink')}
          </a>
        </p>
      );
    case 'repository-link':
      return <RepositoryLink config={config} />;
  }
}

function Note({ tone, children }: { tone: 'info' | 'caution'; children: ReactNode }): ReactNode {
  const { t } = useI18n();
  const Icon = tone === 'caution' ? AlertTriangle : Info;
  return (
    <aside className={`sk-guide-note sk-guide-note-${tone}`}>
      <p className="sk-guide-note-label">
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> {t(tone === 'caution' ? 'ui.guide.note.caution' : 'ui.guide.note.info')}
      </p>
      <p>{children}</p>
    </aside>
  );
}

function ExampleVault({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const result = exampleVaultText(config, {
    vaultName: t('ui.guide.example.vaultName'),
    member: t('ui.guide.example.member'),
    documentTitle: t('ui.guide.example.documentTitle'),
    fileLabel: t('ui.guide.example.fileLabel'),
    dateTitle: t('ui.guide.example.dateTitle'),
    note: t('ui.guide.example.note'),
  });
  if (!result.ok) return <p className="sk-muted">{t('ui.guide.example.unavailable')}</p>;
  return (
    <>
      <h3 className="sk-guide-subheading">{t('ui.guide.example.heading')}</h3>
      <p>{t('ui.guide.example.intro')}</p>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users scroll the example */}
      <pre className="sk-guide-code" role="region" tabIndex={0} dir="ltr" translate="no" aria-label={t('ui.guide.example.aria')}>
        {result.value}
      </pre>
      <p className="sk-guide-subheading">{t('ui.guide.example.annotations')}</p>
      <ul className="sk-guide-list">
        {EXAMPLE_ANNOTATIONS.map((a) => (
          <li key={a.pointer}>
            <code>{a.pointer}</code> {t(a.key)}
          </li>
        ))}
      </ul>
    </>
  );
}
