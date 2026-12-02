// Pure model of the Guide screen: sections as data, so tests can enumerate every key and slot.
import { inferCategory, toRelPath, validateAppConfig } from '../../../core';
import type { AppConfig } from '../../../core';
import type { MessageKey, PluralKey } from '../../../i18n';
import { DEFAULT_MAX_FILES, MAX_BACKUPS } from '../../../storage';
import type { Route } from '../../app/route';

export type GuideSectionId =
  | 'choose'
  | 'structure'
  | 'contents'
  | 'writes'
  | 'format'
  | 'moves'
  | 'cloud'
  | 'modes'
  | 'boundaries'
  | 'source';

export type Slot = 'dataDir' | 'maxFiles' | 'backupCount' | 'configId';
export type GuideParams = Readonly<Partial<Record<Slot, string | number>>>;

export interface GuideText {
  key: MessageKey;
  slots?: readonly Slot[];
}

export type GuideBlock =
  | { kind: 'text'; key: MessageKey; slots?: readonly Slot[] }
  | { kind: 'heading'; key: MessageKey }
  | { kind: 'plural'; key: PluralKey; n: 'maxFiles' | 'backupCount' }
  | { kind: 'list'; items: readonly GuideText[] }
  | { kind: 'note'; tone: 'info' | 'caution'; key: MessageKey; slots?: readonly Slot[] }
  | { kind: 'skipped-files' }
  | { kind: 'data-layout' }
  | { kind: 'category-folders' }
  | { kind: 'folder-templates' }
  | { kind: 'mode-table' }
  | { kind: 'example-vault' }
  | { kind: 'field-reference' }
  | { kind: 'privacy-link' }
  | { kind: 'repository-link' };

export interface GuideSection {
  id: GuideSectionId;
  title: MessageKey;
  summary: MessageKey;
  blocks: readonly GuideBlock[];
}

/** Names the scanner skips, each with an example name that `isJunkName` rejects. */
export interface SkippedPattern {
  pattern: string;
  example: string;
  kind: MessageKey;
}
export const SKIPPED_NAME_PATTERNS: readonly SkippedPattern[] = [
  { pattern: '.*', example: '.hidden', kind: 'ui.guide.skipped.kind.hidden' },
  { pattern: '*.crswap', example: 'notes.crswap', kind: 'ui.guide.skipped.kind.swap' },
  { pattern: 'Thumbs.db', example: 'Thumbs.db', kind: 'ui.guide.skipped.kind.system' },
  { pattern: 'desktop.ini', example: 'desktop.ini', kind: 'ui.guide.skipped.kind.system' },
  { pattern: '.DS_Store', example: '.DS_Store', kind: 'ui.guide.skipped.kind.system' },
  { pattern: '*.gdoc', example: 'notes.gdoc', kind: 'ui.guide.skipped.kind.placeholder' },
  { pattern: '*.gsheet', example: 'sheet.gsheet', kind: 'ui.guide.skipped.kind.placeholder' },
  { pattern: '~$*', example: '~$notes.tmp', kind: 'ui.guide.skipped.kind.temp' },
];

/** Shown backup file name pattern. A test matches it against `nextBackupName`. */
export const BACKUP_NAME_PATTERN = 'vault-YYYYMMDDTHHMMSSZ.json';
export const CONFLICT_NAME_PATTERN = 'vault-<timestamp>.json';

/** Keys used by blocks whose content is drawn by the component, not listed in `blocks`. */
export const DYNAMIC_BLOCK_KEYS: Readonly<Record<string, readonly MessageKey[]>> = {
  'skipped-files': [
    'ui.guide.skipped.intro',
    'ui.guide.skipped.dataDir',
    'ui.guide.skipped.unsafe',
    'ui.guide.skipped.kind.hidden',
    'ui.guide.skipped.kind.swap',
    'ui.guide.skipped.kind.system',
    'ui.guide.skipped.kind.placeholder',
    'ui.guide.skipped.kind.temp',
  ],
  'data-layout': [
    'ui.guide.writes.intro',
    'ui.guide.writes.layout.vault',
    'ui.guide.writes.layout.conflicts',
    'ui.guide.writes.layout.added',
    'ui.guide.writes.layout.folders',
  ],
  'category-folders': [
    'ui.guide.structure.caption',
    'ui.guide.structure.col.category',
    'ui.guide.structure.col.folders',
    'ui.guide.structure.col.upload',
    'ui.guide.structure.none',
    'ui.guide.structure.noCategories',
  ],
  'folder-templates': ['ui.guide.structure.templates', 'ui.guide.structure.noTemplate', 'ui.officialNote.check'],
  'mode-table': [
    'ui.guide.modes.col.mode',
    'ui.guide.modes.col.meaning',
    'ui.welcome.mode.name.readWrite',
    'ui.welcome.mode.name.readOnly',
    'ui.welcome.mode.name.demoOnly',
    'platform.mode.FS_ACCESS',
    'platform.mode.NO_FS_ACCESS',
    'platform.mode.NO_DIRECTORY_SUPPORT',
  ],
  'example-vault': [
    'ui.guide.example.heading',
    'ui.guide.example.intro',
    'ui.guide.example.unavailable',
    'ui.guide.example.aria',
    'ui.guide.example.annotations',
  ],
  'field-reference': [
    'ui.guide.fields.intro',
    'ui.guide.fields.col.key',
    'ui.guide.fields.col.meaning',
    'ui.guide.fields.heading.vault',
    'ui.guide.fields.heading.info',
    'ui.guide.fields.heading.member',
    'ui.guide.fields.heading.document',
    'ui.guide.fields.heading.file',
    'ui.guide.fields.heading.date',
    'ui.guide.fields.heading.settings',
  ],
  'privacy-link': ['ui.guide.privacyLink'],
  'repository-link': ['ui.guide.source.repoLink', 'ui.guide.source.external'],
};

