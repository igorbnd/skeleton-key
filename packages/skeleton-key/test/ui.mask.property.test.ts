import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { maskNumber } from '../src/ui/format/mask';
import { numRuns } from './arbitraries';

const BULLET = '•';

// Mixes ASCII, astral code points (surrogate pairs), combining marks, bullets and ZWJ.
const arbUnit = fc.oneof(
  fc.constantFrom('A', 'x', '7', '-', ' ', BULLET, '\u0301', '\u200D', '😀', '𝒳', 'é', 'Ж'),
  fc.string({ unit: 'grapheme', minLength: 1, maxLength: 1 }),
);
const arbNumber = fc.array(arbUnit, { maxLength: 14 }).map((a) => a.join(''));

describe('ui-P45 mask: masking keeps length and reveals at most the last two code points', () => {
  it('ui-P45 mask: same code point count; last two kept; earlier ones are bullets; short inputs fully masked', () => {
    // **Validates: Requirements 11.4, 11.5**
    //
    // Requirement carve-out (Req 11.5, "longer numbers SHALL differ from the input"): when the input has
    // more than two code points and every code point before the last two is already `•`, the mask equals
    // the input. The "differs from input" clause therefore applies only when at least one leading code
    // point is not `•`. Recorded under "PBT findings" in docs/kiro-usage-log.md.
    fc.assert(
      fc.property(arbNumber, (value) => {
        const input = Array.from(value);
        const out = Array.from(maskNumber(value));
        expect(out.length).toBe(input.length);
        if (input.length <= 2) {
          expect(out.every((p) => p === BULLET)).toBe(true);
          return;
        }
        const head = input.slice(0, -2);
        expect(out.slice(0, -2).every((p) => p === BULLET)).toBe(true);
        expect(out.slice(-2)).toEqual(input.slice(-2));
        if (head.some((p) => p !== BULLET)) {
          expect(maskNumber(value)).not.toBe(value);
        }
      }),
      { numRuns },
    );
  });

  it('ui-P45 mask: the carve-out case (bullet-only leading code points) returns the input unchanged', () => {
    expect(maskNumber('•••ab')).toBe('•••ab');
  });
});
