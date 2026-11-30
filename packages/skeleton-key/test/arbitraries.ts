// Shared fast-check arbitraries. Populated by the skeleton-key-core spec.
import fc from 'fast-check';
import type { DateEntry, IsoDate } from '../src/core/schema';

export const numRuns = Number(process.env['FC_NUM_RUNS'] ?? 100);

/** ISO calendar date YYYY-MM-DD between 1900 and 2100. */
export const isoDate = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

const SEGMENT_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789 -_.';

/** Raw path-like input for `toRelPath`: mixes separators, `.`/`..` segments and leading slashes. */
export const relPathString: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      { weight: 8, arbitrary: fc.stringMatching(/^[a-z0-9][a-z0-9 _-]{0,11}$/) },
      { weight: 1, arbitrary: fc.constantFrom('.', '..', '') },
      { weight: 1, arbitrary: fc.string({ unit: fc.constantFrom(...SEGMENT_CHARS), maxLength: 8 }) },
    ),
    { minLength: 1, maxLength: 5 },
  )
  .chain((segs) =>
    fc.tuple(fc.constantFrom('/', '\\'), fc.boolean()).map(([sep, lead]) => (lead ? sep : '') + segs.join(sep)),
  );

/** Recurrence rule: usually valid, occasionally invalid (zero, negative, fractional, bad unit). */
export const recurrenceRule: fc.Arbitrary<{ every: number; unit: 'month' | 'year' }> = fc.oneof(
  { weight: 9, arbitrary: fc.record({ every: fc.integer({ min: 1, max: 36 }), unit: fc.constantFrom('month', 'year') }) },
  {
    weight: 1,
    arbitrary: fc.record({
      every: fc.oneof(fc.constant(0), fc.integer({ min: -5, max: -1 }), fc.double({ min: 0.1, max: 5, noNaN: true })),
      unit: fc.constantFrom('month', 'year', 'week' as 'month'),
    }),
  },
);

/** Valid recurrence rule only. */
export const validRecurrenceRule: fc.Arbitrary<{ every: number; unit: 'month' | 'year' }> = fc.record({
  every: fc.integer({ min: 1, max: 36 }),
  unit: fc.constantFrom('month', 'year'),
});

/** Strings with Cyrillic, combining marks and emoji. */
export const unicodeStressString: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      fc.string({ unit: fc.integer({ min: 0x0410, max: 0x044f }).map((c) => String.fromCodePoint(c)), maxLength: 6 }),
      fc.string({ unit: fc.constantFrom('e\u0301', 'a\u0308', 'n\u0303', 'и\u0306', 'o\u0302', '\u0301'), maxLength: 3 }),
      fc.string({ unit: fc.constantFrom('😀', '🐕', '👨‍👩‍👧', '🇬🇧', '🔑', '💀'), maxLength: 3 }),
      fc.string({ unit: fc.constantFrom(...'abcxyz019 '), maxLength: 4 }),
    ),
    { maxLength: 5 },
  )
  .map((parts) => parts.join(''));

/** DateEntry with valid ISO dates and valid recurrence (or null). */
export const dateEntry: fc.Arbitrary<DateEntry> = fc.record(
  {
    id: fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/),
    kind: fc.constantFrom('expiry', 'application', 'appointment', 'decision', 'renewal-window', 'custom'),
    date: isoDate as fc.Arbitrary<IsoDate>,
    title: unicodeStressString,
    memberIds: fc.array(fc.stringMatching(/^m[0-9]{1,2}$/), { maxLength: 3 }),
    documentIds: fc.array(fc.stringMatching(/^d[0-9]{1,2}$/), { maxLength: 3 }),
    leadDays: fc.integer({ min: 0, max: 90 }),
    recurrence: fc.oneof(fc.constant(null), validRecurrenceRule),
    done: fc.boolean(),
  },
  { requiredKeys: ['id', 'kind', 'date', 'title', 'memberIds', 'documentIds', 'recurrence', 'done'] },
);
