import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { categoriesFor, defineApp, inferCategory, toRelPath } from '@skeleton-key/kit/core';
import type { AppConfig } from '@skeleton-key/kit/core';
import { openImmiConfig } from './config';
import en from './locales/en.json';

// Requirements 3.5, 3.6, 3.7, 4.8, 4.9, 5.4, 5.5.
type Mutable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer U)[] ? U[] : T[K] };
const clone = (): Mutable<AppConfig> => structuredClone(openImmiConfig) as Mutable<AppConfig>;
const thrownBy = (config: Mutable<AppConfig>): string => {
  try {
    defineApp(config);
  } catch (e) {
    return (e as Error).message;
  }
  return '';
};

describe('openImmiConfig validation', () => {
  it('passes defineApp', () => {
    expect(() => defineApp(openImmiConfig)).not.toThrow();
  });

  it('rejects a duplicate category id', () => {
    const c = clone();
    c.categories.push({ ...c.categories[0]! });
    expect(thrownBy(c)).toContain('DUPLICATE_ID');
  });

  it('rejects a dataDir without the underscore prefix', () => {
    const c = clone();
    (c as { dataDir: string }).dataDir = 'openimmi';
    expect(thrownBy(c)).toContain('INVALID_DATA_DIR');
  });

  it.each(['http://www.gov.uk/x', 'javascript:alert(1)'])('rejects officialLink %s', (link) => {
    const c = clone();
    const i = c.dateKinds.findIndex((k) => k.officialLink);
    c.dateKinds[i] = { ...c.dateKinds[i]!, officialLink: link };
    expect(thrownBy(c)).toContain('INVALID_CONFIG');
  });

  it('rejects an unknown member type', () => {
    const c = clone();
    c.categories[0] = { ...c.categories[0]!, memberTypes: ['robot'] };
    expect(thrownBy(c)).toContain('UNKNOWN_MEMBER_TYPE');
  });
});

describe('openImmiConfig categories', () => {
  const template = openImmiConfig.folderTemplates[0]!;
  const ids = new Set(openImmiConfig.categories.map((c) => c.id));

  it.each(template.folders)('folder %s infers a category defined in the config', (folder) => {
    const rel = toRelPath(`${folder}/file.pdf`);
    expect(rel.ok).toBe(true);
    if (!rel.ok) return;
    const id = inferCategory(openImmiConfig.categories, rel.value);
    expect(ids.has(id)).toBe(true);
  });

  it('offers pet categories to pets only', () => {
    const pet = categoriesFor(openImmiConfig, 'pet').map((c) => c.id);
    const person = categoriesFor(openImmiConfig, 'person').map((c) => c.id);
    const petOnly = openImmiConfig.categories.filter((c) => c.id.startsWith('pet-')).map((c) => c.id);
    expect(petOnly.length).toBeGreaterThan(0);
    for (const id of petOnly) {
      expect(pet).toContain(id);
      expect(person).not.toContain(id);
    }
    expect(pet).not.toContain('identity');
    expect(pet).toContain('other');
    expect(person).toContain('other');
  });
});

describe('official notes', () => {
  const md = readFileSync(new URL('../../../planning/research/pet-travel-gb.md', import.meta.url), 'utf8');
  const quoted = new Map<string, string>();
  for (const m of md.matchAll(/^\|\s*`([a-z-]+)`\s*\|[^|]*\|\s*"([^"]+)"\s*\|\s*$/gm)) {
    quoted.set(m[1]!, m[2]!);
  }
  const messages = en as Record<string, string>;
  const noteOf = (id: string): string => {
    const key = openImmiConfig.dateKinds.find((k) => k.id === id)?.officialNote;
    return messages[key ?? ''] ?? '';
  };

  it('reads the quoted rows from the research file', () => {
    expect([...quoted.keys()].sort()).toEqual([
      'ahc-return-by', 'blood-test-sample', 'health-certificate-issued', 'rabies-booster-due', 'tapeworm-treatment',
    ]);
  });

  it.each(['health-certificate-issued', 'ahc-return-by', 'tapeworm-treatment', 'blood-test-sample'])(
    '%s note equals the quoted row',
    (id) => {
      expect(noteOf(id)).toBe(quoted.get(id));
    },
  );

  it('rabies-booster-due note is the required sentence', () => {
    expect(noteOf('rabies-booster-due')).toBe(
      'A missed booster can mean restarting vaccination and blood tests. Check the official guidance.',
    );
    expect(noteOf('rabies-booster-due')).toBe(quoted.get('rabies-booster-due'));
  });
});
