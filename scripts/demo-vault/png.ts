// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- ambient pngjs typing shared by every app script
/// <reference path="./pngjs.d.ts" />
import { PNG } from 'pngjs';

// Glyph and PNG renderer for the specimen watermark. Moved unchanged from the OpenImmi generator.
export const WATERMARK = 'SPECIMEN, NOT A REAL DOCUMENT';

// --- PNG rendering ---------------------------------------------------------

const GLYPHS: Record<string, readonly string[]> = {
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

const SCALE = 2;
const IMG_W = 400;
const IMG_H = 200;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const latin1 = (s: string): Uint8Array => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export const u32 = (n: number): Uint8Array => Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);

/** A flat-colour placeholder with a pixel-drawn watermark band, plus a tEXt chunk carrying the text. */
export function renderPng(tone: number): Uint8Array {
  const png = new PNG({ width: IMG_W, height: IMG_H });
  const base: [number, number, number] = [200 - (tone % 5) * 12, 210 - (tone % 3) * 10, 225];
  for (let i = 0; i < IMG_W * IMG_H; i++) {
    png.data[i * 4] = base[0];
    png.data[i * 4 + 1] = base[1];
    png.data[i * 4 + 2] = base[2];
    png.data[i * 4 + 3] = 255;
  }
  const textW = WATERMARK.length * 6 * SCALE;
  const bandTop = Math.floor(IMG_H / 2) - 7 * SCALE;
  const bandH = 7 * SCALE + 8 * SCALE;
  const left = Math.floor((IMG_W - textW) / 2);
  for (let y = bandTop - 4 * SCALE; y < bandTop - 4 * SCALE + bandH; y++) {
    for (let x = 0; x < IMG_W; x++) {
      const i = (y * IMG_W + x) * 4;
      png.data[i] = 150;
      png.data[i + 1] = 30;
      png.data[i + 2] = 30;
    }
  }
  [...WATERMARK].forEach((ch, ci) => {
    const glyph = GLYPHS[ch];
    if (!glyph) throw new Error('GLYPH_MISSING');
    glyph.forEach((row, gy) => {
      [...row].forEach((cell, gx) => {
        if (cell !== '#') return;
        for (let dy = 0; dy < SCALE; dy++) {
          for (let dx = 0; dx < SCALE; dx++) {
            const x = left + (ci * 6 + gx) * SCALE + dx;
            const y = bandTop + gy * SCALE + dy;
            const i = (y * IMG_W + x) * 4;
            png.data[i] = 255;
            png.data[i + 1] = 255;
            png.data[i + 2] = 255;
          }
        }
      });
    });
  });
  const raw = new Uint8Array(PNG.sync.write(png));
  const body = concat(latin1('tEXt'), latin1(`Comment\0${WATERMARK}`));
  const chunk = concat(u32(body.length - 4), body, u32(crc32(body)));
  const afterIhdr = 8 + 25;
  return concat(raw.subarray(0, afterIhdr), chunk, raw.subarray(afterIhdr));
}

// A small grey PNG, only used to probe the encoder before any real render. Built with pngjs
// so its chunk CRCs are valid (a hand-written base64 literal had a bad IDAT CRC that libpng rejects).
export function probePng(): Uint8Array {
  const size = 64;
  const png = new PNG({ width: size, height: size });
  png.data.fill(200);
  return new Uint8Array(PNG.sync.write(png));
}
