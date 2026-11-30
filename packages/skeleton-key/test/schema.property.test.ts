import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseVault, serializeVault } from '../src/core/schema';
import type { Vault } from '../src/core/schema';
import { numRuns, vault } from './arbitraries';

const asText = (v: unknown): string => JSON.stringify(v);

describe('schema properties', () => {
  // Feature: skeleton-key-core, Property 1: Serialisation round trip
  // **Validates: Requirements 2.12**
  it('core-P1 schema: serialisation round trip', () => {
    fc.assert(
      fc.property(vault(), (v) => {
        const r = parseVault(serializeVault(v));
        expect(r.ok).toBe(true);
        if (r.ok) expect(r.value).toEqual(v);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 2: parseVault never throws
  // **Validates: Requirements 2.1, 2.2, 2.3**
  it('core-P2 schema: parseVault never throws', () => {
    const mutated = vault().chain((v) => {
      const text = serializeVault(v);
      return fc.oneof(
        fc.nat({ max: text.length }).map((n) => text.slice(0, n)),
        fc.tuple(fc.nat({ max: Math.max(0, text.length - 1) }), fc.string({ maxLength: 3 })).map(([i, s]) => text.slice(0, i) + s + text.slice(i + 1)),
      );
    });
    const wrongShape = fc.oneof(
      fc.json(),
      fc.anything().map((a) => {
        try {
          return JSON.stringify(a) ?? 'undefined';
        } catch {
          return 'null';
        }
      }),
      fc.constantFrom('[]', 'null', '{"schemaVersion":"1"}', '{"schemaVersion":-1}', '{"__proto__":{}}', '{"documents":[null]}'),
    );
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: 'binary', maxLength: 60 }), mutated, wrongShape), (text) => {
        const r = parseVault(text);
        expect(typeof r.ok).toBe('boolean');
        if (!r.ok) expect(typeof r.error.code).toBe('string');
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 3: Serialisation is byte-stable
  // **Validates: Requirements 2.13**
  it('core-P3 schema: serialisation is byte-stable', () => {
    fc.assert(
      fc.property(vault(), (v) => {
        const once = serializeVault(v);
        expect(once.endsWith('\n')).toBe(true);
        const back = parseVault(once);
        expect(back.ok).toBe(true);
        if (back.ok) expect(serializeVault(back.value)).toBe(once);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 4: Duplicate identifiers are rejected
  // **Validates: Requirements 2.5**
  it('core-P4 schema: duplicate identifiers are rejected', () => {
    const collections = ['members', 'documents', 'dates'] as const;
    fc.assert(
      fc.property(
        vault({ maxMembers: 3 }),
        fc.constantFrom(...collections),
        (v, key) => {
          const copy = structuredClone(v);
          if (copy[key].length === 0) return;
          const list = copy[key] as { id: string }[];
          const dup = structuredClone(list[0]!);
          if (key === 'documents') {
            (dup as unknown as Vault['documents'][number]).files = [
              { path: 'zz/unique-dup' as never, fingerprint: { name: 'n', size: 1, lastModified: 1 }, status: 'linked' },
            ];
          }
          list.push(dup);
          const r = parseVault(asText(copy));
          expect(r).toEqual({ ok: false, error: { code: 'DUPLICATE_ID', pointer: `/${key}/${list.length - 1}/id` } });
        },
      ),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 5: Duplicate paths are rejected
  // **Validates: Requirements 2.6**
  it('core-P5 schema: duplicate paths are rejected', () => {
    fc.assert(
      fc.property(vault(), (v) => {
        const copy = structuredClone(v);
        if (copy.documents.length === 0) return;
        const path = copy.documents[0]!.files[0]!.path;
        copy.documents.push({
          ...structuredClone(copy.documents[0]!),
          id: 'dup-doc-id',
          files: [{ path, fingerprint: { name: 'n', size: 1, lastModified: 1 }, status: 'linked' }],
        });
        const r = parseVault(asText(copy));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe('DUPLICATE_PATH');
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 6: Dangling member references are rejected
  // **Validates: Requirements 2.8**
  it('core-P6 schema: dangling member references are rejected', () => {
    fc.assert(
      fc.property(vault(), fc.constantFrom('documents', 'dates'), (v, key) => {
        const copy = structuredClone(v);
        if (copy[key].length === 0) return;
        (copy[key][0] as { memberIds: string[] }).memberIds.push('no-such-member');
        const r = parseVault(asText(copy));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe('MEMBER_NOT_FOUND');
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 7: Unknown category and date-kind identifiers are accepted at parse time
  // **Validates: Requirements 2.9**
  it('core-P7 schema: unknown category and kind identifiers are accepted', () => {
    fc.assert(
      fc.property(vault(), fc.string({ maxLength: 10 }), (v, id) => {
        const copy = structuredClone(v);
        for (const d of copy.documents) d.category = id;
        for (const e of copy.dates) e.kind = id;
        expect(parseVault(asText(copy)).ok).toBe(true);
      }),
      { numRuns },
    );
  });
});
