import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { defineApp } from '../src/core/config';
import { arbVaultWithConfig, fixtureAppConfig, numRuns } from './arbitraries';

describe('ui fixtures', () => {
  it('fixture configs validate', () => {
    expect(() => defineApp(fixtureAppConfig.twoTypes)).not.toThrow();
    expect(() => defineApp(fixtureAppConfig.oneTypeNoNews)).not.toThrow();
    expect(fixtureAppConfig.oneTypeNoNews.news).toBeNull();
    expect(fixtureAppConfig.twoTypes.memberTypes).toHaveLength(2);
  });

  it('arbVaultWithConfig vaults only reference ids in the paired config', () => {
    fc.assert(
      fc.property(arbVaultWithConfig(), ({ config, vault }) => {
        const types = new Set(config.memberTypes.map((t) => t.id));
        const cats = new Set([...config.categories.map((c) => c.id), 'uncategorised']);
        const kinds = new Set(config.dateKinds.map((k) => k.id));
        expect(vault.app).toBe(config.id);
        expect(vault.members.every((m) => types.has(m.type))).toBe(true);
        expect(vault.documents.every((d) => cats.has(d.category))).toBe(true);
        expect(vault.dates.every((e) => kinds.has(e.kind))).toBe(true);
      }),
      { numRuns },
    );
  });
});
