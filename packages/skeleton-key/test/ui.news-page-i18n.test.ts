// ui-P79 news-page copy: new keys complete and boundary-safe (news-page Req 8.1, 8.7, 8.9, 9.1, 9.3, 11.7).
// Feature: news-page, Property 7: new copy is complete, boundary-safe and true
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { findBoundaryViolation } from '../src/ui/boundary-phrases';

const NEW_KEYS = [
  'ui.nav.news',
  'ui.news.card.title',
  'ui.news.card.body',
  'ui.news.card.link',
  'ui.news.card.country',
  'ui.news.back.dashboard',
  'ui.news.back.welcome',
  'ui.privacy.news.link',
] as const;
const REWORDED = ['ui.welcome.footer.privacy', 'ui.privacy.news.text', 'ui.privacy.news.where'] as const;
const E = en as Record<string, string>;
const U = uk as Record<string, string>;
const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string).sort();

describe('ui-P79 news-page copy: new keys complete and boundary-safe', () => {
  it('every new and reworded key exists in en and uk with the same placeholders', () => {
    for (const k of [...NEW_KEYS, ...REWORDED]) {
      expect(typeof E[k], k).toBe('string');
      expect(typeof U[k], k).toBe('string');
      expect(placeholders(E[k] as string), k).toEqual(placeholders(U[k] as string));
    }
    expect(placeholders(E['ui.news.card.country'] as string)).toEqual(['country']);
  });
  it('no boundary violation in either language', () => {
    for (const k of [...NEW_KEYS, ...REWORDED]) {
      expect(findBoundaryViolation(E[k] as string), `en ${k}`).toBeUndefined();
      expect(findBoundaryViolation(U[k] as string), `uk ${k}`).toBeUndefined();
    }
  });
  it('the footer names no headlines; the privacy text names the News page', () => {
    expect(E['ui.welcome.footer.privacy']).not.toMatch(/headline/i);
    expect(U['ui.welcome.footer.privacy']).not.toMatch(/новин|заголов/i);
    expect(E['ui.privacy.news.where']).toContain('News page');
    expect(U['ui.privacy.news.where']).toContain('«Новини»');
    for (const k of REWORDED) expect(`${E[k]}`.match(/headline/i) && /welcome page/i.test(E[k] as string), k).toBeFalsy();
  });
  it('no guide string says where headlines appear; the two settings strings are unchanged', () => {
    for (const [k, v] of Object.entries(E)) {
      if (!k.startsWith('ui.guide.')) continue;
      expect(/news|headline/i.test(v) && /welcome page/i.test(v), k).toBe(false);
    }
    expect(E['ui.guide.fields.settings.newsCountry']).toBe('Country code for news, where the app shows news. Optional.');
    expect(E['ui.guide.fields.settings.newsSuggestionDisabled']).toBeTypeOf('string');
  });
});
