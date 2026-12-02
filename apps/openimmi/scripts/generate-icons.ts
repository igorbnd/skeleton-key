// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- ambient pngjs typing shared by every app script
/// <reference path="../../../scripts/demo-vault/pngjs.d.ts" />
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

// Requirement 13.6. Draws the placeholder icons: an accent square with a pale page and three text lines.
// Original geometry, no emblem, no third-party asset. Run: `tsx scripts/generate-icons.ts`.

type Rgb = readonly [number, number, number];
const ACCENT: Rgb = [0xb3, 0x43, 0x0b];
const PAGE: Rgb = [0xee, 0xf1, 0xf4];
const LINE: Rgb = [0xe0, 0xa5, 0x85];

function inRoundRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x < x0 || x >= x1 || y < y0 || y >= y1) return false;
  const cx = x < x0 + r ? x0 + r : x >= x1 - r ? x1 - r : x;
  const cy = y < y0 + r ? y0 + r : y >= y1 - r ? y1 - r : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

export function drawIcon(size: number): Uint8Array {
  const png = new PNG({ width: size, height: size });
  const u = size / 100;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let colour: Rgb = ACCENT; // full-bleed background, so the icon also works as a maskable one
      if (inRoundRect(x, y, 28 * u, 20 * u, 72 * u, 80 * u, 6 * u)) colour = PAGE;
      for (const [ly, lx1] of [[36, 62], [48, 62], [60, 52]] as const) {
        if (inRoundRect(x, y, 36 * u, ly * u, lx1 * u, (ly + 5) * u, 2.5 * u)) colour = LINE;
      }
      const i = (y * size + x) * 4;
      png.data[i] = colour[0];
      png.data[i + 1] = colour[1];
      png.data[i + 2] = colour[2];
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
  mkdirSync(dir, { recursive: true });
  for (const size of [192, 512]) writeFileSync(join(dir, `icon-${size}.png`), drawIcon(size));
  process.stdout.write('icons written\n');
}
