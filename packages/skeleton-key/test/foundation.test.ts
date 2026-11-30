import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import denylist from '../foundation.denylist.json';

const pkgRoot = join(import.meta.dirname, '..');
const SOURCE_EXT = /\.(ts|tsx|css|json)$/;
const IGNORED_FILES = new Set(['foundation.denylist.json', 'package.json', 'tsconfig.json']);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRegex = (w: string) => new RegExp(`(?<![A-Za-z0-9])${escape(w)}(?![A-Za-z0-9])`, 'i');

describe('D-13 foundation guard: the kit contains no domain words', () => {
  const files = walk(pkgRoot).filter(
    (f) => SOURCE_EXT.test(f) && !IGNORED_FILES.has(f.split('/').pop() ?? '') && !f.endsWith('foundation.test.ts'),
  );

  it('scans at least one file', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('has no denylisted word in any kit source file', () => {
    const violations: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const word of denylist.words) {
          if (wordRegex(word).test(line)) {
            violations.push(`${relative(pkgRoot, file)}:${i + 1} contains "${word}"`);
          }
        }
      });
    }
    expect(violations).toEqual([]);
  });

  it('the denylist matcher catches domain words and ignores substrings', () => {
    expect(wordRegex('pet').test('a Pet record')).toBe(true);
    expect(wordRegex('pet').test('competent carpet')).toBe(false);
    expect(wordRegex('mot').test('MOT due')).toBe(true);
    expect(wordRegex('mot').test('motion')).toBe(false);
  });
});

describe('D-14 foundation guard: the kit never imports from apps', () => {
  it('has no import of apps/ or app packages', () => {
    const violations: string[] = [];
    for (const file of walk(join(pkgRoot, 'src')).filter((f) => /\.tsx?$/.test(f))) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/from\s+['"][^'"]*(apps\/|@apps\/|openimmi|glovebox)/.test(line)) {
          violations.push(`${relative(pkgRoot, file)}:${i + 1}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
