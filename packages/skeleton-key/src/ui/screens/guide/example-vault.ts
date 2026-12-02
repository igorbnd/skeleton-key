// Annotated example vault.json for the Guide, built only from the app config and message labels.
import { LATEST_SCHEMA_VERSION, err, ok, parseVault, serializeVault, toRelPath } from '../../../core';
import type { AppConfig, DateEntry, DocFile, Document, IsoDate, Member, RelPath, Result, Vault, VaultSettings } from '../../../core';
import type { MessageKey } from '../../../i18n';

export interface ExampleLabels {
  vaultName: string;
  member: string;
  documentTitle: string;
  fileLabel: string;
  dateTitle: string;
  note: string;
}

const SAMPLE_FOLDER_FALLBACK = 'folder';
const SAMPLE_FILES = ['page-1.pdf', 'page-2.pdf'] as const;

function samplePath(folder: string | undefined, file: string): RelPath {
  const nested = folder === undefined ? null : toRelPath(`${folder}/${file}`);
  if (nested?.ok) return nested.value;
  const fallback = toRelPath(`${SAMPLE_FOLDER_FALLBACK}/${file}`);
  // The fallback is a fixed, valid path.
  return (fallback.ok ? fallback.value : file) as RelPath;
}

/** Total. Built only from `config` plus labels. No literal app name, category or folder. */
export function buildExampleVault(config: AppConfig, labels: ExampleLabels): Vault {
  const category = config.categories[0];
  const folder = category?.folderAliases[0];
  const kind = config.dateKinds[0]?.id ?? 'custom';
  const files: DocFile[] = SAMPLE_FILES.map((name, i) => ({
    path: samplePath(folder, name),
    ...(i === 0 ? { label: labels.fileLabel } : {}),
    fingerprint: { name, size: 120000 + i, lastModified: 1893456000000 + i },
    status: 'linked' as const,
  }));
  // Two files in one folder must not share a path even when both fall back to the same name.
  const member: Member = {
    id: 'm1',
    type: config.memberTypes[0]?.id ?? 'member',
    displayName: labels.member,
    color: 'slate',
    fields: {},
  };
  const document: Document = {
    id: 'd1',
    files,
    reviewed: true,
    title: labels.documentTitle,
    category: category?.id ?? 'uncategorised',
    memberIds: [member.id],
    number: 'AB123456',
    issuedOn: '2025-01-15' as IsoDate,
    expiresOn: '2035-01-15' as IsoDate,
    tags: ['sample'],
    notes: labels.note,
    fields: {},
  };
  const date: DateEntry = {
    id: 'e1',
    kind,
    date: '2030-01-15' as IsoDate,
    title: labels.dateTitle,
    memberIds: [member.id],
    documentIds: [document.id],
    leadDays: 30,
    recurrence: { every: 12, unit: 'month' },
    done: false,
  };
  const settings: VaultSettings = {
    discreetCalendarTitles: true,
    locale: 'en',
    leadDaysByKind: { [kind]: 30 },
    newsCountry: 'ZZ',
    newsSuggestionDisabled: true,
  };
  return {
    schemaVersion: LATEST_SCHEMA_VERSION,
    app: config.id,
    vault: {
      id: 'example',
      name: labels.vaultName,
      createdAt: '2030-01-01T00:00:00Z',
      template: config.folderTemplates[0]?.id ?? 'template',
    },
    members: [member],
    documents: [document],
    dates: [date],
    settings,
  };
}

export function exampleVaultText(config: AppConfig, labels: ExampleLabels): Result<string, 'EXAMPLE_INVALID'> {
  const vault = buildExampleVault(config, labels);
  const text = serializeVault(vault);
  const parsed = parseVault(text);
  if (!parsed.ok || serializeVault(parsed.value) !== text) return err('EXAMPLE_INVALID');
  return ok(text);
}

