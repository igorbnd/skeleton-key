import { nextOccurrence, ok } from '../../core';
import type { DateEntry, DateError, IsoDate, RecurrenceError, Result } from '../../core';

/**
 * Marks a date done (Req 17.8 to 17.11).
 * Non-recurring: only `done` becomes true. Recurring: `date` moves to the next occurrence
 * on or after `today`, `done` stays false, and the id and every other field are kept.
 * On failure the core error is returned unchanged and the caller leaves the vault untouched.
 */
export function markDone(entry: DateEntry, today: IsoDate): Result<DateEntry, RecurrenceError | DateError> {
  if (entry.recurrence === null) return ok({ ...entry, done: true });
  const next = nextOccurrence(entry.date, entry.recurrence, today);
  if (!next.ok) return next;
  return ok({ ...entry, date: next.value, done: false });
}
