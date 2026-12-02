import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { findBoundaryViolation } from '../src/ui/boundary-phrases';
import { GUIDE_SECTIONS, referencedKeys, referencedPluralKeys } from '../src/ui/screens/guide/model';
import { serializeVault } from '../src/core';
import {
  DATE_KEY_DOCS,
  DOCUMENT_KEY_DOCS,
  DOC_FILE_KEY_DOCS,
  MEMBER_KEY_DOCS,
  SETTINGS_KEY_DOCS,
  VAULT_INFO_KEY_DOCS,
  VAULT_KEY_DOCS,
  buildExampleVault,
} from '../src/ui/screens/guide/example-vault';
import { fixtureConfig } from './fixtures/config';

interface Parsed {
  vault: object;
  members: object[];
  documents: { files: object[] }[];
  dates: object[];
  settings: object;
}
const keys = (o: object): string[] => Object.keys(o).sort();
const labels = { vaultName: 'a', member: 'b', documentTitle: 'c', fileLabel: 'd', dateTitle: 'e', note: 'f' };

describe('guide key documentation records', () => {
  it('ui-P68 guide-i18n: records match the runtime keys of a serialised example', () => {
    // Feature: folder-guide, Property 3: drift guard (record half)
    const v = JSON.parse(serializeVault(buildExampleVault(fixtureConfig, labels))) as Parsed;
    expect(keys(v as object)).toEqual(keys(VAULT_KEY_DOCS));
    expect(keys(v.vault)).toEqual(keys(VAULT_INFO_KEY_DOCS));
    expect(keys(v.members[0] as object)).toEqual(keys(MEMBER_KEY_DOCS));
    expect(keys(v.documents[0] as object)).toEqual(keys(DOCUMENT_KEY_DOCS));
    expect(keys(v.documents[0]?.files[0] as object)).toEqual(keys(DOC_FILE_KEY_DOCS));
    expect(keys(v.dates[0] as object)).toEqual(keys(DATE_KEY_DOCS));
    expect(keys(v.settings)).toEqual(keys(SETTINGS_KEY_DOCS));
  });
});

const enM: Record<string, string> = en;
const ukM: Record<string, string> = uk;
const placeholders = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string))].sort();
const SLOTS = new Set(['dataDir', 'configId', 'n', 'host']);
const guideKeys = (m: Record<string, string>): string[] =>
  Object.keys(m).filter((k) => k.startsWith('ui.guide.') || k.startsWith('ui.welcome.start.') || k === 'ui.privacy.guideLink');
const NAMES = ['Google Drive', 'OneDrive', 'iCloud Drive', 'Dropbox'];
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe('guide copy', () => {
  it('ui-P68 guide-i18n: keys, slots and plurals complete in en and uk', () => {
    // Feature: folder-guide, Property 3: every key the guide references exists in en and uk with matching slots
    const plain = referencedKeys();
    for (const k of plain) {
      expect(enM[k], `en ${k}`).toBeTypeOf('string');
      expect(ukM[k], `uk ${k}`).toBeTypeOf('string');
      expect(placeholders(ukM[k] as string), `slots of ${k}`).toEqual(placeholders(enM[k] as string));
      for (const slot of placeholders(enM[k] as string)) expect(SLOTS.has(slot), `${k} slot ${slot}`).toBe(true);
    }
    for (const base of referencedPluralKeys()) {
      for (const c of ['one', 'other']) expect(enM[`${base}.${c}`], `en ${base}.${c}`).toBeTypeOf('string');
      for (const c of ['one', 'few', 'many', 'other']) expect(ukM[`${base}.${c}`], `uk ${base}.${c}`).toBeTypeOf('string');
      for (const c of ['one', 'other']) expect(placeholders(enM[`${base}.${c}`] as string)).toEqual(['n']);
    }
    // Declared slots of a block are exactly the slots its text uses.
    for (const section of GUIDE_SECTIONS) {
      for (const block of section.blocks) {
        if (block.kind === 'text' || block.kind === 'note') {
          expect(placeholders(enM[block.key] as string), block.key).toEqual([...(block.slots ?? [])].sort());
        }
        if (block.kind === 'list') {
          for (const item of block.items) expect(placeholders(enM[item.key] as string), item.key).toEqual([...(item.slots ?? [])].sort());
        }
      }
    }
    // Every guide key in the catalogue is reachable from the model, so none is orphaned.
    const used = new Set<string>([...plain, ...referencedPluralKeys().flatMap((b) => ['one', 'few', 'many', 'other'].map((c) => `${b}.${c}`))]);
    const fieldKeys = (k: string): boolean => k.startsWith('ui.guide.fields.') || k.startsWith('ui.guide.example.');
    for (const k of guideKeys(enM)) expect(used.has(k) || fieldKeys(k) || k.startsWith('ui.welcome.start.') || k === 'ui.privacy.guideLink', `orphan ${k}`).toBe(true);
  });

  it('product names appear only in ui.guide.cloud.* and in no kit source file', () => {
    for (const [lang, m] of [['en', enM], ['uk', ukM]] as const) {
      for (const [k, v] of Object.entries(m)) {
        const has = NAMES.some((n) => v.includes(n));
        expect(has === k.startsWith('ui.guide.cloud.') || !has, `${lang} ${k}`).toBe(true);
      }
    }
    for (const file of walk(join(__dirname, '../src')).filter((f) => /\.(ts|tsx|css)$/.test(f))) {
      const text = readFileSync(file, 'utf8');
      for (const n of NAMES) expect(text.includes(n), `${file} ${n}`).toBe(false);
      expect(/github\.com/i.test(text), `${file} github`).toBe(false);
    }
  });

  it('cloud and source copy states facts only; source copy does not invite contributions', () => {
    const roadmap = [/coming soon/i, /planned/i, /roadmap/i, /will support/i, /will be/i, /незабаром/i, /заплановано/i, /дорожн\S* карт/i, /буде підтримуват/i];
    const invite = [/contribut/i, /welcome/i, /fork/i, /pull request/i, /issue/i, /долуч/i, /запрошу/i, /внесок/i];
    for (const m of [enM, ukM]) {
      for (const [k, v] of Object.entries(m)) {
        if (k.startsWith('ui.guide.cloud.') || k.startsWith('ui.guide.source.')) for (const re of roadmap) expect(re.test(v), `${k} ${re}`).toBe(false);
        if (k.startsWith('ui.guide.source.')) for (const re of invite) expect(re.test(v), `${k} ${re}`).toBe(false);
        if (k.startsWith('ui.guide.cloud.')) for (const re of [/tested/i, /supported/i, /certified/i, /перевіре/i, /сертифік/i]) expect(re.test(v), `${k} ${re}`).toBe(false);
      }
    }
  });

  it('no boundary phrases in any guide or start-block string', () => {
    for (const m of [enM, ukM]) for (const k of guideKeys(m)) expect(findBoundaryViolation(m[k] as string), k).toBeUndefined();
  });
});
