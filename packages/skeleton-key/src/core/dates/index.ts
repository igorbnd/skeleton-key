// ISO date arithmetic on integer day counts (days-from-civil). No Date object.
import { err, ok } from '../result';
import type { CoreError, Result } from '../result';
import type { DateEntry, IsoDate, Status, Vault, VaultSettings } from '../schema';

export type { IsoDate };

export type DateErrorCode = 'INVALID_DATE';
export type DateError = CoreError<DateErrorCode>;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_DAYS = 2_932_896; // days since 1970-01-01 of 9999-12-31

const invalid = (): Result<never, DateError> => err({ code: 'INVALID_DATE' });

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const monthLength = (y: number, m: number): number =>
  m === 2 ? (isLeap(y) ? 29 : 28) : m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;

/** Days since 1970-01-01 (proleptic Gregorian). Hinnant's days_from_civil. */
function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverse of daysFromCivil. */
function civilFromDays(z0: number): [number, number, number] {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d];
}

function parse(s: string): [number, number, number] | null {
  const match = ISO_RE.exec(s);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > monthLength(y, m)) return null;
  return [y, m, d];
}

const pad = (n: number, w: number): string => String(n).padStart(w, '0');

function format(y: number, m: number, d: number): IsoDate {
  // The single place the brand is applied.
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}` as IsoDate;
}

function fromDays(days: number): Result<IsoDate, DateError> {
  if (days < -719528 || days > MAX_DAYS) return invalid(); // outside 0000-01-01..9999-12-31
  const [y, m, d] = civilFromDays(days);
  return ok(format(y, m, d));
}

/** True when `s` is a real calendar date written as YYYY-MM-DD. */
export function isValidIsoDate(s: string): boolean {
  return parse(s) !== null;
}

function toDays(s: string): number | null {
  const p = parse(s);
  return p ? daysFromCivil(p[0], p[1], p[2]) : null;
}

export function addDays(date: IsoDate, n: number): Result<IsoDate, DateError> {
  const days = toDays(date);
  if (days === null || !Number.isSafeInteger(n)) return invalid();
  return fromDays(days + n);
}

/** b - a, in days. */
export function diffDays(a: IsoDate, b: IsoDate): Result<number, DateError> {
  const da = toDays(a);
  const db = toDays(b);
  if (da === null || db === null) return invalid();
  return ok(db - da);
}

/** Adds n calendar months, clamping the day to the end of the target month. */
export function addMonths(date: IsoDate, n: number): Result<IsoDate, DateError> {
  const p = parse(date);
  if (!p || !Number.isSafeInteger(n)) return invalid();
  const [y, m, d] = p;
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  if (ty < 0 || ty > 9999) return invalid();
  const tm = total - ty * 12 + 1;
  return ok(format(ty, tm, Math.min(d, monthLength(ty, tm))));
}

/** -1, 0 or 1. Lexicographic order equals calendar order for valid ISO dates. */
export function compareIso(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The part of a configured date kind that lead-day resolution needs. */
export interface LeadDayKind {
  id: string;
  defaultLeadDays: number;
}

/** Stored dates followed by one derived `exp:<docId>` expiry per document with `expiresOn`. */
export function deriveDates(vault: Vault): DateEntry[] {
  const derived: DateEntry[] = [];
  for (const doc of vault.documents) {
    if (!doc.expiresOn) continue;
    derived.push({
      id: `exp:${doc.id}`,
      kind: 'expiry',
      date: doc.expiresOn,
      title: doc.title,
      memberIds: [...doc.memberIds],
      documentIds: [doc.id],
      recurrence: null,
      done: false,
    });
  }
  return [...vault.dates, ...derived];
}

/**
 * done wins; date < today is overdue; today <= date <= today + leadDays is due-soon
 * (date == today is never overdue, even with leadDays 0); later is upcoming.
 */
export function statusOf(entry: DateEntry, today: IsoDate, leadDays: number): Status {
  if (entry.done) return 'done';
  if (compareIso(entry.date, today) < 0) return 'overdue';
  const lead = Number.isSafeInteger(leadDays) && leadDays > 0 ? leadDays : 0;
  const limit = addDays(today, lead);
  // Past the representable range every later date is within the window.
  if (!limit.ok) return 'due-soon';
  return compareIso(entry.date, limit.value) <= 0 ? 'due-soon' : 'upcoming';
}

/** Entry value, then per-kind vault setting, then the kind's configured default, then 0. */
export function resolveLeadDays(
  entry: DateEntry,
  settings: VaultSettings,
  dateKinds: readonly LeadDayKind[],
): number {
  return (
    entry.leadDays ??
    settings.leadDaysByKind?.[entry.kind] ??
    dateKinds.find((k) => k.id === entry.kind)?.defaultLeadDays ??
    0
  );
}

/** New array ordered by (date, id) in code-point order. */
export function sortDates(entries: readonly DateEntry[]): DateEntry[] {
  return [...entries].sort(
    (a, b) => compareIso(a.date, b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Not-done entries dated today or later, sorted, at most `limit`. */
export function upcoming(entries: readonly DateEntry[], today: IsoDate, limit: number): DateEntry[] {
  const n = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  return sortDates(entries.filter((e) => !e.done && compareIso(e.date, today) >= 0)).slice(0, n);
}
