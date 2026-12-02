import { describe, expect, it } from 'vitest';
import { categoriesFor, defineApp, inferCategory, toRelPath } from '@skeleton-key/kit/core';
import type { AppConfig } from '@skeleton-key/kit/core';
import { gloveboxConfig } from './config';

// Requirements 1.4, 1.6, 1.7, 1.9, 1.10.
type Mutable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer U)[] ? U[] : T[K] };
const clone = (): Mutable<AppConfig> => structuredClone(gloveboxConfig) as Mutable<AppConfig>;
const thrownBy = (config: Mutable<AppConfig>): string => {
  try {
    defineApp(config);
  } catch (e) {
    return (e as Error).message;
  }
  return '';
};

describe('gloveboxConfig validation', () => {
  it('passes defineApp', () => {
    expect(() => defineApp(gloveboxConfig)).not.toThrow();
  });

  it('has the expected identity', () => {
    expect(gloveboxConfig.id).toBe('glovebox');
    expect(gloveboxConfig.dataDir).toBe('_glovebox');
    expect(gloveboxConfig.news).toBeNull();
  });

  it('rejects a duplicate category id', () => {
    const c = clone();
    c.categories.push({ ...c.categories[0]! });
    expect(thrownBy(c)).toContain('DUPLICATE_ID');
  });

  it('rejects a dataDir without the underscore prefix', () => {
    const c = clone();
    (c as { dataDir: string }).dataDir = 'glovebox';
    expect(thrownBy(c)).toContain('INVALID_DATA_DIR');
  });

  it('rejects an unknown member type', () => {
    const c = clone();
    c.dateKinds[0] = { ...c.dateKinds[0]!, memberTypes: ['robot'] };
    expect(thrownBy(c)).toContain('UNKNOWN_MEMBER_TYPE');
  });

  it('rejects a negative lead time', () => {
    const c = clone();
    c.dateKinds[0] = { ...c.dateKinds[0]!, defaultLeadDays: -1 };
    expect(thrownBy(c)).toContain('INVALID_CONFIG');
  });
});

describe('gloveboxConfig member-type limits', () => {
  const vehicle = categoriesFor(gloveboxConfig, 'vehicle').map((c) => c.id);
  const property = categoriesFor(gloveboxConfig, 'property').map((c) => c.id);

  it('offers vehicle-only categories to vehicles only', () => {
    for (const id of ['mot', 'road-tax', 'servicing']) {
      expect(vehicle).toContain(id);
      expect(property).not.toContain(id);
    }
  });

  it('offers property-only categories to properties only', () => {
    for (const id of ['boiler-gas', 'tenancy-mortgage']) {
      expect(property).toContain(id);
      expect(vehicle).not.toContain(id);
    }
  });

  it('offers insurance and warranty to both', () => {
    for (const id of ['insurance', 'warranty']) {
      expect(vehicle).toContain(id);
      expect(property).toContain(id);
    }
  });

  it('limits date kinds to the right member types and recurs every kind', () => {
    const limits = Object.fromEntries(gloveboxConfig.dateKinds.map((k) => [k.id, k.memberTypes]));
    expect(limits['mot-due']).toEqual(['vehicle']);
    expect(limits['boiler-service-due']).toEqual(['property']);
    expect(limits['insurance-renewal']).toBeUndefined();
    for (const k of gloveboxConfig.dateKinds) expect(k.recurringByDefault).toBe(true);
  });
});

describe('gloveboxConfig folder inference', () => {
  const template = gloveboxConfig.folderTemplates[0]!;
  const ids = new Set(gloveboxConfig.categories.map((c) => c.id));

  it.each(template.folders)('folder %s infers a category defined in the config', (folder) => {
    const rel = toRelPath(`${folder}/file.pdf`);
    expect(rel.ok).toBe(true);
    if (!rel.ok) return;
    expect(ids.has(inferCategory(gloveboxConfig.categories, rel.value))).toBe(true);
  });

  it('maps an unknown folder to uncategorised', () => {
    const rel = toRelPath('Random/file.pdf');
    if (!rel.ok) throw new Error('bad path');
    expect(inferCategory(gloveboxConfig.categories, rel.value)).toBe('uncategorised');
  });
});
