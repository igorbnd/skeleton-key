import { addDays, compareIso, nextOccurrence, ok } from '../../core';
import type { DateEntry, DateError, IsoDate, RecurrenceError, Result } from '../../core';

/**
 * Marks a date done (Req 17.8 to 17.11).
 * Non-recurring: only `done` becomes true. Recurring: `date` advances to the next occurrence
 * on or after `max(today, entry.date + 1 day)`, so it is always strictly later than the previous
 * date. `done` stays false, and the id and every other field are kept.
 * On failure the core error is returned unchanged and the caller leaves the vault untouched.
 */
export function markDone(entry: DateEntry, today: IsoDate): Result<DateEntry, RecurrenceError | DateError> {
  if (entry.recurrence === null) return ok({ ...entry, done: true });
  const dayAfter = addDays(entry.date, 1);
  if (!dayAfter.ok) return dayAfter;
  const from = compareIso(dayAfter.value, today) > 0 ? dayAfter.value : today;
  const next = nextOccurrence(entry.date, entry.recurrence, from);
  if (!next.ok) return next;
  return ok({ ...entry, date: next.value, done: false });
}
