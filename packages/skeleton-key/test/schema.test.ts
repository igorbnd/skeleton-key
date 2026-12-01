import { describe, expect, it } from 'vitest';
import { parseVault, serializeVault } from '../src/core/schema';

const base = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  schemaVersion: 1,
  app: 'a',
  vault: { id: 'v', name: 'n', createdAt: '2026-01-01T00:00:00Z' },
  members: [{ id: 'm1', type: 't', displayName: 'N', color: 'c' }],
  documents: [
    {
      id: 'd1',
      files: [{ path: 'x/a.pdf', fingerprint: { name: 'a.pdf', size: 1, lastModified: 2 }, status: 'linked' }],
      reviewed: true,
      title: 'T',
      category: 'c',
      memberIds: ['m1'],
    },
  ],
  dates: [],
  ...over,
});
const parse = (v: unknown) => parseVault(JSON.stringify(v));

describe('parseVault error codes', () => {
  it('INVALID_JSON', () => expect(parseVault('{nope')).toEqual({ ok: false, error: { code: 'INVALID_JSON' } }));
  it('INVALID_SCHEMA with a pointer for a bad date', () => {
    const v = base();
    (v['documents'] as { expiresOn?: string }[])[0]!.expiresOn = '2026-02-30';
    expect(parse(v)).toEqual({ ok: false, error: { code: 'INVALID_SCHEMA', pointer: '/documents/0/expiresOn' } });
  });
  it('INVALID_SCHEMA for a document with zero files', () => {
    const v = base();
    (v['documents'] as { files: unknown[] }[])[0]!.files = [];
    expect(parse(v)).toEqual({ ok: false, error: { code: 'INVALID_SCHEMA', pointer: '/documents/0/files' } });
  });
  it('INVALID_SCHEMA for a non-object', () => {
    expect(parseVault('[]').ok).toBe(false);
    expect(parseVault('null')).toMatchObject({ ok: false, error: { code: 'INVALID_SCHEMA' } });
  });
  it('UNSUPPORTED_VERSION leaves input untouched and reports a code only', () => {
    expect(parse(base({ schemaVersion: 99 }))).toEqual({
      ok: false,
      error: { code: 'UNSUPPORTED_VERSION', pointer: '/schemaVersion' },
    });
  });
  it('INVALID_PATH for a path that does not round-trip', () => {
    const v = base();
    (v['documents'] as { files: { path: string }[] }[])[0]!.files[0]!.path = '../etc';
    expect(parse(v)).toEqual({ ok: false, error: { code: 'INVALID_PATH', pointer: '/documents/0/files/0/path' } });
  });
  it('MEMBER_NOT_FOUND with a pointer', () => {
    const v = base();
    (v['documents'] as { memberIds: string[] }[])[0]!.memberIds = ['m1', 'zz'];
    expect(parse(v)).toEqual({ ok: false, error: { code: 'MEMBER_NOT_FOUND', pointer: '/documents/0/memberIds/1' } });
  });
  it('errors never contain input values', () => {
    const v = base();
    (v['documents'] as { files: { path: string }[] }[])[0]!.files[0]!.path = '../secret-name';
    expect(JSON.stringify(parse(v))).not.toContain('secret-name');
  });
});

describe('parseVault defaults and migration', () => {
  it('applies defaults', () => {
    const r = parse(base());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.documents[0]).toMatchObject({ tags: [], notes: '', fields: {} });
    expect(r.value.members[0]!.fields).toEqual({});
    expect(r.value.settings).toEqual({});
  });
  it('parses a v0 text through migrate', () => {
    const r = parse({
      app: 'a',
      vault: { id: 'v', name: 'n', createdAt: '2026-01-01T00:00:00Z' },
      members: [],
      documents: [
        {
          id: 'd1',
          path: 'x/a.pdf',
          fingerprint: { name: 'a.pdf', size: 1, lastModified: 2 },
          status: 'linked',
          reviewed: false,
          title: 'T',
          category: 'c',
          memberIds: [],
          expires: '2030-01-01',
        },
      ],
      dates: [],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.schemaVersion).toBe(1);
    expect(r.value.documents[0]!.files).toHaveLength(1);
    expect(r.value.documents[0]!.expiresOn).toBe('2030-01-01');
  });
});

describe('serializeVault', () => {
  it('uses fixed key order, 2-space indent and a trailing newline', () => {
    const r = parse(base());
    if (!r.ok) throw new Error('parse failed');
    const text = serializeVault(r.value);
    expect(text.startsWith('{\n  "schemaVersion": 1,\n  "app": "a",\n  "vault"')).toBe(true);
    expect(text.endsWith('}\n')).toBe(true);
  });
});

describe('news settings fields (news-feed 13.2)', () => {
  it('a vault without the new fields parses and serialises without adding them', () => {
    const r = parse(base({ settings: { locale: 'en' } }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.settings.newsCountry).toBeUndefined();
    expect(r.value.settings.newsSuggestionDisabled).toBeUndefined();
    const text = serializeVault(r.value);
    expect(text).not.toContain('newsCountry');
    expect(text).not.toContain('newsSuggestionDisabled');
    const again = parseVault(text);
    expect(again.ok && serializeVault(again.value)).toBe(text);
  });
  it('accepts a valid newsCountry and newsSuggestionDisabled and round-trips them', () => {
    const r = parse(base({ settings: { newsCountry: 'GB', newsSuggestionDisabled: true } }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const again = parseVault(serializeVault(r.value));
    expect(again.ok && again.value.settings).toEqual({ newsCountry: 'GB', newsSuggestionDisabled: true });
  });
  it.each(['gb', 'GBR', 'G', '', 'G1'])('rejects bad newsCountry %j', (bad) => {
    expect(parse(base({ settings: { newsCountry: bad } }))).toEqual({
      ok: false,
      error: { code: 'INVALID_SCHEMA', pointer: '/settings/newsCountry' },
    });
  });
});
