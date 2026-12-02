import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { countNonBlankLines, foundationStats, nodeStatsDeps, type StatsDeps } from './foundation-stats';

// Property 4 (app-P67). Validates: Requirements 10.4
const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);

const noBreaks = (s: string): string => s.replace(/[\r\n]/g, ' ');
const fileArb = fc.tuple(fc.string(), fc.array(fc.string().map(noBreaks)));
const filesArb = fc.array(fileArb, { maxLength: 20 });

function expected(files: [string, string[]][]): number {
  return files.reduce((n, [, lines]) => n + lines.filter((l) => l.trim() !== '').length, 0);
}

function withRoot<T>(files: [string, string[]][], eol: string, order: number[], fn: (root: string) => T): T {
  const root = mkdtempSync(join(tmpdir(), 'fstats-'));
  try {
    const src = join(root, 'packages', 'skeleton-key', 'src');
    mkdirSync(src, { recursive: true });
    for (const i of order) {
      const f = files[i];
      if (f) writeFileSync(join(src, `f${i}.ts`), f[1].join(eol));
    }
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const reversedDeps: StatsDeps = {
  ...nodeStatsDeps,
  readDir: (p) => nodeStatsDeps.readDir(p).reverse(),
};

function total(root: string, deps: StatsDeps): number {
  const r = foundationStats(root, deps);
  if (!r.ok) throw new Error(r.error);
  return r.value.kit;
}

describe('foundation-stats', () => {
  it(
    'app-P67 foundation-stats: total equals the sum of non-blank lines, independent of file order',
    () => {
      fc.assert(
        fc.property(filesArb, fc.infiniteStream(fc.nat()), (files, rnd) => {
          const idx = files.map((_, i) => i);
          const it2 = rnd[Symbol.iterator]();
          const permuted = [...idx];
          for (let i = permuted.length - 1; i > 0; i--) {
            const j = it2.next().value % (i + 1);
            [permuted[i], permuted[j]] = [permuted[j]!, permuted[i]!];
          }
          const a = withRoot(files, '\n', idx, (r) => total(r, nodeStatsDeps));
          const b = withRoot(files, '\n', permuted, (r) => total(r, reversedDeps));
          expect(a).toBe(expected(files));
          expect(b).toBe(a);
        }),
        { numRuns },
      );
    },
    300_000,
  );

  it(
    'app-P67 foundation-stats: LF and CRLF content give equal counts',
    () => {
      fc.assert(
        fc.property(filesArb, (files) => {
          const idx = files.map((_, i) => i);
          const lf = withRoot(files, '\n', idx, (r) => total(r, nodeStatsDeps));
          const crlf = withRoot(files, '\r\n', idx, (r) => total(r, nodeStatsDeps));
          expect(crlf).toBe(lf);
          for (const [, lines] of files) {
            expect(countNonBlankLines(lines.join('\r\n'))).toBe(countNonBlankLines(lines.join('\n')));
          }
        }),
        { numRuns },
      );
    },
    300_000,
  );
});
