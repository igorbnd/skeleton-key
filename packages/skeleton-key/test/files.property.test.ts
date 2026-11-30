import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { classifyFile, sanitizeFileName, uniqueName } from '../src/core/files';
import { numRuns, unicodeStressString } from './arbitraries';

const bytes = (n = 40) => fc.uint8Array({ maxLength: n });
const anyName = fc.oneof(
  fc.string({ maxLength: 30 }),
  fc.string({ unit: fc.constantFrom('a', 'b', '.', ' ', '/', '\\', ':', '?', '\u0000', '\u0007', 'é', 'й'), maxLength: 30 }),
  unicodeStressString,
  fc.string({ unit: 'binary', maxLength: 40 }),
  fc.string({ unit: fc.constantFrom('x', '😀', 'я', '.'), minLength: 100, maxLength: 400 }),
  fc.constantFrom('con', 'CON.txt', 'nul.tar.gz', 'com1', 'LPT9 .pdf', '..', '.', ' ', 'a.', 'a..', '.hidden'),
);
const utf8 = (s: string) => new TextEncoder().encode(s).length;
const FORBIDDEN = /[<>:"/\\|?*]/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

describe('files properties', () => {
  // Feature: skeleton-key-core, Property 39: classifyFile always returns a valid kind, deterministically, without throwing
  // **Validates: Requirements 11.3**
  it('core-P39 files: classifyFile is total and deterministic', () => {
    fc.assert(
      fc.property(anyName, bytes(), (name, b) => {
        const a = classifyFile(name, b);
        expect(['pdf', 'image', 'heic', 'text', 'other']).toContain(a);
        expect(classifyFile(name, b)).toBe(a);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 40: HEIC is recognised by signature regardless of extension
  // **Validates: Requirements 11.1**
  it('core-P40 files: HEIC is recognised by signature regardless of extension', () => {
    const brand = fc.constantFrom('ftypheic', 'ftypheix', 'ftypmif1', 'ftypmsf1');
    fc.assert(
      fc.property(anyName, brand, fc.uint8Array({ minLength: 4, maxLength: 4 }), bytes(10), (name, b, head, tail) => {
        const data = new Uint8Array([...head, ...[...b].map((c) => c.charCodeAt(0)), ...tail]);
        expect(classifyFile(name, data)).toBe('heic');
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 41: sanitizeFileName output is always valid everywhere
  // **Validates: Requirements 11.6**
  it('core-P41 files: sanitizeFileName output is valid everywhere', () => {
    fc.assert(
      fc.property(anyName, (name) => {
        const out = sanitizeFileName(name);
        expect(out.length).toBeGreaterThan(0);
        expect(utf8(out)).toBeLessThanOrEqual(255);
        expect(FORBIDDEN.test(out)).toBe(false);
        expect(CONTROL.test(out)).toBe(false);
        expect(/[. ]$/.test(out)).toBe(false);
        expect(RESERVED.test((out.split('.')[0] ?? '').trimEnd())).toBe(false);
        expect(out).toBe(out.normalize('NFC'));
      }),
      { numRuns },
    );
    // A plain extension is kept. A stem that ends in a dot or space makes the split ambiguous, so the whole name stays the stem.
    fc.assert(
      fc.property(anyName, fc.stringMatching(/^[a-z0-9]{1,8}$/), (stem, ext) => {
        // eslint-disable-next-line no-control-regex
        fc.pre(!/[\u0000-\u001f\u007f. ]$/.test(stem.normalize('NFC')));
        expect(sanitizeFileName(`${stem}.${ext}`).endsWith(`.${ext}`)).toBe(true);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 42: sanitizeFileName is idempotent
  // **Validates: Requirements 11.7**
  it('core-P42 files: sanitizeFileName is idempotent', () => {
    fc.assert(
      fc.property(anyName, (name) => {
        const once = sanitizeFileName(name);
        expect(sanitizeFileName(once)).toBe(once);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 43: uniqueName always avoids a collision, deterministically
  // **Validates: Requirements 11.9**
  it('core-P43 files: uniqueName avoids every existing name, deterministically', () => {
    const fold = (s: string) => s.normalize('NFC').toLowerCase();
    const base = fc.stringMatching(/^[a-zA-Z]{1,4}( \([0-9]\))?(\.[a-z]{1,3})?$/);
    fc.assert(
      fc.property(base, fc.array(base, { maxLength: 8 }), (name, existing) => {
        const out = uniqueName(name, existing);
        expect(existing.map(fold)).not.toContain(fold(out));
        expect(uniqueName(name, existing)).toBe(out);
        if (!existing.map(fold).includes(fold(name))) expect(out).toBe(name);
      }),
      { numRuns },
    );
    // Long names stay within 255 bytes.
    fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom('a', 'я', '😀'), minLength: 120, maxLength: 200 }), (stem) => {
        const name = `${stem}.pdf`;
        const clipped = sanitizeFileName(name);
        const out = uniqueName(clipped, [clipped]);
        expect(out).not.toBe(clipped);
        expect(utf8(out)).toBeLessThanOrEqual(255);
        expect(out.endsWith(' (2).pdf')).toBe(true);
      }),
      { numRuns },
    );
  });
});
