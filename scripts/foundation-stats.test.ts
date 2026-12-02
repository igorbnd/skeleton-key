import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countNonBlankLines, foundationStats, nodeStatsDeps, runFoundationStats } from './foundation-stats.ts';

let root: string;
function put(rel: string, text: string): void {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'fstats-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('countNonBlankLines', () => {
  it('ignores blank lines and line-ending style', () => {
    expect(countNonBlankLines('a\n\n  \nb\n')).toBe(2);
    expect(countNonBlankLines('a\r\n\r\nb\r\n')).toBe(2);
    expect(countNonBlankLines('')).toBe(0);
  });
});

describe('foundationStats', () => {
  it('counts included files, excludes the rest, and prints the line', () => {
    put('packages/skeleton-key/src/core/a.ts', 'x\ny\n\nz\n'); // 3
    put('packages/skeleton-key/src/core/a.test.ts', 'ignored\n');
    put('packages/skeleton-key/src/ui/b.test.tsx', 'ignored\n');
    put('packages/skeleton-key/src/core/a.property.test.ts', 'ignored\n');
    put('packages/skeleton-key/src/i18n/locales/en.json', '{\n"a": 1\n}\n');
    put('packages/skeleton-key/src/ui/b.tsx', 'one\ntwo\n'); // 2
    put('apps/openimmi/src/config.ts', 'a\nb\n'); // 2
    put('apps/openimmi/worker/index.ts', 'w\n'); // 1
    put('apps/openimmi/config/news.json', '{\n}\n'); // 2
    put('apps/openimmi/scripts/s.ts', 's\n'); // 1
    put('apps/openimmi/scripts/demo-vault/gen.ts', 'ignored\n');
    put('apps/openimmi/scripts/fixtures/f.ts', 'ignored\n');
    put('apps/openimmi/scripts/.demo-vault.lock.json', 'ignored\n');
    put('apps/openimmi/src/locales/en.json', '{\n"a": 1\n}\n');
    put('apps/openimmi/public/demo-vault/manifest.json', 'ignored\n');
    put('apps/openimmi/dist/x.js', 'ignored\n');
    put('apps/openimmi/node_modules/p/i.js', 'ignored\n');
    put('apps/openimmi/other/o.ts', 'ignored\n');
    put('apps/glovebox/src/config.ts', 'g\n'); // 1
    const r = foundationStats(root, nodeStatsDeps);
    expect(r).toEqual({
      ok: true,
      value: {
        kit: 5,
        apps: [
          { name: 'Glovebox', lines: 1 },
          { name: 'Openimmi', lines: 6 },
        ],
        line: 'Skeleton Key: 5 lines · Glovebox: 1 · Openimmi: 6',
      },
    });
  });

  it('prints only the kit when there is no apps folder, and exits 0', () => {
    put('packages/skeleton-key/src/a.ts', 'a\n');
    const out: string[] = [];
    const code = runFoundationStats(root, nodeStatsDeps, (s) => out.push(s), () => undefined);
    expect(code).toBe(0);
    expect(out).toEqual(['Skeleton Key: 1 lines']);
  });

  it('returns KIT_NOT_FOUND and exits non-zero when kit src is missing', () => {
    const err: string[] = [];
    expect(foundationStats(root, nodeStatsDeps)).toEqual({ ok: false, error: 'KIT_NOT_FOUND' });
    expect(runFoundationStats(root, nodeStatsDeps, () => undefined, (s) => err.push(s))).toBe(1);
    expect(err).toEqual(['KIT_NOT_FOUND']);
  });

  it('returns READ_FAILED without printing a path when a file cannot be read', () => {
    put('packages/skeleton-key/src/secret-name.ts', 'a\n');
    const deps = {
      ...nodeStatsDeps,
      readFile: (): string => {
        throw new Error('EACCES');
      },
    };
    const out: string[] = [];
    const err: string[] = [];
    expect(foundationStats(root, deps)).toEqual({ ok: false, error: 'READ_FAILED' });
    expect(runFoundationStats(root, deps, (s) => out.push(s), (s) => err.push(s))).toBe(1);
    expect(out).toEqual([]);
    expect(err).toEqual(['READ_FAILED']);
    expect(err.join('')).not.toContain('secret-name');
  });
});
