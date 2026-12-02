import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, nodeCreateAppDeps, runCreateApp, type CreateAppDeps } from './create-app';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'create-app-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function seedTemplate(): void {
  const t = join(root, 'templates', 'starter');
  mkdirSync(join(t, 'src'), { recursive: true });
  mkdirSync(join(t, 'node_modules', 'x'), { recursive: true });
  mkdirSync(join(t, 'dist'), { recursive: true });
  writeFileSync(join(t, 'node_modules', 'x', 'a.js'), 'x');
  writeFileSync(join(t, 'dist', 'b.js'), 'x');
  writeFileSync(join(t, 'package.json'), '{\n  "name": "starter",\n  "id": "starter-x"\n}\n');
  writeFileSync(join(t, 'wrangler.jsonc'), '{ "name": "__WRANGLER_NAME__" }');
  writeFileSync(join(t, 'index.html'), '<title>__APP_NAME__</title>');
  writeFileSync(join(t, 'src', 'config.ts'), "id: '__APP_ID__', name: '__APP_NAME__', dataDir: '__DATA_DIR__'");
  writeFileSync(join(t, 'src', 'icon.png'), Buffer.from([0, 255, 1, 2]));
}

describe('createApp', () => {
  it('INVALID_APP_NAME for bad names, checked before anything else', () => {
    for (const n of ['', 'A', 'a', '1abc', 'my_app', 'My-App', 'a'.repeat(32), '../x']) {
      expect(createApp(n, nodeCreateAppDeps(root))).toEqual({ ok: false, error: 'INVALID_APP_NAME' });
    }
  });

  it('TEMPLATE_MISSING when there is no template', () => {
    expect(createApp('my-app', nodeCreateAppDeps(root))).toEqual({ ok: false, error: 'TEMPLATE_MISSING' });
    expect(existsSync(join(root, 'apps'))).toBe(false);
  });

  it('copies, skips node_modules and dist, substitutes tokens, keeps hyphens in dataDir', () => {
    seedTemplate();
    expect(createApp('my-app', nodeCreateAppDeps(root))).toEqual({ ok: true, value: undefined });
    const a = join(root, 'apps', 'my-app');
    expect(readdirSync(a).sort()).toEqual(['index.html', 'package.json', 'src', 'wrangler.jsonc']);
    expect(readFileSync(join(a, 'package.json'), 'utf8')).toBe('{\n  "name": "my-app",\n  "id": "starter-x"\n}\n');
    expect(readFileSync(join(a, 'wrangler.jsonc'), 'utf8')).toBe('{ "name": "my-app" }');
    expect(readFileSync(join(a, 'index.html'), 'utf8')).toBe('<title>My App</title>');
    expect(readFileSync(join(a, 'src', 'config.ts'), 'utf8')).toBe("id: 'my-app', name: 'My App', dataDir: '_my-app'");
    expect([...readFileSync(join(a, 'src', 'icon.png'))]).toEqual([0, 255, 1, 2]);
  });

  it('APP_EXISTS leaves the existing app unchanged', () => {
    seedTemplate();
    const a = join(root, 'apps', 'my-app');
    mkdirSync(a, { recursive: true });
    writeFileSync(join(a, 'keep.txt'), 'mine');
    expect(createApp('my-app', nodeCreateAppDeps(root))).toEqual({ ok: false, error: 'APP_EXISTS' });
    expect(readdirSync(a)).toEqual(['keep.txt']);
    expect(readFileSync(join(a, 'keep.txt'), 'utf8')).toBe('mine');
  });

  it('COPY_FAILED removes only the created folder', () => {
    seedTemplate();
    const other = join(root, 'apps', 'other');
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, 'f.txt'), 'x');
    const base = nodeCreateAppDeps(root);
    let writes = 0;
    const deps: CreateAppDeps = {
      ...base,
      writeFile: (p, d) => {
        writes += 1;
        if (writes === 2) throw new Error('disk full');
        base.writeFile(p, d);
      },
    };
    expect(createApp('my-app', deps)).toEqual({ ok: false, error: 'COPY_FAILED' });
    expect(existsSync(join(root, 'apps', 'my-app'))).toBe(false);
    expect(readFileSync(join(other, 'f.txt'), 'utf8')).toBe('x');
    expect(existsSync(join(root, 'templates', 'starter', 'package.json'))).toBe(true);
  });
});

describe('runCreateApp', () => {
  it('prints codes to stderr with exit 1, and next commands on success', () => {
    const out: string[] = [];
    const err: string[] = [];
    expect(runCreateApp('Bad', nodeCreateAppDeps(root), (s) => out.push(s), (s) => err.push(s))).toBe(1);
    expect(err).toEqual(['INVALID_APP_NAME']);
    seedTemplate();
    expect(runCreateApp('my-app', nodeCreateAppDeps(root), (s) => out.push(s), (s) => err.push(s))).toBe(0);
    expect(out.join('\n')).toContain('pnpm install');
    expect(out.join('\n')).toContain('pnpm --filter my-app dev');
    expect(out.join('\n')).not.toContain(root);
  });
});
