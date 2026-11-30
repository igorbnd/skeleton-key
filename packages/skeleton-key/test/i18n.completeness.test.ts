import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { SESSION_ERROR_CODES, STORAGE_ERROR_CODES } from '../src/storage';
import { UI_ERROR_CODES } from '../src/ui/errors';

const enM: Record<string, string> = en;
const ukM: Record<string, string> = uk;
const PLURAL_SUFFIX = /\.(zero|one|two|few|many|other)$/;

const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string).sort();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('i18n catalogue completeness', () => {
  it('every en key exists in uk, with the same placeholder names', () => {
    for (const [k, v] of Object.entries(enM)) {
      expect(ukM[k], `uk missing ${k}`).toBeTypeOf('string');
      expect(placeholders(ukM[k] as string), `placeholders of ${k}`).toEqual(placeholders(v));
    }
  });

  it('uk has no keys beyond en, except extra plural categories of an en group', () => {
    for (const k of Object.keys(ukM)) {
      if (k in enM) continue;
      expect(PLURAL_SUFFIX.test(k) && `${k.replace(PLURAL_SUFFIX, '')}.other` in enM, `extra uk key ${k}`).toBe(true);
    }
  });

  it('every plural group has one and other in en, and one, few, many, other in uk', () => {
    const bases = new Set(Object.keys(enM).filter((k) => k.endsWith('.other')).map((k) => k.replace(PLURAL_SUFFIX, '')));
    expect(bases.size).toBeGreaterThan(0);
    for (const b of bases) {
      for (const c of ['one', 'other']) expect(enM[`${b}.${c}`], `en ${b}.${c}`).toBeTypeOf('string');
      for (const c of ['one', 'few', 'many', 'other']) expect(ukM[`${b}.${c}`], `uk ${b}.${c}`).toBeTypeOf('string');
    }
  });

  it('every error code and mode reason has a key in both files', () => {
    const keys = [
      ...[...STORAGE_ERROR_CODES, ...SESSION_ERROR_CODES].map((c) => `storage.error.${c}`),
      ...UI_ERROR_CODES.map((c) => `ui.error.${c}`),
      ...['FS_ACCESS', 'FS_ACCESS_BLOCKED', 'NO_FS_ACCESS', 'NO_DIRECTORY_SUPPORT'].map((r) => `platform.mode.${r}`),
      ...['DOCUMENT_NOT_FOUND', 'INVALID_MERGE', 'FILE_NOT_FOUND', 'CANNOT_SPLIT_SINGLE_FILE'].map((c) => `core.error.${c}`),
      'ui.disclaimer', 'ui.notFound.title', 'ui.officialNote.check', 'ui.ics.genericTitle',
      ...['needsPermission', 'wrongApp', 'tooLarge', 'blockedFolder', 'invalidVault', 'open', 'welcome'].map((r) => `ui.session.${r}`),
    ];
    for (const k of keys) {
      expect(enM[k], `en ${k}`).toBeTypeOf('string');
      expect(ukM[k], `uk ${k}`).toBeTypeOf('string');
    }
  });

  it('the disclaimer carries the app name placeholder and no eligibility wording', () => {
    expect(placeholders(enM['ui.disclaimer'] as string)).toEqual(['appName']);
    for (const m of [enM, ukM]) {
      for (const v of Object.values(m)) expect(v).not.toMatch(/you must|you need to|you are eligible|you qualify/i);
    }
  });

  it('every literal t() and tPlural() call site in src resolves', () => {
    const srcDir = join(__dirname, '..', 'src');
    const files = walk(srcDir).filter((f) => /\.tsx?$/.test(f));
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/\bt\(\s*'([\w.]+)'/g)) {
        expect(enM[m[1] as string], `${f}: t('${m[1]}')`).toBeTypeOf('string');
        expect(ukM[m[1] as string], `${f}: t('${m[1]}') in uk`).toBeTypeOf('string');
      }
      for (const m of text.matchAll(/\btPlural\(\s*'([\w.]+)'/g)) {
        expect(enM[`${m[1]}.other`], `${f}: tPlural('${m[1]}')`).toBeTypeOf('string');
        expect(ukM[`${m[1]}.other`], `${f}: tPlural('${m[1]}') in uk`).toBeTypeOf('string');
      }
    }
  });
});
