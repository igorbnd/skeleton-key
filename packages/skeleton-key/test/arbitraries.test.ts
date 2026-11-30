import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dateEntry, numRuns, recurrenceRule, relPathString, unicodeStressString } from './arbitraries';

describe('shared arbitraries', () => {
  it('generate values of the expected shape', () => {
    fc.assert(
      fc.property(relPathString, recurrenceRule, dateEntry, unicodeStressString, (p, r, d, u) => {
        expect(typeof p).toBe('string');
        expect(typeof r.every).toBe('number');
        expect(d.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(typeof u).toBe('string');
      }),
      { numRuns },
    );
  });

  it('recurrenceRule produces some invalid rules', () => {
    const rules = fc.sample(recurrenceRule, 500);
    expect(rules.some((r) => !Number.isInteger(r.every) || r.every < 1)).toBe(true);
  });

  it('unicodeStressString produces Cyrillic, combining marks and emoji', () => {
    const all = fc.sample(unicodeStressString, 500).join('');
    expect(all).toMatch(/[\u0410-\u044f]/);
    expect(all).toMatch(/[\u0300-\u036f]/);
    expect(all).toMatch(/\p{Extended_Pictographic}/u);
  });
});
