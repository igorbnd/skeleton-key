import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/core';
import { formatIsoDate } from '../src/ui/format/date';
import { isoDate, numRuns } from './arbitraries';

const LOCALES = ['en', 'uk'] as const;
const OPTIONS: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };

/** ICU can emit different space characters from format() and formatToParts(); only the day matters here. */
const squash = (s: string): string => s.replace(/\s+/g, ' ');

/** Reads the calendar day back from the formatted output, using the same locale rules. */
function readBack(date: IsoDate, locale: string): { y: number; m: number; d: number; text: string } {
  const [ys, ms, ds] = date.split('-');
  const at = new Date(0);
  at.setUTCFullYear(Number(ys), Number(ms) - 1, Number(ds));
  at.setUTCHours(0, 0, 0, 0);
  const fmt = new Intl.DateTimeFormat(locale, OPTIONS);
  const parts = fmt.formatToParts(at);
  const num = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? Number.NaN);
  const monthIndex = Array.from({ length: 12 }, (_, i) => {
    const probe = new Date(0);
    probe.setUTCFullYear(2001, i, 1);
    return new Intl.DateTimeFormat(locale, OPTIONS)
      .formatToParts(probe)
      .find((p) => p.type === 'month')?.value;
  }).indexOf(parts.find((p) => p.type === 'month')?.value);
  return { y: num('year'), m: monthIndex + 1, d: num('day'), text: squash(parts.map((p) => p.value).join('')) };
}

describe('ui-P55 format: date formatting preserves the calendar day across locales', () => {
  it('ui-P55 format: year, month and day parts equal the input for en and uk', () => {
    // **Validates: Requirements 3.2**
    fc.assert(
      fc.property(isoDate, fc.constantFrom(...LOCALES), (date, locale) => {
        const [ys, ms, ds] = date.split('-');
        const back = readBack(date as IsoDate, locale);
        expect(back.y).toBe(Number(ys));
        expect(back.m).toBe(Number(ms));
        expect(back.d).toBe(Number(ds));
        expect(squash(formatIsoDate(date as IsoDate, locale))).toBe(back.text);
      }),
      { numRuns },
    );
  });

  it('keeps 29 February and the range ends', () => {
    for (const locale of LOCALES) {
      for (const date of ['1900-01-01', '2000-02-29', '2024-02-29', '2100-12-31'] as IsoDate[]) {
        expect(squash(formatIsoDate(date, locale))).toBe(readBack(date, locale).text);
      }
    }
  });
});