/** Keys the page shell uses outside the sections. */
export const SHELL_KEYS: readonly MessageKey[] = [
  'ui.guide.title',
  'ui.guide.toc',
  'ui.guide.intro',
  'ui.guide.back.welcome',
  'ui.guide.back.dashboard',
  'ui.guide.note.info',
  'ui.guide.note.caution',
  'ui.nav.guide',
];

export const GUIDE_SECTIONS: readonly GuideSection[] = [
  {
    id: 'choose',
    title: 'ui.guide.choose.title',
    summary: 'ui.guide.choose.summary',
    blocks: [
      { kind: 'text', key: 'ui.guide.choose.p1' },
      { kind: 'plural', key: 'ui.guide.limit.files', n: 'maxFiles' },
      { kind: 'text', key: 'ui.guide.choose.p2' },
      { kind: 'skipped-files' },
    ],
  },
  {
    id: 'structure',
    title: 'ui.guide.structure.title',
    summary: 'ui.guide.structure.summary',
    blocks: [
      { kind: 'folder-templates' },
      { kind: 'text', key: 'ui.guide.structure.create' },
      { kind: 'text', key: 'ui.guide.structure.rule' },
      { kind: 'category-folders' },
      { kind: 'note', tone: 'info', key: 'ui.guide.structure.caveat' },
    ],
  },
  {
    id: 'contents',
    title: 'ui.guide.contents.title',
    summary: 'ui.guide.contents.summary',
    blocks: [
      { kind: 'text', key: 'ui.guide.contents.p1' },
      { kind: 'text', key: 'ui.guide.contents.p2' },
      { kind: 'text', key: 'ui.guide.contents.p3', slots: ['dataDir'] },
      { kind: 'text', key: 'ui.guide.contents.p4', slots: ['dataDir'] },
      { kind: 'text', key: 'ui.guide.contents.p5' },
    ],
  },
  {
    id: 'writes',
    title: 'ui.guide.writes.title',
    summary: 'ui.guide.writes.summary',
    blocks: [
      { kind: 'data-layout' },
      { kind: 'text', key: 'ui.guide.writes.backups' },
      { kind: 'text', key: 'ui.guide.writes.add' },
      { kind: 'text', key: 'ui.guide.writes.noDelete' },
    ],
  },
  {
    id: 'format',
    title: 'ui.guide.format.title',
    summary: 'ui.guide.format.summary',
    blocks: [
      { kind: 'text', key: 'ui.guide.format.p1' },
      { kind: 'text', key: 'ui.guide.format.p2' },
      { kind: 'text', key: 'ui.guide.format.p3' },
      { kind: 'example-vault' },
      { kind: 'field-reference' },
      { kind: 'text', key: 'ui.guide.format.dates' },
      { kind: 'note', tone: 'caution', key: 'ui.guide.format.numbers' },
      { kind: 'text', key: 'ui.guide.format.noContent', slots: ['configId'] },
      { kind: 'heading', key: 'ui.guide.format.edit.heading' },
      { kind: 'text', key: 'ui.guide.format.edit.intro' },
      { kind: 'list', items: [{ key: 'ui.guide.format.edit.safe' }, { key: 'ui.guide.format.edit.unsafe' }] },
    ],
  },
  {
    id: 'moves',
    title: 'ui.guide.moves.title',
    summary: 'ui.guide.moves.summary',
    blocks: [
      { kind: 'text', key: 'ui.guide.moves.p1' },
      { kind: 'text', key: 'ui.guide.moves.p2' },
      { kind: 'text', key: 'ui.guide.moves.p3' },
      { kind: 'text', key: 'ui.guide.moves.p4' },
      { kind: 'text', key: 'ui.guide.moves.p5' },
    ],
  },
  {
    id: 'cloud',
    title: 'ui.guide.cloud.title',
    summary: 'ui.guide.cloud.summary',
    blocks: [
      { kind: 'heading', key: 'ui.guide.cloud.works.heading' },
      { kind: 'text', key: 'ui.guide.cloud.works.p1' },
      { kind: 'text', key: 'ui.guide.cloud.works.p2' },
      { kind: 'text', key: 'ui.guide.cloud.works.p3' },
      { kind: 'heading', key: 'ui.guide.cloud.not.heading' },
      { kind: 'text', key: 'ui.guide.cloud.not.p1' },
    ],
  },
  {
    id: 'modes',
    title: 'ui.guide.modes.title',
    summary: 'ui.guide.modes.summary',
    blocks: [{ kind: 'text', key: 'ui.guide.modes.p1' }, { kind: 'mode-table' }],
  },
  {
    id: 'boundaries',
    title: 'ui.guide.boundaries.title',
    summary: 'ui.guide.boundaries.summary',
    blocks: [
      { kind: 'text', key: 'ui.guide.boundaries.p1' },
      { kind: 'text', key: 'ui.guide.boundaries.p2' },
      { kind: 'text', key: 'ui.guide.boundaries.p3' },
      { kind: 'privacy-link' },
    ],
  },
  {
    id: 'source',
    title: 'ui.guide.source.title',
    summary: 'ui.guide.source.summary',
    blocks: [{ kind: 'text', key: 'ui.guide.source.p1' }, { kind: 'repository-link' }],
  },
];

