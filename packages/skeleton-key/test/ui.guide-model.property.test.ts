import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { inferCategory, toRelPath } from '../src/core';
import type { AppConfig } from '../src/core';
import { categoryRows } from '../src/ui/screens/guide/model';
import { numRuns } from './arbitraries';
import { fixtureConfig } from './fixtures/config';

const folder = fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ]{0,8}$/).filter((s) => s.trim() === s && toRelPath(`${s}/x`).ok);
const prefix = fc.constantFrom('', '01 ', '2. ', '3-');
const form = fc.constantFrom<'NFC' | 'NFD'>('NFC', 'NFD');
const alias = fc.tuple(prefix, folder, form).map(([p, f, n]) => (p + f).normalize(n));
const categories = fc.array(fc.record({ aliases: fc.array(alias, { maxLength: 3 }) }), { maxLength: 4 }).map((cs) =>
  cs.map((c, i) => ({ id: `c${i}`, label: `l${i}`, icon: 'x', folderAliases: c.aliases })),
);

describe('guide model properties', () => {
  it('ui-P72 guide-model: category rows agree with inferCategory', () => {
    // Feature: folder-guide, Property 7: category rows agree with inferCategory
    fc.assert(
      fc.property(categories, folder, (cats, unknown) => {
        const config: AppConfig = { ...fixtureConfig, categories: cats };
        const rows = categoryRows(config);
        const seen = new Map<string, string>();
        for (const row of rows) {
          for (const f of row.folders) {
            const rel = toRelPath(`${f}/x`);
            expect(rel.ok && inferCategory(cats, rel.value)).toBe(row.categoryId);
            expect(seen.has(f)).toBe(false);
            seen.set(f, row.categoryId);
          }
        }
        for (const c of cats) {
          for (const a of c.folderAliases) {
            const rel = toRelPath(`${a}/x`);
            if (!rel.ok) continue;
            const owner = inferCategory(cats, rel.value);
            // A shadowed alias (resolves to an earlier category) is deliberately not advertised under this one.
            if (owner === c.id) expect(rows.find((r) => r.categoryId === owner)?.folders).toContain(a);
            else expect(rows.find((r) => r.categoryId === c.id)?.folders).not.toContain(a);
          }
        }
        const rel = toRelPath(`${unknown}/x`);
        if (rel.ok && !seen.has(unknown) && inferCategory(cats, rel.value) === 'uncategorised') {
          expect([...seen.keys()]).not.toContain(unknown);
        }
      }),
      { numRuns },
    );
  });
});
