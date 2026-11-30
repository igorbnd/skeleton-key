// Pure logic of the date form (Req 17.1 to 17.7, 17.13, 17.14): draft, validation, building entries.
// Codes only. Nothing here logs, and no value is ever put into an error.
import { addMonths, isValidIsoDate } from '../../core';
import type { AppConfig, DateEntry, DateKindConfig, IsoDate, RecurrenceRule, Vault } from '../../core';
import type { UiErrorCode } from '../errors';

export const EXPIRY_PREFIX = 'exp:';

export interface DateDraft {
  kind: string;
  date: string;
  title: string;
  memberIds: string[];
  documentIds: string[];
  /** Text of the lead-time input. `''` means "use the kind's default". */
  leadDays: string;
  recurring: boolean;
  every: string;
  unit: RecurrenceRule['unit'];
  done: boolean;
}

export type DateField = 'title' | 'date' | 'memberIds' | 'every' | 'leadDays';
export type DateErrors = Partial<Record<DateField, UiErrorCode>>;

/** The pre-filled interval for a kind with `recurringByDefault`. The user can change or clear it. */
export const DEFAULT_RECURRENCE: RecurrenceRule = { every: 1, unit: 'year' };

/** True for the read-only derived expiry entries (`exp:<docId>`). */
export function isDerivedId(id: string): boolean {
  return id.startsWith(EXPIRY_PREFIX);
}

export function documentIdOfDerived(id: string): string | null {
  return isDerivedId(id) ? id.slice(EXPIRY_PREFIX.length) : null;
}

/** Kinds allowed for the type of every selected member, in config order. No members selected offers all. */
export function allowedKinds(config: AppConfig, vault: Vault, memberIds: readonly string[]): DateKindConfig[] {
  const types = new Set(
    memberIds.map((id) => vault.members.find((m) => m.id === id)?.type).filter((t): t is string => t !== undefined),
  );
  return config.dateKinds.filter((k) => k.memberTypes === undefined || [...types].every((t) => k.memberTypes?.includes(t)));
}

/** The draft fields that follow from choosing a kind: its recurrence pre-fill and a cleared lead time. */
function kindFields(kind: DateKindConfig | undefined): Pick<DateDraft, 'kind' | 'leadDays' | 'recurring' | 'every' | 'unit'> {
  const recurring = kind?.recurringByDefault === true;
  return {
    kind: kind?.id ?? '',
    leadDays: '',
    recurring,
    every: recurring ? String(DEFAULT_RECURRENCE.every) : '',
    unit: DEFAULT_RECURRENCE.unit,
  };
}

export function emptyDraft(config: AppConfig, vault: Vault, memberIds: readonly string[], today: IsoDate): DateDraft {
  const first = allowedKinds(config, vault, memberIds)[0];
  return { ...kindFields(first), date: today, title: '', memberIds: [...memberIds], documentIds: [], done: false };
}

export function draftFromEntry(entry: DateEntry): DateDraft {
  return {
    kind: entry.kind,
    date: entry.date,
    title: entry.title,
    memberIds: [...entry.memberIds],
    documentIds: [...entry.documentIds],
    leadDays: entry.leadDays === undefined ? '' : String(entry.leadDays),
    recurring: entry.recurrence !== null,
    every: entry.recurrence === null ? '' : String(entry.recurrence.every),
    unit: entry.recurrence?.unit ?? DEFAULT_RECURRENCE.unit,
    done: entry.done,
  };
}

/** Changing the kind resets the lead time and re-applies the recurrence pre-fill (Req 17.1, 17.3). */
export function withKind(draft: DateDraft, config: AppConfig, kindId: string): DateDraft {
  return { ...draft, ...kindFields(config.dateKinds.find((k) => k.id === kindId)) };
}

/** Changing the members keeps the kind when it is still allowed, otherwise moves to the first allowed kind. */
export function withMembers(draft: DateDraft, config: AppConfig, vault: Vault, memberIds: string[]): DateDraft {
  const allowed = allowedKinds(config, vault, memberIds);
  const next = { ...draft, memberIds };
  if (allowed.some((k) => k.id === draft.kind)) return next;
  return withKind(next, config, allowed[0]?.id ?? '');
}

const POSITIVE_INT = /^[1-9]\d{0,8}$/;
const WHOLE_NUMBER = /^\d{1,6}$/;

export function validateDateDraft(draft: DateDraft): DateErrors {
  const errors: DateErrors = {};
  if (draft.title.trim() === '') errors.title = 'TITLE_REQUIRED';
  if (!isValidIsoDate(draft.date)) errors.date = 'INVALID_DATE';
  if (draft.memberIds.length === 0) errors.memberIds = 'NO_MEMBER_SELECTED';
  if (draft.recurring && !POSITIVE_INT.test(draft.every.trim())) errors.every = 'INVALID_RECURRENCE';
  if (draft.leadDays.trim() !== '' && !WHOLE_NUMBER.test(draft.leadDays.trim())) errors.leadDays = 'INVALID_LEAD_DAYS';
  return errors;
}

export function hasDateErrors(errors: DateErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Builds the entry for a validated draft. `base` is the entry being edited, `id` the id of a new one. */
export function entryFromDraft(draft: DateDraft, id: string): DateEntry {
  const lead = draft.leadDays.trim();
  return {
    id,
    kind: draft.kind,
    date: draft.date as IsoDate,
    title: draft.title.trim(),
    memberIds: [...draft.memberIds],
    documentIds: [...draft.documentIds],
    ...(lead === '' ? {} : { leadDays: Number(lead) }),
    recurrence: draft.recurring ? { every: Number(draft.every.trim()), unit: draft.unit } : null,
    done: draft.done,
  };
}

/** The next vault with `entry` added, or replacing the stored entry of the same id. Derived entries are never stored. */
export function upsertDate(vault: Vault, entry: DateEntry): Vault {
  if (isDerivedId(entry.id)) return vault;
  const exists = vault.dates.some((d) => d.id === entry.id);
  return {
    ...vault,
    dates: exists ? vault.dates.map((d) => (d.id === entry.id ? entry : d)) : [...vault.dates, entry],
  };
}

/** A suggested follow-up reminder: an unconfirmed date and the label key. Never a deadline (Req 17.13). */
export interface FollowUpSuggestion {
  label: string;
  afterMonths: number;
  date: IsoDate;
}

export function followUpFor(kind: DateKindConfig | undefined, date: string): FollowUpSuggestion | null {
  if (kind?.followUp === undefined || !isValidIsoDate(date)) return null;
  const r = addMonths(date as IsoDate, kind.followUp.afterMonths);
  return r.ok ? { label: kind.followUp.label, afterMonths: kind.followUp.afterMonths, date: r.value } : null;
}

/** The reminder entry once the user confirms the suggestion. Same members and kind, not done, no recurrence. */
export function followUpEntry(source: DateEntry, suggestion: FollowUpSuggestion, title: string, id: string): DateEntry {
  return {
    id,
    kind: source.kind,
    date: suggestion.date,
    title,
    memberIds: [...source.memberIds],
    documentIds: [...source.documentIds],
    recurrence: null,
    done: false,
  };
}
