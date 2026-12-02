import { inferCategory, toRelPath } from '../paths';
import type { CategoryConfig } from '../paths';
import type { CoreError, Result } from '../result';
import { err, ok } from '../result';
import type { Vault } from '../schema';

/** Key into an app's locale messages. Resolved by the UI, never by core. */
export type MessageKey = string;

export interface FieldDef {
  id: string;
  label: MessageKey;
  kind: 'text' | 'number' | 'date' | 'select';
  /** Allowed values when `kind` is `select`. */
  options?: readonly string[];
}

export interface MemberTypeConfig {
  id: string;
  label: MessageKey;
  plural: MessageKey;
  icon: string;
  fields: readonly FieldDef[];
}

export interface CategoryDef extends CategoryConfig {
  label: MessageKey;
  uploadFolder?: string;
  icon: string;
}

export interface DateKindConfig {
  id: string;
  label: MessageKey;
  defaultLeadDays: number;
  recurringByDefault?: boolean;
  memberTypes?: readonly string[];
  /** A short quote of an official rule, shown with its link. Never used to compute anything. */
  officialNote?: MessageKey;
  officialLink?: string;
  /** Shown beside the link when the linked guidance may be out of date. The app supplies the text. */
  officialStaleNote?: MessageKey;
  /**
   * A reminder the UI may suggest after a date of this kind: a label and a number of months later.
   * Only ever offered for the user to confirm. It is a suggestion, never a deadline.
   */
  followUp?: { label: MessageKey; afterMonths: number };
}

export interface FolderTemplate {
  id: string;
  label: MessageKey;
  folders: readonly string[];
  disclaimer?: MessageKey;
  officialLink?: string;
}

export interface AppConfig {
  id: string;
  name: string;
  /** App-specific strings per locale, merged over the kit's strings. */
  locales: Readonly<Record<string, Readonly<Record<string, string>>>>;
  memberTypes: readonly MemberTypeConfig[];
  categories: readonly CategoryDef[];
  dateKinds: readonly DateKindConfig[];
  documentFields: readonly FieldDef[];
  dataDir: `_${string}`;
  news: { defaultCountry: string; sources: string } | null;
  folderTemplates: readonly FolderTemplate[];
  /** CSS variable overrides. */
  theme: Readonly<Record<string, string>>;
  demoVault: string;
  /** Optional italic tagline beside the app name. When set, the key must exist in every locale. */
  tagline?: MessageKey;
  /**
   * Optional public source repository, https only. The guide links to it when set.
   * A plain config value: it can change when the project moves to another repository.
   */
  repositoryUrl?: string;
}

export type ConfigErrorCode =
  | 'DUPLICATE_ID'
  | 'INVALID_DATA_DIR'
  | 'UNKNOWN_MEMBER_TYPE'
  | 'UNKNOWN_CATEGORY'
  | 'INVALID_CONFIG';
export type ConfigError = CoreError<ConfigErrorCode>;

/** The reserved category id for files whose folder matches no category. */
export const UNCATEGORISED = 'uncategorised';

