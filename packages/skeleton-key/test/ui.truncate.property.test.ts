import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { truncateUtf8 } from '../src/ui/preview/strategy';
import { numRuns } from './arbitraries';

const CAP = 1_048_576;
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: false });
const strict = new TextDecoder('utf-8', { fatal: true });

const isPrefix = (out: Uint8Array, input: Uint8Array): boolean =>
  out.length <= input.length && out.every((b, i) => b === input[i]);

// Strings without U+FFFD, so any replacement char in the output comes from truncation.
const arbText = fc
  .string({ unit: 'binary', maxLength: 60 })
  .map((s) =>
    s
      .replace(/\uFFFD/g, 'x')
      // replace lone surrogates (what toWellFormed would do), lib-safe
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, 'x'),
  );

describe('ui-P57 UTF-8 truncation', () => {
  /** **Validates: Requirements 13.6** */
  it('ui-P57 truncateUtf8: arbitrary bytes give a prefix within the cap', () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ maxLength: 300 }),
        fc.oneof(fc.integer({ min: 0, max: 320 }), fc.constant(CAP)),
        (bytes, cap) => {
          const out = truncateUtf8(bytes, cap);
          expect(out.length).toBeLessThanOrEqual(cap);
          expect(isPrefix(out, bytes)).toBe(true);
          if (bytes.length <= cap) expect(out.length).toBe(bytes.length);
          // never ends inside a sequence cut: the next byte is not a continuation byte
          // unless the input itself was cut at its end
          const next = bytes[out.length];
          if (out.length < bytes.length && bytes.length > cap && out.length > 0) {
            expect(next === undefined || (next & 0xc0) !== 0x80).toBe(true);
          }
        },
      ),
      { numRuns: numRuns },
    );
  });

  /** **Validates: Requirements 13.6** */
  it('ui-P57 truncateUtf8: valid UTF-8 decodes without replacement characters', () => {
    fc.assert(
      fc.property(arbText, fc.integer({ min: 0, max: 200 }), (text, cap) => {
        const bytes = enc.encode(text);
        const out = truncateUtf8(bytes, cap);
        expect(out.length).toBeLessThanOrEqual(cap);
        expect(isPrefix(out, bytes)).toBe(true);
        expect(dec.decode(out)).not.toContain('\uFFFD');
        expect(() => strict.decode(out)).not.toThrow();
        // maximal: keeps the largest whole-code-point prefix
        if (bytes.length > cap) {
          const next = bytes[out.length] ?? 0;
          expect((next & 0xc0) !== 0x80).toBe(true);
        }
      }),
      { numRuns: numRuns },
    );
  });

  /** **Validates: Requirements 13.6** */
  it('ui-P57 truncateUtf8: a multi-byte character straddling the 1,048,576 byte cap is dropped whole', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), fc.constantFrom('€', 'é', '😀'), (asciiLen, ch) => {
        const text = 'a'.repeat(asciiLen) + ch.repeat(Math.ceil(CAP / enc.encode(ch).length) + 2);
        const bytes = enc.encode(text);
        const out = truncateUtf8(bytes, CAP);
        expect(out.length).toBeLessThanOrEqual(CAP);
        expect(CAP - out.length).toBeLessThan(4);
        expect(isPrefix(out, bytes)).toBe(true);
        expect(dec.decode(out)).not.toContain('\uFFFD');
      }),
      { numRuns: Math.min(numRuns, 30) },
    );
  });
});
