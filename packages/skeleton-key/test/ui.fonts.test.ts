import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkgDir = new URL('../node_modules/@fontsource-variable/source-serif-4/', import.meta.url);
const kitCss = readFileSync(new URL('../src/ui/fonts-display.css', import.meta.url), 'utf8');

type Face = { file: string; ranges: Array<[number, number]> };

const parseRanges = (text: string): Array<[number, number]> =>
  text.split(',').map((part) => {
    const [lo = '', hi = lo] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(lo, 16), parseInt(hi.replace(/^U\+/i, ''), 16)];
  });

const parseFaces = (css: string): Face[] =>
  [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
    const body = m[1] ?? '';
    const file = /files\/([^)]+\.woff2)/.exec(body)?.[1] ?? '';
    const range = /unicode-range:\s*([^;]+);/.exec(body)?.[1] ?? '';
    return { file, ranges: parseRanges(range) };
  });

const covers = (face: Face, cp: number): boolean => face.ranges.some(([lo, hi]) => cp >= lo && cp <= hi);

// Cyrillic letters outside the base Russian set: Є І Ї Ґ and lower case є і ї ґ
const EXTENDED_CYRILLIC = [0x0404, 0x0406, 0x0407, 0x0490, 0x0491, 0x0454, 0x0456, 0x0457];

describe('ui fonts: Source Serif 4 Cyrillic subset', () => {
  const subsets = ['cyrillic', 'cyrillic-ext'];
  const styles = ['normal', 'italic'];

  for (const subset of subsets) {
    for (const style of styles) {
      const name = `source-serif-4-${subset}-wght-${style}.woff2`;
      it(`installed package ships ${name} and the kit CSS references it`, () => {
        expect(existsSync(new URL(`files/${name}`, pkgDir))).toBe(true);
        expect(kitCss).toContain(`files/${name}`);
      });
    }
  }

  it('kit font CSS has no remote URL', () => {
    expect(kitCss).not.toMatch(/https?:\/\//i);
    for (const m of kitCss.matchAll(/url\(([^)]+)\)/g)) {
      expect(m[1]).toMatch(/^\.\.?\//);
    }
  });

  it("the package's own unicode-range for the cyrillic subset covers the extended Cyrillic letters", () => {
    for (const css of ['wght.css', 'wght-italic.css']) {
      const faces = parseFaces(readFileSync(new URL(css, pkgDir), 'utf8'));
      const face = faces.find((f) => /-cyrillic-wght-/.test(f.file));
      expect(face, `${css} cyrillic face`).toBeDefined();
      for (const cp of EXTENDED_CYRILLIC) {
        expect(covers(face as Face, cp), `${css} U+${cp.toString(16)}`).toBe(true);
      }
    }
  });

  it('the kit CSS declares the same cyrillic ranges, so the letters are not dropped', () => {
    const faces = parseFaces(kitCss).filter((f) => /-cyrillic-wght-/.test(f.file));
    expect(faces).toHaveLength(2);
    for (const face of faces) {
      for (const cp of EXTENDED_CYRILLIC) expect(covers(face, cp), `U+${cp.toString(16)}`).toBe(true);
    }
  });
});
