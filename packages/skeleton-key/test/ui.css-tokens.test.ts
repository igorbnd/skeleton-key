import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const uiDir = join(__dirname, '..', 'src', 'ui');

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return path.endsWith('.css') ? [path] : [];
  });
}

describe('ui css tokens', () => {
  it('every var(--x) used in kit CSS is defined somewhere in kit CSS', () => {
    const files = cssFiles(uiDir);
    const texts = files.map((f) => readFileSync(f, 'utf8'));
    const defined = new Set<string>();
    for (const text of texts) for (const m of text.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1] as string);
    const undefinedUses: string[] = [];
    texts.forEach((text, i) => {
      // A var() with a fallback is allowed to be undefined.
      for (const m of text.matchAll(/var\((--[\w-]+)\s*\)/g)) {
        if (!defined.has(m[1] as string)) undefinedUses.push(`${files[i]?.replace(uiDir, '')}: ${m[1]}`);
      }
    });
    expect(undefinedUses).toEqual([]);
  });
});
