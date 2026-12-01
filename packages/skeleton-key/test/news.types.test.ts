import { describe, expect, it } from 'vitest';
import { foldId, fnv1aHex } from '../src/news/types';
import { toCountryCode } from '../src/news/index';

describe('news toCountryCode', () => {
  it('accepts gb and GB as GB', () => {
    expect(toCountryCode('gb')).toBe('GB');
    expect(toCountryCode('GB')).toBe('GB');
  });
  it.each(['G', 'GBR', 'G1', '', ' G', 'Ü1'])('rejects %j', (raw) => {
    expect(toCountryCode(raw)).toBeNull();
  });
  it('rejects non-strings', () => {
    for (const v of [null, undefined, 42, {}, ['GB']]) expect(toCountryCode(v)).toBeNull();
  });
});

describe('news id fold', () => {
  it('is deterministic and 16 hex characters', () => {
    expect(foldId('https://x.test/a\u0000title')).toBe(foldId('https://x.test/a\u0000title'));
    expect(foldId('a')).toMatch(/^[0-9a-f]{16}$/);
    expect(foldId('a')).not.toBe(foldId('b'));
  });
  it('matches the FNV-1a reference vector', () => {
    expect(fnv1aHex('')).toBe('811c9dc5');
    expect(fnv1aHex('a')).toBe('e40c292c');
  });
});