/** True for an https URL with a host, no credentials, no whitespace or control characters. Never throws. */
function isHttpsRepositoryUrl(value: string): boolean {
  if (!value.startsWith('https://') || /[\s\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '' && url.hostname !== '';
  } catch {
    return false;
  }
}
/** Check an AppConfig and collect every problem, not just the first. */
export function validateAppConfig(config: AppConfig): Result<AppConfig, ConfigError[]> {
  const errors: ConfigError[] = [];
  const add = (code: ConfigErrorCode, pointer: string): void => {
    errors.push({ code, pointer });
  };

  const duplicates = (key: 'memberTypes' | 'categories' | 'dateKinds' | 'folderTemplates'): void => {
    const seen = new Set<string>();
    config[key].forEach((item, i) => {
      if (seen.has(item.id)) add('DUPLICATE_ID', `/${key}/${i}/id`);
      seen.add(item.id);
    });
  };
  duplicates('memberTypes');
  duplicates('categories');
  duplicates('dateKinds');
  duplicates('folderTemplates');

  if (!/^_[a-z0-9-]+$/.test(config.dataDir)) add('INVALID_DATA_DIR', '/dataDir');

  const types = new Set(config.memberTypes.map((m) => m.id));
  for (const key of ['categories', 'dateKinds'] as const) {
    config[key].forEach((item, i) => {
      item.memberTypes?.forEach((t, j) => {
        if (!types.has(t)) add('UNKNOWN_MEMBER_TYPE', `/${key}/${i}/memberTypes/${j}`);
      });
    });
  }

  const categoryIds = new Set(config.categories.map((c) => c.id));
  config.folderTemplates.forEach((template, i) => {
    template.folders.forEach((folder, j) => {
      const rel = toRelPath(`${folder}/x`);
      const category = rel.ok ? inferCategory(config.categories, rel.value) : UNCATEGORISED;
      if (!categoryIds.has(category)) add('UNKNOWN_CATEGORY', `/folderTemplates/${i}/folders/${j}`);
    });
  });

  config.dateKinds.forEach((kind, i) => {
    if (!Number.isSafeInteger(kind.defaultLeadDays) || kind.defaultLeadDays < 0) {
      add('INVALID_CONFIG', `/dateKinds/${i}/defaultLeadDays`);
    }
    if (kind.officialLink !== undefined && !kind.officialLink.startsWith('https://')) {
      add('INVALID_CONFIG', `/dateKinds/${i}/officialLink`);
    }
    if (kind.followUp !== undefined && (!Number.isSafeInteger(kind.followUp.afterMonths) || kind.followUp.afterMonths < 1)) {
      add('INVALID_CONFIG', `/dateKinds/${i}/followUp/afterMonths`);
    }
  });
  config.folderTemplates.forEach((template, i) => {
    if (template.officialLink !== undefined && !template.officialLink.startsWith('https://')) {
      add('INVALID_CONFIG', `/folderTemplates/${i}/officialLink`);
    }
  });
  if (config.news !== null && !/^[A-Z]{2}$/.test(config.news.defaultCountry)) {
    add('INVALID_CONFIG', '/news/defaultCountry');
  }
  if (config.tagline !== undefined) {
    const key = config.tagline;
    if (key === '') add('INVALID_CONFIG', '/tagline');
    for (const [locale, messages] of Object.entries(config.locales)) {
      if (!Object.prototype.hasOwnProperty.call(messages, key)) add('INVALID_CONFIG', `/locales/${locale}/${key}`);
    }
  }

  if (config.repositoryUrl !== undefined && !isHttpsRepositoryUrl(config.repositoryUrl)) {
    add('INVALID_CONFIG', '/repositoryUrl');
  }
  return errors.length === 0 ? ok(config) : err(errors);
}

/** Validate and return the config unchanged. Throws a message listing every code and pointer. */
export function defineApp(config: AppConfig): AppConfig {
  const result = validateAppConfig(config);
  if (result.ok) return result.value;
  throw new Error(
    ['Invalid AppConfig:', ...result.error.map((e) => `${e.code} ${e.pointer ?? ''}`.trimEnd())].join('\n'),
  );
}

/** Categories offered for a member type, in configuration order. */
export function categoriesFor(config: AppConfig, memberType: string): CategoryDef[] {
  return config.categories.filter((c) => !c.memberTypes || c.memberTypes.includes(memberType));
}

export type ConfigWarningCode =
  | 'UNKNOWN_CATEGORY'
  | 'UNKNOWN_DATE_KIND'
  | 'UNKNOWN_MEMBER_TYPE'
  | 'CATEGORY_NOT_ALLOWED_FOR_MEMBER';
export type ConfigWarning = CoreError<ConfigWarningCode>;

/**
 * Compare a vault with a config and report mismatches. Never rejects the vault.
 * The reserved id `uncategorised` is always accepted.
 */
export function validateAgainstConfig(vault: Vault, config: AppConfig): ConfigWarning[] {
  const warnings: ConfigWarning[] = [];
  const categories = new Set(config.categories.map((c) => c.id));
  const kinds = new Set(config.dateKinds.map((k) => k.id));
  const types = new Set(config.memberTypes.map((m) => m.id));
  const typeOf = new Map(vault.members.map((m) => [m.id, m.type]));

  vault.members.forEach((m, i) => {
    if (!types.has(m.type)) warnings.push({ code: 'UNKNOWN_MEMBER_TYPE', pointer: `/members/${i}/type` });
  });
  vault.documents.forEach((doc, i) => {
    if (doc.category === UNCATEGORISED) return;
    if (!categories.has(doc.category)) warnings.push({ code: 'UNKNOWN_CATEGORY', pointer: `/documents/${i}/category` });
    const allowed = new Set<string>();
    let hasMember = false;
    for (const id of doc.memberIds) {
      const type = typeOf.get(id);
      if (type === undefined) continue;
      hasMember = true;
      for (const c of categoriesFor(config, type)) allowed.add(c.id);
    }
    if (hasMember && !allowed.has(doc.category)) {
      warnings.push({ code: 'CATEGORY_NOT_ALLOWED_FOR_MEMBER', pointer: `/documents/${i}/category` });
    }
  });
  vault.dates.forEach((entry, i) => {
    if (!kinds.has(entry.kind)) warnings.push({ code: 'UNKNOWN_DATE_KIND', pointer: `/dates/${i}/kind` });
  });
  return warnings;
}
