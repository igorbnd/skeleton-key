import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { categoriesFor, defineApp, validateAgainstConfig, validateAppConfig } from '../src/core/config';
import { inferCategory, toRelPath } from '../src/core/paths';
import type { Vault } from '../src/core/schema';
import { appConfig, numRuns, vault } from './arbitraries';
import { fixtureConfig } from './fixtures/config';

describe('config properties', () => {
  // Feature: skeleton-key-core, Property 44: Every generated valid AppConfig is accepted, and folder templates stay in bounds
  // **Validates: Requirements 12.9**
  it('core-P44 config: valid configs are accepted and folder templates stay in bounds', () => {
    expect(validateAppConfig(fixtureConfig).ok).toBe(true);
    fc.assert(
      fc.property(appConfig, (config) => {
        expect(validateAppConfig(config)).toEqual({ ok: true, value: config });
        const ids = new Set(config.categories.map((c) => c.id));
        for (const t of config.folderTemplates) {
          for (const folder of t.folders) {
            const rel = toRelPath(`${folder}/x`);
            expect(rel.ok).toBe(true);
            if (rel.ok) expect(ids.has(inferCategory(config.categories, rel.value))).toBe(true);
          }
        }
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 45: categoriesFor returns only allowed categories, in order
  // **Validates: Requirements 12.10**
  it('core-P45 config: categoriesFor returns only allowed categories, in order', () => {
    fc.assert(
      fc.property(appConfig, fc.constantFrom('ma', 'mb', 'mc', 'md', 'unknown'), (config, type) => {
        const got = categoriesFor(config, type);
        const expected = config.categories.filter((c) => !c.memberTypes || c.memberTypes.includes(type));
        expect(got).toEqual(expected);
        expect(config.categories.filter((c) => got.includes(c))).toEqual(got);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 46: validateAgainstConfig warns exactly on mismatches
  // **Validates: Requirements 12.11, 12.12**
  it('core-P46 config: validateAgainstConfig warns exactly on mismatches', () => {
    const pick = <T>(xs: readonly T[], n: number): T => xs[n % xs.length]!;
    fc.assert(
      fc.property(appConfig, vault(), fc.array(fc.nat(), { minLength: 40, maxLength: 40 }), (config, v0, nums) => {
        // Re-label the vault's members, documents and dates with a mix of known and unknown ids.
        const types = [...config.memberTypes.map((m) => m.id), 'zz'];
        const cats = [...config.categories.map((c) => c.id), 'uncategorised', 'zz'];
        const kinds = [...config.dateKinds.map((k) => k.id), 'zz'];
        let i = 0;
        const next = () => nums[i++ % nums.length]!;
        const v: Vault = structuredClone(v0);
        for (const m of v.members) m.type = pick(types, next());
        for (const d of v.documents) d.category = pick(cats, next());
        for (const e of v.dates) e.kind = pick(kinds, next());

        const got = validateAgainstConfig(v, config);
        const has = (code: string, pointer: string) => got.some((w) => w.code === code && w.pointer === pointer);
        const typeOf = new Map(v.members.map((m) => [m.id, m.type]));
        const knownTypes = new Set(config.memberTypes.map((m) => m.id));
        const knownCats = new Set(config.categories.map((c) => c.id));
        const knownKinds = new Set(config.dateKinds.map((k) => k.id));
        let expectedCount = 0;
        v.members.forEach((m, k) => {
          const bad = !knownTypes.has(m.type);
          expect(has('UNKNOWN_MEMBER_TYPE', `/members/${k}/type`)).toBe(bad);
          if (bad) expectedCount++;
        });
        v.documents.forEach((d, k) => {
          const exempt = d.category === 'uncategorised';
          const unknown = !exempt && !knownCats.has(d.category);
          expect(has('UNKNOWN_CATEGORY', `/documents/${k}/category`)).toBe(unknown);
          const allowed = new Set(d.memberIds.flatMap((id) => categoriesFor(config, typeOf.get(id)!).map((c) => c.id)));
          const notAllowed = !exempt && d.memberIds.length > 0 && !allowed.has(d.category);
          expect(has('CATEGORY_NOT_ALLOWED_FOR_MEMBER', `/documents/${k}/category`)).toBe(notAllowed);
          expectedCount += Number(unknown) + Number(notAllowed);
        });
        v.dates.forEach((e, k) => {
          const bad = !knownKinds.has(e.kind);
          expect(has('UNKNOWN_DATE_KIND', `/dates/${k}/kind`)).toBe(bad);
          if (bad) expectedCount++;
        });
        expect(got).toHaveLength(expectedCount);
        if (expectedCount === 0) expect(got).toEqual([]);
      }),
      { numRuns },
    );
  });
  // Feature: folder-guide, Property 9: repositoryUrl validation
  it('core-P47 config: repositoryUrl validation', () => {
    const oracle = (s: string): boolean => {
      if (/[\s\u0000-\u001f\u007f]/.test(s) || !s.startsWith('https://')) return false;
      try {
        const u = new URL(s);
        return u.protocol === 'https:' && !u.username && !u.password && u.hostname.length > 0;
      } catch {
        return false;
      }
    };
    const candidates = fc.oneof(
      fc.webUrl({ validSchemes: ['https'] }),
      fc.webUrl({ validSchemes: ['http'] }),
      fc.webUrl({ validSchemes: ['https'], withQueryParameters: true }).map((u) => `${u} `),
      fc.webUrl({ validSchemes: ['https'] }).map((u) => u.replace('https://', 'https://user:pw@')),
      fc.constantFrom('javascript:alert(1)', 'data:text/plain,x', 'ftp://example.test/x', 'https://', '', 'https://a b.test'),
      fc.string(),
      fc.string().map((x) => `https://${x}`),
    );
    const baseErrors = validateAppConfig(fixtureConfig);
    fc.assert(
      fc.property(candidates, (s) => {
        const config = { ...fixtureConfig, repositoryUrl: s };
        const result = validateAppConfig(config);
        const pointers = result.ok ? [] : result.error.filter((e) => e.pointer === '/repositoryUrl');
        expect(pointers.length > 0).toBe(!oracle(s));
        if (pointers.length > 0) expect(pointers).toEqual([{ code: 'INVALID_CONFIG', pointer: '/repositoryUrl' }]);
        const others = result.ok ? [] : result.error.filter((e) => e.pointer !== '/repositoryUrl');
        expect(others).toEqual(baseErrors.ok ? [] : baseErrors.error);
        expect(defineApp === undefined).toBe(false);
        if (oracle(s)) expect(() => defineApp(config)).not.toThrow();
        else expect(() => defineApp(config)).toThrow(/\/repositoryUrl/);
      }),
      { numRuns },
    );
  });
});
