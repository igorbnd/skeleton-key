import { describe, expect, it } from 'vitest';
import { defineApp, validateAppConfig } from '../src/core/config';
import type { AppConfig, ConfigError } from '../src/core/config';
import { fixtureConfig } from './fixtures/config';

const errors = (c: AppConfig): ConfigError[] => {
  const r = validateAppConfig(c);
  return r.ok ? [] : r.error;
};
const with_ = (over: Partial<AppConfig>): AppConfig => ({ ...fixtureConfig, ...over });

describe('validateAppConfig', () => {
  it('accepts the fixture and returns it unchanged', () => {
    expect(defineApp(fixtureConfig)).toBe(fixtureConfig);
  });
  it('DUPLICATE_ID', () => {
    const dup = with_({ categories: [fixtureConfig.categories[0]!, fixtureConfig.categories[0]!] });
    expect(errors(dup)).toContainEqual({ code: 'DUPLICATE_ID', pointer: '/categories/1/id' });
  });
  it('INVALID_DATA_DIR', () => {
    expect(errors(with_({ dataDir: '_Bad Dir' as never }))).toEqual([{ code: 'INVALID_DATA_DIR', pointer: '/dataDir' }]);
    expect(errors(with_({ dataDir: 'plain' as never })).map((e) => e.code)).toEqual(['INVALID_DATA_DIR']);
  });
  it('UNKNOWN_MEMBER_TYPE', () => {
    const c = with_({ categories: [{ ...fixtureConfig.categories[0]!, memberTypes: ['nope'] }] });
    expect(errors(c)).toContainEqual({ code: 'UNKNOWN_MEMBER_TYPE', pointer: '/categories/0/memberTypes/0' });
  });
  it('UNKNOWN_CATEGORY for a folder that maps to no category', () => {
    const c = with_({ folderTemplates: [{ id: 't', label: 'l', folders: ['01 Identity', 'Mystery'] }] });
    expect(errors(c)).toEqual([{ code: 'UNKNOWN_CATEGORY', pointer: '/folderTemplates/0/folders/1' }]);
  });
  it('INVALID_CONFIG for negative lead days, a non-https link and a bad country', () => {
    const c = with_({
      dateKinds: [{ id: 'k', label: 'l', defaultLeadDays: -1, officialLink: 'http://example.invalid' }],
      news: { defaultCountry: 'gb', sources: 's' },
    });
    expect(errors(c)).toEqual([
      { code: 'INVALID_CONFIG', pointer: '/dateKinds/0/defaultLeadDays' },
      { code: 'INVALID_CONFIG', pointer: '/dateKinds/0/officialLink' },
      { code: 'INVALID_CONFIG', pointer: '/news/defaultCountry' },
    ]);
    expect(errors(with_({ dateKinds: [{ id: 'k', label: 'l', defaultLeadDays: 1.5 }] }))).toHaveLength(1);
  });
  it('returns several errors together', () => {
    const c = with_({ dataDir: 'x' as never, news: { defaultCountry: 'x', sources: '' } });
    expect(errors(c).map((e) => e.code)).toEqual(['INVALID_DATA_DIR', 'INVALID_CONFIG']);
  });
  describe('tagline', () => {
    it('is optional: absent is accepted', () => {
      expect(fixtureConfig.tagline).toBeUndefined();
      expect(errors(fixtureConfig)).toEqual([]);
    });
    it('is accepted when the key exists in every locale', () => {
      const locales = { en: { tag: 'A line' }, uk: { tag: 'Рядок' } };
      expect(errors(with_({ locales, tagline: 'tag' }))).toEqual([]);
    });
    it('reports each locale missing the key', () => {
      const locales = { en: { tag: 'A line' }, uk: {} };
      expect(errors(with_({ locales, tagline: 'tag' }))).toEqual([
        { code: 'INVALID_CONFIG', pointer: '/locales/uk/tag' },
      ]);
    });
  });
  it('defineApp throws a message listing each code and pointer', () => {
    expect(() => defineApp(with_({ dataDir: 'x' as never }))).toThrow(/INVALID_DATA_DIR \/dataDir/);
  });
  it('repositoryUrl: accepts https, rejects other schemes, credentials and whitespace', () => {
    const ok = (u: string): boolean => !errors(with_({ repositoryUrl: u })).some((e) => e.pointer === '/repositoryUrl');
    expect(ok('https://example.test/org/repo')).toBe(true);
    expect(errors(fixtureConfig).some((e) => e.pointer === '/repositoryUrl')).toBe(false);
    for (const bad of ['http://example.test/x', 'javascript:alert(1)', 'data:text/plain,x', 'ftp://example.test', 'https://u:p@example.test/', 'https://', 'https://example.test/ x', ' https://example.test', '']) {
      expect(ok(bad)).toBe(false);
    }
    expect(errors(with_({ repositoryUrl: 'http://x.test' }))).toEqual([{ code: 'INVALID_CONFIG', pointer: '/repositoryUrl' }]);
    expect(() => defineApp(with_({ repositoryUrl: 'http://x.test' }))).toThrow(/INVALID_CONFIG/);
  });
});
