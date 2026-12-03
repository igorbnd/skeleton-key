import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '@skeleton-key/kit/core';
import { createApp, nodeCreateAppDeps } from './create-app';

// Requirements 9.8, 9.9. Property 3 (app-P66).
const repoRoot = join(import.meta.dirname, '..');
const starterDir = join(repoRoot, 'templates', 'starter');
const NUM_RUNS = Math.min(Number(process.env.FC_NUM_RUNS ?? 100), 100);

/** A minimal repo: only templates/starter, copied for real (no symlinks, no node_modules or dist). */
function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'create-app-prop-'));
  mkdirSync(join(root, 'templates'), { recursive: true });
  cpSync(starterDir, join(root, 'templates', 'starter'), {
    recursive: true,
    dereference: true,
    filter: (src) => !/[\\/](node_modules|dist)([\\/]|$)/.test(src),
  });
  return root;
}

/** Relative path -> file bytes (hex) for every file under dir. Includes directory entries, so empty folders count. */
function snapshot(dir: string, rel = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const r = rel === '' ? name : `${rel}/${name}`;
    if (statSync(full).isDirectory()) {
      out[`${r}/`] = '';
      Object.assign(out, snapshot(full, r));
    } else {
      out[r] = readFileSync(full).toString('hex');
    }
  }
  return out;
}

describe('create-app rewrite', () => {
  it(
    'app-P66 create-app: identical trees, dataDir is _<name>, and the rewritten config passes defineApp',
    async () => {
      // Never write inside templates/starter: makeRoot copies that tree, and starter.test.ts runs in parallel.
      // `.test-tmp/` sits at the repo root, so `@skeleton-key/kit` still resolves; locales point back to the template.
      const tmpParent = join(repoRoot, '.test-tmp');
      mkdirSync(tmpParent, { recursive: true });
      const subst = mkdtempSync(join(tmpParent, 'create-app-p66-'));
      const locales = relative(subst, join(starterDir, 'src', 'locales')).split(sep).join('/');
      try {
        await fc.assert(
          fc.asyncProperty(fc.stringMatching(/^[a-z][a-z0-9-]{1,30}$/), async (name) => {
            const a = makeRoot();
            const b = makeRoot();
            try {
              expect(createApp(name, nodeCreateAppDeps(a))).toEqual({ ok: true, value: undefined });
              expect(createApp(name, nodeCreateAppDeps(b))).toEqual({ ok: true, value: undefined });
              const treeA = snapshot(join(a, 'apps', name));
              expect(snapshot(join(b, 'apps', name))).toEqual(treeA);

              const configText = readFileSync(join(a, 'apps', name, 'src', 'config.ts'), 'utf8');
              expect(configText).not.toMatch(/__[A-Z_]+__/);
              expect(configText).toContain(`dataDir: '_${name}'`);

              // Evaluate the generated config in memory-equivalent fashion: import it next to the real locales.
              const file = join(subst, `${name}.ts`);
              writeFileSync(file, configText.replace(/'\.\/locales\//g, `'${locales}/`));
              const mod = (await import(/* @vite-ignore */ file)) as { appConfig: AppConfig };
              expect(mod.appConfig.dataDir).toBe(`_${name}`);
              expect(mod.appConfig.id).toBe(name);
            } finally {
              rmSync(a, { recursive: true, force: true });
              rmSync(b, { recursive: true, force: true });
            }
          }),
          { numRuns: NUM_RUNS },
        );
      } finally {
        rmSync(subst, { recursive: true, force: true });
      }
    },
    300_000,
  );
});
