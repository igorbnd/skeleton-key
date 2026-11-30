// Pure logic of the document detail form (Req 11): draft, validation and building the next vault.
// Codes only. Nothing here logs, and no value is ever put into an error.
import { isValidIsoDate } from '../../core';
import type { AppConfig, DocFile, Document, FieldDef, IsoDate, Vault } from '../../core';
import type { UiErrorCode } from '../errors';
import { categoriesForSelection } from './category-intersection';

export const UNCATEGORISED = 'uncategorised';

export interface DocumentDraft {
  title: string;
  /** `''` when the previous category is no longer offered and the user has not chosen another. */
  category: string;
  memberIds: string[];
  number: string;
  issuedOn: string;
  expiresOn: string;
  /** Comma-separated. */
  tags: string;
  notes: string;
  /** Values of `AppConfig.documentFields`, as the text of their inputs. */
  fields: Record<string, string>;
  /** File labels in file order. */
  labels: string[];
}

/** Field of the form a validation code belongs to. */
export type DraftField = 'title' | 'category' | 'memberIds' | 'issuedOn' | 'expiresOn' | `field:${string}`;
export type DraftErrors = Partial<Record<DraftField, UiErrorCode>>;

export function draftFromDocument(doc: Document, config: AppConfig): DocumentDraft {
  const fields: Record<string, string> = {};
  for (const f of config.documentFields) {
    const v = doc.fields[f.id];
    fields[f.id] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  }
  return {
    title: doc.title,
    category: doc.category,
    memberIds: [...doc.memberIds],
    number: doc.number ?? '',
    issuedOn: doc.issuedOn ?? '',
    expiresOn: doc.expiresOn ?? '',
    tags: doc.tags.join(', '),
    notes: doc.notes,
    fields,
    labels: doc.files.map((f) => f.label ?? ''),
  };
}

/** Splits a tag string on commas, trims, drops empties and repeats (first spelling wins). */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(',')) {
    const tag = raw.trim();
    const key = tag.toLowerCase();
    if (tag === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

/** Ids of the categories the picker offers for the draft's members (Req 11.2). */
export function offeredCategoryIds(config: AppConfig, vault: Vault, memberIds: readonly string[]): string[] {
  const types = memberIds
    .map((id) => vault.members.find((m) => m.id === id)?.type)
    .filter((t): t is string => t !== undefined);
  return categoriesForSelection(config, [...new Set(types)]).map((c) => c.id);
}

/** True when the category may be saved: offered for the members, or the neutral `uncategorised`. */
export function categoryAllowed(config: AppConfig, vault: Vault, memberIds: readonly string[], category: string): boolean {
  return category === UNCATEGORISED || offeredCategoryIds(config, vault, memberIds).includes(category);
}

const isDateField = (f: FieldDef): boolean => f.kind === 'date';

export function validateDraft(draft: DocumentDraft, config: AppConfig, vault: Vault): DraftErrors {
  const errors: DraftErrors = {};
  if (draft.title.trim() === '') errors.title = 'TITLE_REQUIRED';
  if (draft.issuedOn !== '' && !isValidIsoDate(draft.issuedOn)) errors.issuedOn = 'INVALID_DATE';
  if (draft.expiresOn !== '' && !isValidIsoDate(draft.expiresOn)) errors.expiresOn = 'INVALID_DATE';
  for (const f of config.documentFields) {
    const v = draft.fields[f.id] ?? '';
    if (isDateField(f) && v !== '' && !isValidIsoDate(v)) errors[`field:${f.id}`] = 'INVALID_DATE';
  }
  if (!categoryAllowed(config, vault, draft.memberIds, draft.category)) errors.category = 'CATEGORY_NOT_ALLOWED';
  return errors;
}

export function hasErrors(errors: DraftErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Applies a validated draft to `doc`. Optional fields are removed when empty. */
export function applyDraft(doc: Document, draft: DocumentDraft, config: AppConfig, reviewed: boolean): Document {
  const rest: Partial<Document> = { ...doc };
  delete rest.number;
  delete rest.issuedOn;
  delete rest.expiresOn;
  const fields: Record<string, unknown> = { ...doc.fields };
  for (const f of config.documentFields) {
    const v = (draft.fields[f.id] ?? '').trim();
    if (v === '') {
      delete fields[f.id];
    } else if (f.kind === 'number') {
      const n = Number(v);
      fields[f.id] = Number.isFinite(n) ? n : v;
    } else {
      fields[f.id] = v;
    }
  }
  const number = draft.number.trim();
  return {
    ...(rest as Omit<Document, 'number' | 'issuedOn' | 'expiresOn'>),
    title: draft.title.trim(),
    category: draft.category,
    memberIds: [...draft.memberIds],
    ...(number === '' ? {} : { number }),
    ...(draft.issuedOn === '' ? {} : { issuedOn: draft.issuedOn as IsoDate }),
    ...(draft.expiresOn === '' ? {} : { expiresOn: draft.expiresOn as IsoDate }),
    tags: parseTags(draft.tags),
    notes: draft.notes,
    fields,
    reviewed,
    files: doc.files.map((f, i) => {
      const file: DocFile = { ...f };
      delete file.label;
      const label = (draft.labels[i] ?? '').trim();
      if (label !== '') file.label = label;
      return file;
    }),
  };
}

/** The next vault with `next` replacing the document of the same id. */
export function replaceDocument(vault: Vault, next: Document): Vault {
  return { ...vault, documents: vault.documents.map((d) => (d.id === next.id ? next : d)) };
}
