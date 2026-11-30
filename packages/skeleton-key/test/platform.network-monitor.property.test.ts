import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { groupByOrigin } from '../src/platform/network-monitor';
import { arbResourceEntries, numRuns, resourceOrigins } from './arbitraries';

const parsable = (name: string): boolean => {
  try {
    new URL(name);
    return true;
  } catch {
    return false;
  }
};

describe('network monitor grouping', () => {
  it('ui-P43 network-monitor: grouping accounts for every parsable entry exactly once', () => {
    // **Validates: Requirements 20.5, 20.6, 20.7**
    fc.assert(
      fc.property(arbResourceEntries, fc.constantFrom(...resourceOrigins), (entries, pageOrigin) => {
        const groups = groupByOrigin(entries, pageOrigin);
        const parsed = entries.filter((e) => parsable(e.name));
        expect(groups.reduce((n, g) => n + g.count, 0)).toBe(parsed.length);
        expect(new Set(groups.map((g) => g.origin)).size).toBe(groups.length);
        const other = groups.filter((g) => !g.sameOrigin).reduce((n, g) => n + g.count, 0);
        const expectedOther = parsed.filter((e) => new URL(e.name).origin !== pageOrigin).length;
        expect(other).toBe(expectedOther);
        expect(other === 0).toBe(parsed.every((e) => new URL(e.name).origin === pageOrigin));
        for (const g of groups) {
          expect(g.sameOrigin).toBe(g.origin === pageOrigin);
          expect(Object.values(g.initiatorTypes).reduce((a, b) => a + b, 0)).toBe(g.count);
          expect(g.origin).not.toMatch(/[?#]/);
          expect(g.origin.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')).not.toContain('/');
        }
      }),
      { numRuns },
    );
  });
});