export const guideAnchorId = (id: GuideSectionId): string => `sk-guide-${id}`;

export function guideParams(config: AppConfig): GuideParams {
  return { dataDir: config.dataDir, configId: config.id, maxFiles: DEFAULT_MAX_FILES, backupCount: MAX_BACKUPS };
}

/** Welcome when no session is open, the dashboard when one is. */
export function guideBackTarget(isOpen: boolean): Route {
  return isOpen ? { screen: 'dashboard' } : { screen: 'welcome' };
}

/** The repository link, or null when unset or when `validateAppConfig` would reject it. */
export function repositoryLink(config: AppConfig): { href: string; host: string } | null {
  const value = config.repositoryUrl;
  if (value === undefined) return null;
  const result = validateAppConfig(config);
  if (!result.ok && result.error.some((e) => e.pointer === '/repositoryUrl')) return null;
  try {
    return { href: value, host: new URL(value).host };
  } catch {
    return null;
  }
}

export interface CategoryRow {
  categoryId: string;
  /** App message key (from config), not a kit key. */
  label: string;
  folders: readonly string[];
  uploadFolder: string | null;
}

/** Rows come from `inferCategory`, so an alias shadowed by an earlier category is never advertised later. */
export function categoryRows(config: AppConfig): CategoryRow[] {
  return config.categories.map((category) => {
    const folders: string[] = [];
    for (const alias of category.folderAliases) {
      const rel = toRelPath(`${alias}/x`);
      if (!rel.ok || inferCategory(config.categories, rel.value) !== category.id) continue;
      if (!folders.includes(alias)) folders.push(alias);
    }
    return {
      categoryId: category.id,
      label: category.label,
      folders,
      uploadFolder: category.uploadFolder ?? category.folderAliases[0] ?? null,
    };
  });
}

export interface TemplateRow {
  id: string;
  /** App message keys (from config), not kit keys. */
  label: string;
  folders: readonly string[];
  disclaimer?: string;
  officialLink?: string;
}

export function templateRows(config: AppConfig): TemplateRow[] {
  return config.folderTemplates.map((template) => {
    const row: TemplateRow = { id: template.id, label: template.label, folders: template.folders };
    if (template.disclaimer !== undefined) row.disclaimer = template.disclaimer;
    if (template.officialLink !== undefined) row.officialLink = template.officialLink;
    return row;
  });
}

/** Every plain message key the page references (plural bases are in `referencedPluralKeys`). */
export function referencedKeys(): readonly MessageKey[] {
  const keys = new Set<MessageKey>(SHELL_KEYS);
  for (const section of GUIDE_SECTIONS) {
    keys.add(section.title);
    keys.add(section.summary);
    for (const block of section.blocks) {
      if ('key' in block && block.kind !== 'plural') keys.add(block.key);
      if (block.kind === 'list') for (const item of block.items) keys.add(item.key);
      for (const dynamic of DYNAMIC_BLOCK_KEYS[block.kind] ?? []) keys.add(dynamic);
    }
  }
  return [...keys];
}

export function referencedPluralKeys(): readonly PluralKey[] {
  const keys = new Set<PluralKey>(['ui.guide.backups.count']);
  for (const section of GUIDE_SECTIONS) {
    for (const block of section.blocks) if (block.kind === 'plural') keys.add(block.key);
  }
  return [...keys];
}
