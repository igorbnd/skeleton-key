import { describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { DEFAULT_MAX_FILES, MAX_BACKUPS } from '../src/storage';
import { nextBackupName, parseBackupName } from '../src/storage/backup-names';
import { isJunkName } from '../src/storage/scan';
import {
  BACKUP_NAME_PATTERN,
  GUIDE_SECTIONS,
  SKIPPED_NAME_PATTERNS,
  categoryRows,
  guideAnchorId,
  guideBackTarget,
  guideParams,
  referencedKeys,
  referencedPluralKeys,
  repositoryLink,
  templateRows,
} from '../src/ui/screens/guide/model';
import { fixtureConfig } from './fixtures/config';

describe('guide model', () => {
  it('ui-P69 guide-model: section ids and anchors are unique and well formed', () => {
    // Feature: folder-guide, Property 4: anchor ids are unique (pure half)
    const ids = GUIDE_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['choose', 'structure', 'contents', 'writes', 'format', 'moves', 'cloud', 'modes', 'boundaries', 'source']);
    const anchors = ids.map(guideAnchorId);
    expect(new Set(anchors).size).toBe(anchors.length);
    for (const a of anchors) {
      expect(a).toMatch(/^sk-guide-[a-z]+$/);
      expect(/^sk-(main|welcome-|priv-)/.test(a)).toBe(false);
    }
  });

  it('ui-P73 guide-model: quoted limits come from the code', () => {
    // Feature: folder-guide, Property 8: quoted limits come from the code
    expect(guideParams(fixtureConfig).maxFiles).toBe(DEFAULT_MAX_FILES);
    expect(guideParams(fixtureConfig).backupCount).toBe(MAX_BACKUPS);
    expect(guideParams(fixtureConfig).dataDir).toBe(fixtureConfig.dataDir);
    for (const { example } of SKIPPED_NAME_PATTERNS) expect(isJunkName(example), example).toBe(true);
    const name = nextBackupName(Date.UTC(2030, 0, 2, 3, 4, 5), []);
    const re = new RegExp('^' + BACKUP_NAME_PATTERN.replace('YYYYMMDDTHHMMSSZ', '\\d{8}T\\d{6}Z').replace(/\./g, '\\.') + '$');
    expect(name).toMatch(re);
    expect(parseBackupName(name as string)).not.toBeNull();
  });

  it('every referenced key exists in en', () => {
    const e: Record<string, string> = en;
    for (const k of referencedKeys()) expect(e[k], k).toBeTypeOf('string');
    for (const k of referencedPluralKeys()) {
      expect(e[`${k}.one`], k).toBeTypeOf('string');
      expect(e[`${k}.other`], k).toBeTypeOf('string');
    }
  });

  it('guideBackTarget', () => {
    expect(guideBackTarget(false)).toEqual({ screen: 'welcome' });
    expect(guideBackTarget(true)).toEqual({ screen: 'dashboard' });
  });

  it('repositoryLink is null when unset or invalid, and gives the host when valid', () => {
    expect(repositoryLink(fixtureConfig)).toBeNull();
    expect(repositoryLink({ ...fixtureConfig, repositoryUrl: 'http://x.test/a' })).toBeNull();
    expect(repositoryLink({ ...fixtureConfig, repositoryUrl: 'https://x.test/a' })).toEqual({ href: 'https://x.test/a', host: 'x.test' });
  });

  it('category and template rows read the config', () => {
    expect(categoryRows(fixtureConfig).length).toBe(fixtureConfig.categories.length);
    expect(templateRows(fixtureConfig).length).toBe(fixtureConfig.folderTemplates.length);
  });
});
