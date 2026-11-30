import { describe, expect, it } from 'vitest';
import { LATEST_SCHEMA_VERSION, migrate } from '../src/core/migrations';

const fp = { name: 'a.pdf', size: 1, lastModified: 2 };
const v0 = {
  app: 'x',
  documents: [{ id: 'd1', path: 'a/a.pdf', fingerprint: fp, status: 'linked', title: 'T', expires: '2030-01-01' }],
};

describe('migrate', () => {
  it('latest version is 1', () => expect(LATEST_SCHEMA_VERSION).toBe(1));

  it('converts v0 documents to v1', () => {
    const r = migrate(v0);
    expect(r).toEqual({
      ok: true,
      value: {
        app: 'x',
        schemaVersion: 1,
        documents: [
          { id: 'd1', title: 'T', expiresOn: '2030-01-01', files: [{ path: 'a/a.pdf', fingerprint: fp, status: 'linked' }] },
        ],
      },
    });
  });

  it('does not mutate input and is idempotent', () => {
    const copy = structuredClone(v0);
    const once = migrate(v0);
    expect(v0).toEqual(copy);
    if (!once.ok) throw new Error('expected ok');
    expect(migrate(once.value)).toEqual(once);
  });

  it('returns v1 values unchanged (same reference)', () => {
    const v1 = { schemaVersion: 1, documents: [] };
    const r = migrate(v1);
    expect(r.ok && r.value === v1).toBe(true);
  });

  it('rejects newer versions without rewriting', () => {
    const v = { schemaVersion: 2, documents: [] };
    expect(migrate(v)).toMatchObject({ ok: false, error: { code: 'UNSUPPORTED_VERSION' } });
    expect(v).toEqual({ schemaVersion: 2, documents: [] });
  });

  it.each([null, 5, 'x', [], { schemaVersion: -1 }, { schemaVersion: 1.5 }, { schemaVersion: '1' }])(
    'rejects invalid input %j',
    (input) => {
      expect(migrate(input)).toMatchObject({ ok: false, error: { code: 'INVALID_SCHEMA' } });
    },
  );
});