export interface Annotation {
  pointer: string;
  key: MessageKey;
}
export const EXAMPLE_ANNOTATIONS: readonly Annotation[] = [
  { pointer: '/app', key: 'ui.guide.example.a.app' },
  { pointer: '/vault/template', key: 'ui.guide.example.a.template' },
  { pointer: '/members/0/type', key: 'ui.guide.example.a.memberType' },
  { pointer: '/documents/0/files', key: 'ui.guide.example.a.files' },
  { pointer: '/documents/0/files/0/fingerprint', key: 'ui.guide.example.a.fingerprint' },
  { pointer: '/documents/0/files/0/status', key: 'ui.guide.example.a.status' },
  { pointer: '/documents/0/number', key: 'ui.guide.example.a.number' },
  { pointer: '/documents/0/expiresOn', key: 'ui.guide.example.a.expiresOn' },
  { pointer: '/dates/0/recurrence', key: 'ui.guide.example.a.recurrence' },
  { pointer: '/settings', key: 'ui.guide.example.a.settings' },
];

// Compile-time drift guards: a new schema field breaks the build until it is documented.
export const VAULT_KEY_DOCS: Record<keyof Vault, MessageKey> = {
  schemaVersion: 'ui.guide.fields.vault.schemaVersion',
  app: 'ui.guide.fields.vault.app',
  vault: 'ui.guide.fields.vault.vault',
  members: 'ui.guide.fields.vault.members',
  documents: 'ui.guide.fields.vault.documents',
  dates: 'ui.guide.fields.vault.dates',
  settings: 'ui.guide.fields.vault.settings',
};
export const VAULT_INFO_KEY_DOCS: Record<keyof Vault['vault'], MessageKey> = {
  id: 'ui.guide.fields.info.id',
  name: 'ui.guide.fields.info.name',
  createdAt: 'ui.guide.fields.info.createdAt',
  template: 'ui.guide.fields.info.template',
};
export const MEMBER_KEY_DOCS: Record<keyof Member, MessageKey> = {
  id: 'ui.guide.fields.member.id',
  type: 'ui.guide.fields.member.type',
  displayName: 'ui.guide.fields.member.displayName',
  color: 'ui.guide.fields.member.color',
  fields: 'ui.guide.fields.member.fields',
};
export const DOCUMENT_KEY_DOCS: Record<keyof Document, MessageKey> = {
  id: 'ui.guide.fields.document.id',
  files: 'ui.guide.fields.document.files',
  reviewed: 'ui.guide.fields.document.reviewed',
  title: 'ui.guide.fields.document.title',
  category: 'ui.guide.fields.document.category',
  memberIds: 'ui.guide.fields.document.memberIds',
  number: 'ui.guide.fields.document.number',
  issuedOn: 'ui.guide.fields.document.issuedOn',
  expiresOn: 'ui.guide.fields.document.expiresOn',
  tags: 'ui.guide.fields.document.tags',
  notes: 'ui.guide.fields.document.notes',
  fields: 'ui.guide.fields.document.fields',
};
export const DOC_FILE_KEY_DOCS: Record<keyof DocFile, MessageKey> = {
  path: 'ui.guide.fields.file.path',
  label: 'ui.guide.fields.file.label',
  fingerprint: 'ui.guide.fields.file.fingerprint',
  status: 'ui.guide.fields.file.status',
};
export const DATE_KEY_DOCS: Record<keyof DateEntry, MessageKey> = {
  id: 'ui.guide.fields.date.id',
  kind: 'ui.guide.fields.date.kind',
  date: 'ui.guide.fields.date.date',
  title: 'ui.guide.fields.date.title',
  memberIds: 'ui.guide.fields.date.memberIds',
  documentIds: 'ui.guide.fields.date.documentIds',
  leadDays: 'ui.guide.fields.date.leadDays',
  recurrence: 'ui.guide.fields.date.recurrence',
  done: 'ui.guide.fields.date.done',
};
export const SETTINGS_KEY_DOCS: Record<keyof VaultSettings, MessageKey> = {
  discreetCalendarTitles: 'ui.guide.fields.settings.discreetCalendarTitles',
  locale: 'ui.guide.fields.settings.locale',
  leadDaysByKind: 'ui.guide.fields.settings.leadDaysByKind',
  newsCountry: 'ui.guide.fields.settings.newsCountry',
  newsSuggestionDisabled: 'ui.guide.fields.settings.newsSuggestionDisabled',
};
