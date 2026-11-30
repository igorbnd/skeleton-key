// Anchor-based recurrence: the nth occurrence is always computed from the original anchor.
import { addMonths, compareIso, isValidIsoDate } from '../dates';
import type { IsoDate } from '../dates';
import { err } from '../result';
import type { CoreError, Result } from '../result';
import type { RecurrenceRule } from '../schema';

export type RecurrenceErrorCode = 'INVALID_RECURRENCE' | 'INVALID_DATE';
export type RecurrenceError = CoreError<RecurrenceErrorCode>;

/**
 * The first occurrence of `rule` that is on or after `today`, counted from `anchor`.
 * Returns the anchor itself when it is not in the past.
 */
export function nextOccurrence(
  anchor: IsoDate,
  rule: RecurrenceRule,
  today: IsoDate,
): Result<IsoDate, RecurrenceError> {
  if (
    !Number.isSafeInteger(rule.every) ||
    rule.every < 1 ||
    (rule.unit !== 'month' && rule.unit !== 'year')
  ) {
    return err({ code: 'INVALID_RECURRENCE' });
  }
  if (!isValidIsoDate(anchor) || !isValidIsoDate(today)) {
    return err({ code: 'INVALID_DATE' });
  }
  if (compareIso(anchor, today) >= 0) return { ok: true, value: anchor };

  const step = rule.every * (rule.unit === 'year' ? 12 : 1);
  // A result beyond the supported calendar range counts as "on or after today".
  const reaches = (k: number): boolean => {
    const r = addMonths(anchor, k * step);
    return !r.ok || compareIso(r.value, today) >= 0;
  };

  // Doubling search for an upper bound, then step back to the minimal k.
  let hi = 1;
  while (!reaches(hi)) hi *= 2;
  let lo = hi === 1 ? 0 : hi / 2; // reaches(lo) is false (k = 0 is the past anchor)
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (reaches(mid)) hi = mid;
    else lo = mid;
  }

  const result = addMonths(anchor, hi * step);
  return result.ok ? result : err({ code: 'INVALID_DATE' });
}
