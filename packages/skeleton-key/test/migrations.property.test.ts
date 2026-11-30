import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { migrate } from '../src/core/migrations';
import { parseVault } from '../src/core/schema';
import { isoDate, numRuns, relPathString } from './arbitraries';

const fingerprint = fc.record({
  name: fc.string({ maxLength: 12 }),
  size: fc.nat(),
  lastModified: fc.nat(),
});

const v0Document = fc.record(
  {
    id: fc.string({ minLength: 1, maxLength: 8 }),
    title: fc.string({ maxLength: 20 }),
    path: relPathString,
    fingerprint,
    status: fc.constantFrom('linked', 'missing'),
    expires: isoDate,
  },
  { requiredKeys: ['id', 'path', 'fingerprint', 'status'] },
);

const v1Document = fc.record(
  {
    id: fc.string({ minLength: 1, maxLength: 8 }),
    title: fc.string({ maxLength: 20 }),
    files: fc.array(fc.record({ path: relPathString, fingerprint, status: fc.constantFrom('linked', 'missing') }), {
      maxLength: 3,
    }),
    expiresOn: isoDate,
  },
  { requiredKeys: ['id', 'files'] },
);

/** Version-0 vaults: `schemaVersion` absent or explicitly 0. */
const v0Vault = fc
  .record(
    { app: fc.string({ maxLength: 8 }), documents: fc.array(v0Document, { maxLength: 4 }), schemaVersion: fc.constant(0) },
    { requiredKeys: ['app', 'documents'] },
  );

const v1Vault = fc.record({
  schemaVersion: fc.constant(1),
  app: fc.string({ maxLength: 8 }),
  documents: fc.array(v1Document, { maxLength: 4 }),
});

describe('migrations properties', () => {
  // Feature: skeleton-key-core, Property 9: Migration is idempotent
  // **Validates: Requirements 3.4**
  test('core-P9 migrations: migration is idempotent', () => {
    fc.assert(
      fc.property(fc.oneof(v0Vault, v1Vault), (value) => {
        const once = migrate(value);
        expect(once.ok).toBe(true);
        if (!once.ok) return;
        expect(migrate(once.value)).toEqual(once);
      }),
      { numRuns },
    );
  });
});

describe('migrations properties (validity)', () => {
  // Feature: skeleton-key-core, Property 8: Migration produces a schema-valid, correctly-shaped vault
  // **Validates: Requirements 3.2, 3.7**
  test('core-P8 migrations: migration produces a schema-valid vault', () => {
    const doc = fc.record(
      {
        id: fc.stringMatching(/^d[0-9]{1,3}$/),
        path: fc.stringMatching(/^[a-z0-9]{1,6}\/[a-z0-9]{1,6}$/),
        fingerprint: fc.record({ name: fc.string({ maxLength: 8 }), size: fc.nat({ max: 1e6 }), lastModified: fc.nat({ max: 1e12 }) }),
        status: fc.constantFrom('linked', 'missing'),
        reviewed: fc.boolean(),
        title: fc.string({ maxLength: 10 }),
        category: fc.string({ maxLength: 5 }),
        memberIds: fc.constant([] as string[]),
        expires: isoDate,
      },
      { requiredKeys: ['id', 'path', 'fingerprint', 'status', 'reviewed', 'title', 'category', 'memberIds'] },
    );
    const v0 = fc.record({
      app: fc.string({ maxLength: 6 }),
      vault: fc.constant({ id: 'v', name: 'n', createdAt: '2026-01-01T00:00:00Z' }),
      members: fc.constant([]),
      documents: fc.uniqueArray(doc, { selector: (d) => d.id, maxLength: 4 }).map((ds) => {
        const seen = new Set<string>();
        return ds.filter((d) => !seen.has(d.path) && seen.add(d.path));
      }),
      dates: fc.constant([]),
    });
    fc.assert(
      fc.property(v0, (input) => {
        const before = JSON.stringify(input);
        const parsed = parseVault(JSON.stringify(input));
        expect(parsed.ok).toBe(true);
        expect(JSON.stringify(input)).toBe(before);
        if (!parsed.ok) return;
        expect(parsed.value.schemaVersion).toBe(1);
        parsed.value.documents.forEach((d, i) => {
          const src = input.documents[i]!;
          expect(d.files).toEqual([{ path: src.path, fingerprint: src.fingerprint, status: src.status }]);
          expect(d.expiresOn).toBe(src.expires);
        });
      }),
      { numRuns },
    );
  });
});
