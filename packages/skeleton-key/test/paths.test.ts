import { describe, expect, it } from 'vitest';
import { inferCategory, toRelPath } from '../src/core/paths';
import type { RelPath } from '../src/core/paths';

const value = (s: string): string | null => {
  const r = toRelPath(s);
  return r.ok ? r.value : null;
};

describe('toRelPath', () => {
  it('strips a leading slash', () => expect(value('/a/b')).toBe('a/b'));
  it('collapses empty segments', () => expect(value('a//b')).toBe('a/b'));
  it('drops dot segments', () => expect(value('./a')).toBe('a'));
  it('converts backslashes', () => expect(value('a\\b')).toBe('a/b'));
  it('rejects parent segments', () => {
    expect(toRelPath('../a')).toEqual({ ok: false, error: { code: 'INVALID_PATH' } });
    expect(toRelPath('a/../b').ok).toBe(false);
  });
  it('rejects control characters', () => expect(toRelPath('a\u0000b').ok).toBe(false));
  it('rejects an empty result', () => {
    expect(toRelPath('').ok).toBe(false);
    expect(toRelPath('/./').ok).toBe(false);
  });
  it('normalises to NFC', () => expect(value('e\u0301')).toBe('\u00e9'));
});

describe('inferCategory', () => {
  const cats = [
    { id: 'one', folderAliases: ['01 Alpha', 'Shared'] },
    { id: 'two', folderAliases: ['shared'] },
  ];
  const p = (s: string): RelPath => s as RelPath;
  it('matches a number-prefixed folder alias', () => expect(inferCategory(cats, p('01 Alpha/x.pdf'))).toBe('one'));
  it('matches without the number prefix, case-insensitively', () => expect(inferCategory(cats, p('alpha/x.pdf'))).toBe('one'));
  it('returns uncategorised for a single segment', () => expect(inferCategory(cats, p('Alpha'))).toBe('uncategorised'));
  it('returns uncategorised for an unknown folder', () => expect(inferCategory(cats, p('zzz/x'))).toBe('uncategorised'));
  it('first category wins on an alias clash', () => expect(inferCategory(cats, p('shared/x'))).toBe('one'));
});
