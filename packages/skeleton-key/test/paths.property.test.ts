import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toRelPath } from '../src/core/paths';
import { numRuns, relPathString, unicodeStressString } from './arbitraries';

/** Arbitrary input strings: structured path-likes, arbitrary unicode, and hostile separator mixes. */
const anyPathInput: fc.Arbitrary<string> = fc.oneof(
  relPathString,
  unicodeStressString,
  fc.string({ unit: 'binary', maxLength: 40 }),
  fc.string({ unit: fc.constantFrom('a', 'b', '.', '..', '/', '\\', '\u0000', '\n', ' '), maxLength: 30 }),
);

describe('paths properties', () => {
  // Feature: skeleton-key-core, Property 10: toRelPath output is always safe
  // **Validates: Requirements 4.3**
  it('core-P10 paths: toRelPath output is always safe', () => {
    fc.assert(
      fc.property(anyPathInput, (input) => {
        const result = toRelPath(input);
        if (!result.ok) {
          expect(result.error.code).toBe('INVALID_PATH');
          return;
        }
        const p: string = result.value;
        expect(p.length).toBeGreaterThan(0);
        expect(p.split('/')).not.toContain('..');
        expect(p.startsWith('/')).toBe(false);
        expect(p.includes('\\')).toBe(false);
      }),
      { numRuns },
    );
  });
});
