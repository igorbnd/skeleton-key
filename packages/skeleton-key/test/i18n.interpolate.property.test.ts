import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { interpolate } from '../src/i18n/interpolate';
import { numRuns } from './arbitraries';

const NAMES = ['a', 'b', 'count', 'name', 'x_1'] as const;

type Seg = { kind: 'lit'; text: string } | { kind: 'ph'; name: (typeof NAMES)[number] };

// Literal text never contains braces, so every `{name}` in the template is a real placeholder.
const arbLiteral = fc.string({ unit: fc.constantFrom(...'abc xyz.,:-é—їЖ0123'.split('')), maxLength: 8 });
const arbSeg: fc.Arbitrary<Seg> = fc.oneof(
  arbLiteral.map((text): Seg => ({ kind: 'lit', text })),
  fc.constantFrom(...NAMES).map((name): Seg => ({ kind: 'ph', name })),
);

// Values deliberately include braces and placeholder-shaped text.
const arbValue = fc.oneof(
  fc.string({ maxLength: 12 }),
  fc.constantFrom('{', '}', '{a}', '{b}', '{count}', '{{a}}', '}{', '{name', '$&', '$1', '{x_1}'),
  fc.integer().map(String),
);

describe('ui-P47 i18n: interpolation', () => {
  it('ui-P47 i18n: replaces every supplied placeholder once, in place, and never re-scans', () => {
    // **Validates: Requirements 2.7, 2.8**
    fc.assert(
      fc.property(
        fc.array(arbSeg, { maxLength: 12 }),
        fc.record(Object.fromEntries(NAMES.map((n) => [n, arbValue])) as Record<(typeof NAMES)[number], fc.Arbitrary<string>>),
        (segs, values) => {
          const template = segs.map((s) => (s.kind === 'lit' ? s.text : `{${s.name}}`)).join('');
          const expected = segs.map((s) => (s.kind === 'lit' ? s.text : values[s.name])).join('');
          expect(interpolate(template, values)).toBe(expected);
        },
      ),
      { numRuns },
    );
  });

  it('ui-P47 i18n: numeric params are stringified and no params returns the template unchanged', () => {
    // **Validates: Requirements 2.7, 2.8**
    fc.assert(
      fc.property(fc.integer(), fc.string({ maxLength: 20 }), (n, text) => {
        expect(interpolate('{count}', { count: n })).toBe(String(n));
        expect(interpolate(text)).toBe(text);
      }),
      { numRuns },
    );
  });
});
