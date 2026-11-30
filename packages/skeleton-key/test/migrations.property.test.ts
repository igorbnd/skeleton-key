import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { migrate } from '../src/core/migrations';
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
