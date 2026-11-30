import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { inferCategory, toRelPath } from '../src/core/paths';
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

describe('paths properties (continued)', () => {
  // Feature: skeleton-key-core, Property 11: toRelPath is idempotent on RelPath values
  // **Validates: Requirements 4.4**
  it('core-P11 paths: toRelPath is idempotent on RelPath values', () => {
    fc.assert(
      fc.property(anyPathInput, (input) => {
        const first = toRelPath(input);
        if (!first.ok) return;
        expect(toRelPath(first.value)).toEqual(first);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 12: Category inference is deterministic and defaults safely
  // **Validates: Requirements 4.8**
  it('core-P12 paths: category inference is deterministic and defaults safely', () => {
    const categories = fc.array(
      fc.record({
        id: fc.stringMatching(/^[a-z]{1,6}$/),
        folderAliases: fc.array(fc.stringMatching(/^(\d{1,2} )?[a-z]{1,6}$/), { maxLength: 3 }),
      }),
      { maxLength: 5 },
    );
    fc.assert(
      fc.property(categories, relPathString, (cats, input) => {
        const p = toRelPath(input);
        if (!p.ok) return;
        const a = inferCategory(cats, p.value);
        expect(inferCategory(cats, p.value)).toBe(a);
        expect([...cats.map((c) => c.id), 'uncategorised']).toContain(a);
        if (!p.value.includes('/')) expect(a).toBe('uncategorised');
        if (cats.length === 0) expect(a).toBe('uncategorised');
      }),
      { numRuns },
    );
  });
});
