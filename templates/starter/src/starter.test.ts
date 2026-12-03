import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseVault, validateAgainstConfig } from '@skeleton-key/kit/core';
import { buildHeaders } from '../scripts/write-headers';
import { demoVaultFiles } from './demo-vault';
// Requirements 8.1 to 8.7. The template holds placeholder tokens, so the tests substitute sample values first.
const root = join(import.meta.dirname, '..');
const denylist = JSON.parse(readFileSync(join(root, '..', '..', 'packages', 'skeleton-key', 'foundation.denylist.json'), 'utf8')) as { words: string[] };
const read = (rel: string): string => readFileSync(join(root, rel), 'utf8');
const SAMPLE = { __APP_ID__: 'starter', __APP_NAME__: 'Starter', __DATA_DIR__: '_starter', __WRANGLER_NAME__: 'starter' } as const;
const substitute = (text: string): string =>
  Object.entries(SAMPLE).reduce((acc, [token, value]) => acc.split(token).join(value), text);
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const isTest = (f: string): boolean => /\.test\.tsx?$/.test(f);
const textFiles = walk(root).filter((f) => /\.(ts|tsx|css|json|jsonc|html|md)$/.test(f) && !isTest(f));
const escape = (w: string): string => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('starter template', () => {
  it('has no denylisted word in any template file', () => {
    const hits: string[] = [];
    for (const file of textFiles) {
      read(relative(root, file))
        .split('\n')
        .forEach((line, i) => {
          for (const w of denylist.words) {
            if (new RegExp(`(?<![A-Za-z0-9])${escape(w)}(?![A-Za-z0-9])`, 'i').test(line)) {
              hits.push(`${relative(root, file)}:${i + 1} "${w}"`);
            }
          }
        });
    }
    expect(hits).toEqual([]);
  });

  it('imports only kit public entry points and nothing outside the package', () => {
    const entries = new Set(['core', 'storage', 'platform', 'ui', 'i18n', 'news']);
    const bad: string[] = [];
    for (const file of walk(join(root, 'src')).filter((f) => /\.tsx?$/.test(f) && !isTest(f))) {
      for (const m of readFileSync(file, 'utf8').matchAll(/from\s+'([^']+)'/g)) {
        const spec = m[1] ?? '';
        if (spec.startsWith('@skeleton-key/')) {
          const [, pkg, entry, ...rest] = spec.split('/');
          if (pkg !== 'kit' || !entry || !entries.has(entry) || rest.length > 0) bad.push(`${relative(root, file)} ${spec}`);
        } else if (spec.startsWith('..') || /apps\/|packages\//.test(spec)) {
          bad.push(`${relative(root, file)} ${spec}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps main.tsx under 20 lines', () => {
    expect(read('src/main.tsx').trimEnd().split('\n').length).toBeLessThan(20);
  });

  it('declares the kit as workspace:* and has a pnpm-valid package name', () => {
    const pkg = JSON.parse(read('package.json')) as { name: string; dependencies: Record<string, string> };
    expect(pkg.dependencies['@skeleton-key/kit']).toBe('workspace:*');
    expect(pkg.name).toMatch(/^[a-z][a-z0-9-]*$/);
  });

  it('puts every placeholder token in the files the generator rewrites', () => {
    for (const rel of ['src/config.ts', 'index.html', 'vite.config.ts', 'wrangler.jsonc']) {
      expect(read(rel)).toMatch(/__[A-Z_]+__/);
    }
  });

  it('has a valid config after token substitution', async () => {
    // Write the substituted config outside the template: create-app tests copy templates/starter in parallel.
    // `.test-tmp/` sits at the repo root, so `@skeleton-key/kit` still resolves; locales point back to the template.
    const tmpParent = join(root, '..', '..', '.test-tmp');
    mkdirSync(tmpParent, { recursive: true });
    const dir = mkdtempSync(join(tmpParent, 'starter-subst-'));
    const locales = relative(dir, join(root, 'src', 'locales')).split(sep).join('/');
    try {
      writeFileSync(join(dir, 'config.ts'), substitute(read('src/config.ts')).replace(/'\.\/locales\//g, `'${locales}/`));
      const mod = (await import(/* @vite-ignore */ join(dir, 'config.ts'))) as { appConfig: import('@skeleton-key/kit/core').AppConfig };
      const c = mod.appConfig;
      expect(c.id).toBe('starter');
      expect(c.dataDir).toBe('_starter');
      expect(c.news).toBeNull();
      expect(c.theme).toEqual({});
      expect(c.memberTypes).toHaveLength(1);
      expect(c.categories).toHaveLength(2);
      expect(c.dateKinds).toHaveLength(1);
      expect(c.folderTemplates).toHaveLength(1);
      const vault = demoVaultFiles({ id: c.id, name: c.name, dataDir: c.dataDir, folderTemplateId: c.folderTemplates[0]!.id });
      const vaultFile = vault.find((f) => f.path === '_starter/vault.json')!;
      const parsed = parseVault(vaultFile.content);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(validateAgainstConfig(parsed.value, c)).toEqual([]);
        expect(parsed.value.dates).toEqual([]);
      }
      const manifest = JSON.parse(vault.find((f) => f.path === 'manifest.json')!.content) as { files: { path: string }[] };
      expect(manifest.files.map((f) => f.path).sort()).toEqual(vault.filter((f) => f.path !== 'manifest.json').map((f) => f.path).sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('has a wrangler.jsonc that is assets-only after substitution', () => {
    const cfg = JSON.parse(substitute(read('wrangler.jsonc'))) as Record<string, unknown>;
    expect(cfg.name).toBe('starter');
    for (const key of ['main', 'kv_namespaces', 'triggers']) expect(cfg).not.toHaveProperty(key);
    expect((cfg.assets as Record<string, unknown>).not_found_handling).toBe('single-page-application');
  });

  it('commits the generated _headers', () => {
    expect(read('public/_headers')).toBe(buildHeaders());
  });
});
