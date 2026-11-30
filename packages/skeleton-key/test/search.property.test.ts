import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { filterDocuments, fold } from '../src/core/search';
import type { DocumentFilters } from '../src/core/search';
import { numRuns, unicodeStressString, vault } from './arbitraries';

const filters: fc.Arbitrary<DocumentFilters> = fc.record(
  {
    memberId: fc.constantFrom('m1', 'm2', 'zz'),
    category: fc.constantFrom('x', 'y', 'uncategorised'),
    status: fc.constantFrom('ok' as const, 'unreviewed' as const, 'partly-missing' as const, 'missing' as const),
  },
  { requiredKeys: [] },
);

describe('search properties', () => {
  // Feature: skeleton-key-core, Property 37: Search results are an order-preserving subsequence
  // **Validates: Requirements 10.5, 10.6**
  it('core-P37 search: results are an order-preserving subsequence', () => {
    fc.assert(
      fc.property(vault({ maxDocuments: 6 }), fc.oneof(fc.string({ maxLength: 8 }), unicodeStressString), filters, (v, query, f) => {
        const out = filterDocuments(v.documents, query, f);
        let at = 0;
        for (const doc of out) {
          const i = v.documents.indexOf(doc, at);
          expect(i).toBeGreaterThanOrEqual(at);
          at = i + 1;
        }
        if (query.trim() === '' && Object.keys(f).length === 0) expect(out).toEqual(v.documents);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 38: Search folding treats Latin diacritics and Cyrillic differently
  // **Validates: Requirements 10.2**
  it('core-P38 search: folding removes Latin diacritics but keeps Cyrillic distinct', () => {
    const marks = fc.constantFrom('\u0301', '\u0308', '\u0303', '\u0302', '\u0300');
    fc.assert(
      fc.property(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), fc.array(marks, { minLength: 1, maxLength: 3 }), (letter, ms) => {
        expect(fold(letter + ms.join(''))).toBe(letter);
        expect(fold(letter.toUpperCase() + ms.join(''))).toBe(letter);
      }),
      { numRuns },
    );
    fc.assert(
      fc.property(fc.integer({ min: 0x0430, max: 0x044f }), marks, (code, mark) => {
        const base = String.fromCodePoint(code);
        expect(fold(base + mark)).not.toBe(fold(base));
      }),
      { numRuns },
    );
    expect(fold('\u0439')).not.toBe(fold('\u0438'));
    expect(fold('caf\u00e9')).toBe('cafe');
  });
});
