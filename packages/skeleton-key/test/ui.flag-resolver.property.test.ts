import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { projectFlags } from '../src/ui/primitives/flag-icon';
import type { FlagNamespace } from '../src/ui/primitives/flag-icon';
import { numRuns } from './arbitraries';

const NAMESPACE = (await import('country-flag-icons/react/3x2')) as unknown as FlagNamespace;
const project = (codes: readonly string[]) => projectFlags(NAMESPACE, codes);

const RECOGNISED = ['GB', 'UA', 'DE', 'FR', 'PL', 'US'] as const;
const UNRECOGNISED = ['ZZ', 'XX', 'QQ', 'AAA', 'G', '', '12', 'G1', '  ', 'U-A', 'ÜA'] as const;

const mutateCase = (code: string, mode: number): string =>
  mode === 0 ? code : mode === 1 ? code.toLowerCase() : ` ${code.toLowerCase()} `;

const arbEntry = fc.oneof(
  fc.tuple(fc.constantFrom(...RECOGNISED), fc.integer({ min: 0, max: 2 })).map(([c, m]) => ({
    raw: mutateCase(c, m),
    valid: c as string | null,
  })),
  fc.constantFrom(...UNRECOGNISED).map((raw) => ({ raw, valid: null as string | null })),
);

const arbInput = fc.array(arbEntry, { maxLength: 20 });

const sortedKeys = (r: Readonly<Record<string, unknown>>): string[] => Object.keys(r).sort();

describe('ui-P65 flag-icon: projectFlags is a pure, order-independent projection', () => {
  // Feature: glovebox-app-and-starter, Property 5 (ui-P65): flag projection is pure and order-independent
  it('ui-P65 flag-icon: keys are exactly the recognised codes, regardless of order or duplicates', () => {
    // **Validates: Requirements 7.1, 7.3**
    fc.assert(
      fc.property(
        arbInput,
        fc.integer(),
        (entries, seed) => {
          const raws = entries.map((e) => e.raw);
          const expected = [...new Set(entries.flatMap((e) => (e.valid === null ? [] : [e.valid])))].sort();

          const result = project(raws);
          expect(sortedKeys(result)).toEqual(expected);
          for (const key of Object.keys(result)) expect(typeof result[key]).toBe('function');

          // Purity: same input twice gives the same keys and components.
          const again = project(raws);
          expect(sortedKeys(again)).toEqual(sortedKeys(result));
          for (const key of Object.keys(result)) expect(again[key]).toBe(result[key]);

          // Order independence: a rotated and reversed copy gives the same keys.
          const shift = raws.length === 0 ? 0 : Math.abs(seed) % raws.length;
          const permuted = [...raws.slice(shift), ...raws.slice(0, shift)].reverse();
          expect(sortedKeys(project(permuted))).toEqual(expected);

          // Dedup independence: removing duplicates of the normalised form changes nothing.
          const seen = new Set<string>();
          const deduped = raws.filter((r) => {
            const k = r.trim().toUpperCase();
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
          expect(sortedKeys(project(deduped))).toEqual(expected);
        },
      ),
      { numRuns },
    );
  });

  it('ui-P65 flag-icon: keeps recognised codes and drops invalid ones in a fixed example', () => {
    // **Validates: Requirements 7.1, 7.3**
    const result = project(['gb', ' UA ', 'ZZ', 'GBR', '', 'gb']);
    expect(sortedKeys(result)).toEqual(['GB', 'UA']);
  });

  it('ui-P65 flag-icon: an empty code list resolves to {} without importing the flag package', async () => {
    // **Validates: Requirements 7.1, 7.3** — flagsForCountries short-circuits and never loads the namespace.
    vi.resetModules();
    let loads = 0;
    vi.doMock('country-flag-icons/react/3x2', () => {
      loads += 1;
      return { GB: () => null };
    });
    try {
      const fresh = await import('../src/ui/primitives/flag-icon');
      expect(await fresh.flagsForCountries([])).toEqual({});
      expect(loads).toBe(0);
      // Control: a non-empty list does trigger the import, so the counter is live.
      expect(Object.keys(await fresh.flagsForCountries(['gb']))).toEqual(['GB']);
      expect(loads).toBe(1);
    } finally {
      vi.doUnmock('country-flag-icons/react/3x2');
      vi.resetModules();
    }
  });
});
