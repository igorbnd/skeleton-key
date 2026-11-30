import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/core/dates';
import { nextOccurrence } from '../src/core/recurrence';

const d = (s: string): IsoDate => s as IsoDate;
const monthly = { every: 1, unit: 'month' } as const;

describe('nextOccurrence errors', () => {
  const bad = [
    { every: 0, unit: 'month' },
    { every: -1, unit: 'month' },
    { every: 1.5, unit: 'month' },
    { every: 1, unit: 'week' },
  ];
  for (const rule of bad) {
    it(`INVALID_RECURRENCE for ${JSON.stringify(rule)}`, () => {
      const r = nextOccurrence(d('2026-01-01'), rule as never, d('2026-02-01'));
      expect(r).toEqual({ ok: false, error: { code: 'INVALID_RECURRENCE' } });
    });
  }
  it('INVALID_DATE for a bad anchor or today', () => {
    expect(nextOccurrence(d('2026-02-30'), monthly, d('2026-03-01'))).toEqual({ ok: false, error: { code: 'INVALID_DATE' } });
    expect(nextOccurrence(d('2026-01-01'), monthly, d('nope'))).toEqual({ ok: false, error: { code: 'INVALID_DATE' } });
  });
});

describe('nextOccurrence examples', () => {
  it('31 January monthly gives 28 February, then 31 March (anchor-based)', () => {
    expect(nextOccurrence(d('2027-01-31'), monthly, d('2027-02-01'))).toEqual({ ok: true, value: '2027-02-28' });
    expect(nextOccurrence(d('2027-01-31'), monthly, d('2027-03-01'))).toEqual({ ok: true, value: '2027-03-31' });
    expect(nextOccurrence(d('2028-01-31'), monthly, d('2028-02-01'))).toEqual({ ok: true, value: '2028-02-29' });
  });
  it('returns the anchor when it is today or later', () => {
    expect(nextOccurrence(d('2027-05-05'), monthly, d('2027-05-05'))).toEqual({ ok: true, value: '2027-05-05' });
  });
  it('yearly from a leap day', () => {
    expect(nextOccurrence(d('2024-02-29'), { every: 1, unit: 'year' }, d('2025-01-01'))).toEqual({ ok: true, value: '2025-02-28' });
  });
});
