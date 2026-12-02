import { describe, expect, it } from 'vitest';
import { buildCatalogue } from '@skeleton-key/kit/i18n';
import { gloveboxConfig } from './config';
import en from './locales/en.json';
import uk from './locales/uk.json';

// Static, finite check (plain `it` with loops). Validates: Requirements 2.3, 2.4, 2.5.

const enMsgs: Record<string, string> = en;
const ukMsgs: Record<string, string> = uk;

function placeholders(value: string): string[] {
  return [...new Set([...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? ''))].sort();
}

function referencedKeys(): string[] {
  const keys = new Set<string>();
  const add = (k: string | undefined): void => {
    if (k) keys.add(k);
  };
  const c = gloveboxConfig;
  for (const m of c.memberTypes) {
    add(m.label);
    add(m.plural);
    for (const f of m.fields) add(f.label);
  }
  for (const f of c.documentFields) add(f.label);
  for (const cat of c.categories) add(cat.label);
  for (const d of c.dateKinds) {
    add(d.label);
    add(d.officialNote);
    add(d.officialStaleNote);
    add(d.followUp?.label);
  }
  for (const t of c.folderTemplates) {
    add(t.label);
    add(t.disclaimer);
  }
  add(c.tagline);
  return [...keys].sort();
}

describe('app-P62 locales: completeness and parity', () => {
  it.each(['en', 'uk'] as const)('resolves every config-referenced key to a non-empty %s string', (locale) => {
    const missing: string[] = [];
    const cat = buildCatalogue(locale, { en: enMsgs, uk: ukMsgs }, { onMissingKey: (k) => missing.push(k) });
    for (const key of referencedKeys()) {
      const text = cat.t(key as never);
      if (text.trim() === '' || text === key) missing.push(key);
    }
    expect([...new Set(missing)].sort(), `keys missing or empty in the merged ${locale} catalogue`).toEqual([]);
  });

  it('defines every referenced key in the app locale files', () => {
    const missing = referencedKeys().flatMap((k) =>
      (['en', 'uk'] as const).filter((l) => !(l === 'en' ? enMsgs : ukMsgs)[k]?.trim()).map((l) => `${l}:${k}`),
    );
    expect(missing, 'locale:key pairs missing').toEqual([]);
  });

  it('uk.json has exactly the keys of en.json', () => {
    const enKeys = Object.keys(enMsgs);
    const ukKeys = new Set(Object.keys(ukMsgs));
    const missingInUk = enKeys.filter((k) => !ukKeys.has(k)).sort();
    const extraInUk = [...ukKeys].filter((k) => !(k in enMsgs)).sort();
    expect({ missingInUk, extraInUk }).toEqual({ missingInUk: [], extraInUk: [] });
  });

  it('uk.json values are non-empty and keep the same placeholder names', () => {
    const empty: string[] = [];
    const mismatched: string[] = [];
    for (const [key, value] of Object.entries(enMsgs)) {
      const ukValue = ukMsgs[key];
      if (ukValue === undefined) continue;
      if (ukValue.trim() === '') empty.push(key);
      if (placeholders(value).join(',') !== placeholders(ukValue).join(',')) mismatched.push(key);
    }
    expect({ empty, mismatched }).toEqual({ empty: [], mismatched: [] });
  });

  it('defines one/few/many/other in uk.json for every plural group', () => {
    const missing: string[] = [];
    for (const key of Object.keys(enMsgs)) {
      if (!key.endsWith('.other')) continue;
      const base = key.slice(0, -'.other'.length);
      const isGroup = `${base}.one` in enMsgs || ['one', 'few', 'many'].some((f) => `${base}.${f}` in ukMsgs);
      if (!isGroup) continue;
      for (const form of ['one', 'few', 'many', 'other']) {
        const k = `${base}.${form}`;
        if (!ukMsgs[k]?.trim()) missing.push(`uk:${k}`);
      }
    }
    expect(missing.sort(), 'plural forms missing').toEqual([]);
  });
});
