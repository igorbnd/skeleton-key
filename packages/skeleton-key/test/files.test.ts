import { describe, expect, it } from 'vitest';
import { classifyFile, sanitizeFileName, uniqueName } from '../src/core/files';

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => bytes(...[...s].map((c) => c.charCodeAt(0)));

describe('classifyFile', () => {
  it('detects signatures regardless of extension', () => {
    expect(classifyFile('a.bin', ascii('%PDF-1.7'))).toBe('pdf');
    expect(classifyFile('a.bin', bytes(0x89, 0x50, 0x4e, 0x47))).toBe('image');
    expect(classifyFile('a.bin', bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image');
    expect(classifyFile('a.bin', ascii('GIF89a'))).toBe('image');
    expect(classifyFile('a.bin', ascii('RIFF\0\0\0\0WEBPVP8 '))).toBe('image');
    expect(classifyFile('photo.jpg', ascii('\0\0\0\x18ftypheic....'))).toBe('heic');
    expect(classifyFile('x', ascii('\0\0\0\x18ftypmif1....'))).toBe('heic');
  });
  it('falls back to the extension', () => {
    expect(classifyFile('A.PDF', bytes())).toBe('pdf');
    expect(classifyFile('a.jpeg', bytes())).toBe('image');
    expect(classifyFile('a.md', bytes())).toBe('text');
    expect(classifyFile('a.eml', bytes())).toBe('other');
    expect(classifyFile('noext', bytes(1))).toBe('other');
  });
});

describe('sanitizeFileName', () => {
  it('replaces forbidden characters and removes controls', () => {
    expect(sanitizeFileName('a<b>:c"/d\\e|f?g*.pdf')).toBe('a_b__c__d_e_f_g_.pdf');
    expect(sanitizeFileName('a\u0000b.txt')).toBe('ab.txt');
  });
  it('trims trailing dots and spaces', () => expect(sanitizeFileName('name. . ')).toBe('name'));
  it('prefixes reserved names, with or without extension', () => {
    expect(sanitizeFileName('con.txt')).toBe('_con.txt');
    expect(sanitizeFileName('NUL')).toBe('_NUL');
    expect(sanitizeFileName('com1.tar.gz')).toBe('_com1.tar.gz');
    expect(sanitizeFileName('console.txt')).toBe('console.txt');
  });
  it('uses the stem "file" when empty', () => {
    expect(sanitizeFileName('')).toBe('file');
    expect(sanitizeFileName('...')).toBe('file');
  });
  it('truncates the stem on a code point boundary and keeps the extension', () => {
    const out = sanitizeFileName('😀'.repeat(100) + '.pdf');
    expect(new TextEncoder().encode(out).length).toBeLessThanOrEqual(255);
    expect(out.endsWith('.pdf')).toBe(true);
    expect(out).not.toContain('\ufffd');
  });
  it('keeps Cyrillic names', () => expect(sanitizeFileName('паспорт.pdf')).toBe('паспорт.pdf'));
});

describe('uniqueName', () => {
  it('returns the name when free', () => expect(uniqueName('a.pdf', ['b.pdf'])).toBe('a.pdf'));
  it('adds (2), (3) before the extension in order', () => {
    expect(uniqueName('letter.pdf', ['letter.pdf'])).toBe('letter (2).pdf');
    expect(uniqueName('letter.pdf', ['letter.pdf', 'letter (2).pdf'])).toBe('letter (3).pdf');
  });
  it('compares case-insensitively', () => expect(uniqueName('A.pdf', ['a.PDF'])).toBe('A (2).pdf'));
  it('compares after NFC', () => expect(uniqueName('\u00e9.txt', ['e\u0301.txt'])).toBe('\u00e9 (2).txt'));
});
