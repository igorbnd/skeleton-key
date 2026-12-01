export type {
  Vault,
  Member,
  Document,
  DocFile,
  Fingerprint,
  DateEntry,
  RecurrenceRule,
  VaultSettings,
  DiskFile,
  DocumentStatus,
  Status,
  VaultError,
  VaultErrorCode,
  RelPath,
  IsoDate,
} from './types';
import { z } from 'zod';
import { isValidIsoDate } from '../dates';
import { migrate } from '../migrations';
import { toRelPath } from '../paths';
import { err, ok } from '../result';
import type { Result } from '../result';
import type { Vault, VaultError } from './types';
// Zod's JIT probes `new Function`, which a strict CSP (no 'unsafe-eval') reports as a violation even though the
// throw is caught. Vault files are small, so the interpreted path costs nothing. Must run before any schema is built.
z.config({ jitless: true });

const IsoDateLike = z.string().refine((s) => isValidIsoDate(s));

const DocFileSchema = z.object({
  path: z.string(),
  label: z.string().optional(),
  fingerprint: z.object({
    name: z.string(),
    size: z.number().int().nonnegative(),
    lastModified: z.number().int(),
  }),
  status: z.enum(['linked', 'missing']),
});

const DocumentSchema = z.object({
  id: z.string(),
  files: z.array(DocFileSchema).min(1),
  reviewed: z.boolean(),
  title: z.string(),
  category: z.string(),
  memberIds: z.array(z.string()),
  number: z.string().optional(),
  issuedOn: IsoDateLike.optional(),
  expiresOn: IsoDateLike.optional(),
  tags: z.array(z.string()).default([]),
  notes: z.string().default(''),
  fields: z.record(z.string(), z.unknown()).default({}),
});

const MemberSchema = z.object({
  id: z.string(),
  type: z.string(),
  displayName: z.string(),
  color: z.string(),
  fields: z.record(z.string(), z.unknown()).default({}),
});

const DateEntrySchema = z.object({
  id: z.string(),
  kind: z.string(),
  date: IsoDateLike,
  title: z.string(),
  memberIds: z.array(z.string()),
  documentIds: z.array(z.string()),
  leadDays: z.number().int().nonnegative().optional(),
  recurrence: z
    .object({ every: z.number().int().min(1), unit: z.enum(['month', 'year']) })
    .nullable()
    .default(null),
  done: z.boolean().default(false),
});

const VaultSchema = z.object({
  schemaVersion: z.number().int().nonnegative(),
  app: z.string(),
  vault: z.object({
    id: z.string(),
    name: z.string(),
    createdAt: z.string(),
    template: z.string().optional(),
  }),
  members: z.array(MemberSchema),
  documents: z.array(DocumentSchema),
  dates: z.array(DateEntrySchema),
  settings: z
    .object({
      discreetCalendarTitles: z.boolean().optional(),
      locale: z.string().optional(),
      leadDaysByKind: z.record(z.string(), z.number().int().nonnegative()).optional(),
      newsCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
      newsSuggestionDisabled: z.boolean().optional(),
    })
    .default({}),
});

/** RFC 6901 pointer from a path of keys and indexes. */
function pointer(path: readonly PropertyKey[]): string {
  return path.map((p) => '/' + String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('');
}

const fail = (code: VaultError['code'], path?: readonly PropertyKey[]): Result<never, VaultError> =>
  err(path ? { code, pointer: pointer(path) } : { code });

/** Parse vault.json text. Never throws; errors carry a code and a pointer, never values. */
export function parseVault(text: string): Result<Vault, VaultError> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('INVALID_JSON');
  }
  const migrated = migrate(raw);
  if (!migrated.ok) return err(migrated.error);
  const parsed = VaultSchema.safeParse(migrated.value);
  if (!parsed.success) return fail('INVALID_SCHEMA', parsed.error.issues[0]?.path ?? []);
  const vault = parsed.data as unknown as Vault;

  for (const key of ['members', 'documents', 'dates'] as const) {
    const seen = new Set<string>();
    for (const [i, item] of vault[key].entries()) {
      if (seen.has(item.id)) return fail('DUPLICATE_ID', [key, i, 'id']);
      seen.add(item.id);
    }
  }
  for (const [i, doc] of vault.documents.entries()) {
    for (const [j, file] of doc.files.entries()) {
      const rel = toRelPath(file.path);
      if (!rel.ok || rel.value !== file.path) return fail('INVALID_PATH', ['documents', i, 'files', j, 'path']);
    }
  }
  const paths = new Set<string>();
  for (const [i, doc] of vault.documents.entries()) {
    for (const [j, file] of doc.files.entries()) {
      if (paths.has(file.path)) return fail('DUPLICATE_PATH', ['documents', i, 'files', j, 'path']);
      paths.add(file.path);
    }
  }
  const memberIds = new Set(vault.members.map((m) => m.id));
  for (const key of ['documents', 'dates'] as const) {
    for (const [i, item] of vault[key].entries()) {
      for (const [j, id] of item.memberIds.entries()) {
        if (!memberIds.has(id)) return fail('MEMBER_NOT_FOUND', [key, i, 'memberIds', j]);
      }
    }
  }
  return ok(vault);
}

/** Stable text form: fixed key order, 2-space indent, one trailing newline. */
export function serializeVault(v: Vault): string {
  const obj = {
    schemaVersion: v.schemaVersion,
    app: v.app,
    vault: {
      id: v.vault.id,
      name: v.vault.name,
      createdAt: v.vault.createdAt,
      template: v.vault.template,
    },
    members: v.members.map((m) => ({
      id: m.id,
      type: m.type,
      displayName: m.displayName,
      color: m.color,
      fields: m.fields,
    })),
    documents: v.documents.map((d) => ({
      id: d.id,
      files: d.files.map((f) => ({
        path: f.path,
        label: f.label,
        fingerprint: {
          name: f.fingerprint.name,
          size: f.fingerprint.size,
          lastModified: f.fingerprint.lastModified,
        },
        status: f.status,
      })),
      reviewed: d.reviewed,
      title: d.title,
      category: d.category,
      memberIds: d.memberIds,
      number: d.number,
      issuedOn: d.issuedOn,
      expiresOn: d.expiresOn,
      tags: d.tags,
      notes: d.notes,
      fields: d.fields,
    })),
    dates: v.dates.map((e) => ({
      id: e.id,
      kind: e.kind,
      date: e.date,
      title: e.title,
      memberIds: e.memberIds,
      documentIds: e.documentIds,
      leadDays: e.leadDays,
      recurrence: e.recurrence,
      done: e.done,
    })),
    settings: {
      discreetCalendarTitles: v.settings.discreetCalendarTitles,
      locale: v.settings.locale,
      leadDaysByKind: v.settings.leadDaysByKind,
      newsCountry: v.settings.newsCountry,
      newsSuggestionDisabled: v.settings.newsSuggestionDisabled,
    },
  };
  return JSON.stringify(obj, null, 2) + '\n';
}
