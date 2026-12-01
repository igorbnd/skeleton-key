import { describe, expect, it } from 'vitest';
import { filter, normalise } from '../src/news/index';
import type { NewsItem } from '../src/news/index';
import { loadNewsFixture } from './support/news-fixtures';

const item = (id: string, title: string, summary = ''): NewsItem => ({
  id,
  title,
  url: `https://example.test/${id}`,
  publishedAt: '2026-11-01T00:00:00Z',
  source: 's',
  kind: 'news',
  summary,
});
const ids = (items: NewsItem[]) => items.map((i) => i.id);

const items = [
  item('a', 'Alpha news', 'about apples'),
  item('b', 'Beta news', 'about bananas'),
  item('c', 'Gamma', 'apples and bananas'),
];

describe('news filter: rules', () => {
  it('include-only keeps items matching any term, in input order', () => {
    expect(ids(filter(items, { include: ['bananas', 'alpha'] }))).toEqual(['a', 'b', 'c']);
    expect(ids(filter(items, { include: ['bananas'] }))).toEqual(['b', 'c']);
  });

  it('exclude-only drops matching items', () => {
    expect(ids(filter(items, { exclude: ['apples'] }))).toEqual(['b']);
  });

  it('exclude beats include', () => {
    expect(ids(filter(items, { include: ['apples'], exclude: ['bananas'] }))).toEqual(['a']);
  });

  it('empty or absent rule lists keep everything', () => {
    expect(filter(items, {})).toEqual(items);
    expect(filter(items, { include: [], exclude: [] })).toEqual(items);
  });

  it('matches title and summary case-insensitively', () => {
    expect(ids(filter(items, { include: ['GAMMA'] }))).toEqual(['c']);
    expect(ids(filter(items, { include: ['BANANAS'] }))).toEqual(['b', 'c']);
  });

  it('matches across NFC and NFD forms', () => {
    const nfc = 'caf\u00e9';
    const nfd = 'cafe\u0301';
    const list = [item('x', `Menu ${nfd}`), item('y', 'Other')];
    expect(ids(filter(list, { include: [nfc] }))).toEqual(['x']);
    const list2 = [item('x', `Menu ${nfc}`), item('y', 'Other')];
    expect(ids(filter(list2, { include: [nfd] }))).toEqual(['x']);
    expect(ids(filter(list2, { exclude: [nfd] }))).toEqual(['y']);
  });

  it('matches Cyrillic terms case-insensitively', () => {
    const list = [item('u', 'Нові правила ВІЗА', 'для українців'), item('v', 'Погода')];
    expect(ids(filter(list, { include: ['віза'] }))).toEqual(['u']);
    expect(ids(filter(list, { exclude: ['УКРАЇНЦІВ'] }))).toEqual(['v']);
  });

  it('does not mutate the input', () => {
    const copy = [...items];
    filter(items, { include: ['apples'] });
    expect(items).toEqual(copy);
  });
});

describe('news filter: real rules over recorded fixtures', () => {
  const hosts = ['www.gov.uk'];
  const ukviActivityRules = {
    include: ['visa', 'immigration', 'ukraine', 'evisa', 'settlement', 'asylum', 'citizenship', 'immigration rules'],
    exclude: ['register of licensed sponsors'],
  };
  const homeOfficeRules = {
    include: ['migration', 'immigration', 'visa', 'asylum', 'border', 'ukraine'],
  };
  const fold = (s: string) => s.normalize('NFC').toLowerCase();
  const text = (i: NewsItem) => fold(`${i.title} ${i.summary}`);

  it('ukvi-activity: result honours include and exclude', () => {
    const all = normalise(loadNewsFixture('ukvi-activity.atom.xml'), { id: 'ukvi-activity', url: 'https://www.gov.uk/x' }, hosts);
    expect(all.length).toBeGreaterThan(0);
    const kept = filter(all, ukviActivityRules);
    expect(kept.length).toBeLessThanOrEqual(all.length);
    for (const i of kept) {
      expect(ukviActivityRules.include.some((t) => text(i).includes(t))).toBe(true);
      expect(text(i)).not.toContain('register of licensed sponsors');
    }
    for (const i of all.filter((x) => !kept.includes(x))) {
      const matchesInclude = ukviActivityRules.include.some((t) => text(i).includes(t));
      expect(!matchesInclude || text(i).includes('register of licensed sponsors')).toBe(true);
    }
  });

  it('home-office-news: result honours include', () => {
    const all = normalise(loadNewsFixture('home-office-news.atom.xml'), { id: 'home-office-news', url: 'https://www.gov.uk/y' }, hosts);
    expect(all.length).toBeGreaterThan(0);
    const kept = filter(all, homeOfficeRules);
    for (const i of kept) expect(homeOfficeRules.include.some((t) => text(i).includes(t))).toBe(true);
    const dropped = all.filter((x) => !kept.includes(x));
    for (const i of dropped) expect(homeOfficeRules.include.some((t) => text(i).includes(t))).toBe(false);
  });

  it('ukvi-news (no rules) keeps every item', () => {
    const all = normalise(loadNewsFixture('ukvi-news.atom.xml'), { id: 'ukvi-news', url: 'https://www.gov.uk/z' }, hosts);
    expect(filter(all, {})).toEqual(all);
  });
});
