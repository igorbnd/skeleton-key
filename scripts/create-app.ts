// `pnpm create-app <name>`: copies `templates/starter` to `apps/<name>` and substitutes the placeholder tokens.
// Errors are codes only: INVALID_APP_NAME, APP_EXISTS, TEMPLATE_MISSING, COPY_FAILED. No code prints a path or file content.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type CreateAppCode = 'INVALID_APP_NAME' | 'APP_EXISTS' | 'TEMPLATE_MISSING' | 'COPY_FAILED';
export type CreateAppResult = { ok: true; value: void } | { ok: false; error: CreateAppCode };
export type DirEntry = { name: string; isDir: boolean };

/** File system access, injected so tests run against temp dirs. All paths are absolute. */
export type CreateAppDeps = {
  root: string;
  exists: (path: string) => boolean;
  readDir: (path: string) => DirEntry[];
  readFile: (path: string) => Buffer;
  mkdir: (path: string) => void;
  writeFile: (path: string, data: Buffer) => void;
  removeDir: (path: string) => void;
};

export const NAME_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;
const SKIP_DIRS = new Set(['node_modules', 'dist']);
// The template's own tests hold placeholder tokens as identifiers, so a substituted copy would not parse.
const TEST_FILE = /\.test\.tsx?$/;
const TEXT_EXT = /\.(json|jsonc|ts|tsx|css|html|md|svg|txt)$|^_headers$/;

export function titleCase(name: string): string {
  return name
    .split('-')
    .filter((p) => p !== '')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

/** Substitutions for one app name. `dataDir` keeps hyphens (`_my-app`). */
export function rewritesFor(name: string): { tokens: [string, string][]; dataDir: string } {
  const dataDir = `_${name}`;
  return {
    dataDir,
    tokens: [
      ['__APP_ID__', name],
      ['__APP_NAME__', titleCase(name)],
      ['__DATA_DIR__', dataDir],
      ['__PACKAGE_NAME__', name],
      ['__WRANGLER_NAME__', name],
    ],
  };
}

function substitute(rel: string, text: string, name: string): string {
  let out = text;
  for (const [token, value] of rewritesFor(name).tokens) out = out.split(token).join(value);
  // The template's package name is the literal "starter" (a token is not a valid package name).
  if (rel === 'package.json') out = out.replace('"name": "starter"', `"name": "${name}"`);
  return out;
}

function copyTree(src: string, dest: string, rel: string, name: string, deps: CreateAppDeps): void {
  deps.mkdir(dest);
  for (const e of deps.readDir(src)) {
    if (e.isDir) {
      if (SKIP_DIRS.has(e.name)) continue;
      copyTree(join(src, e.name), join(dest, e.name), rel === '' ? e.name : `${rel}/${e.name}`, name, deps);
      continue;
    }
    if (TEST_FILE.test(e.name)) continue;
    const data = deps.readFile(join(src, e.name));
    const fileRel = rel === '' ? e.name : `${rel}/${e.name}`;
    const out = TEXT_EXT.test(e.name) ? Buffer.from(substitute(fileRel, data.toString('utf8'), name), 'utf8') : data;
    deps.writeFile(join(dest, e.name), out);
  }
}

export function createApp(name: string, deps: CreateAppDeps): CreateAppResult {
  if (!NAME_PATTERN.test(name)) return { ok: false, error: 'INVALID_APP_NAME' };
  const target = join(deps.root, 'apps', name);
  if (deps.exists(target)) return { ok: false, error: 'APP_EXISTS' };
  const template = join(deps.root, 'templates', 'starter');
  if (!deps.exists(template)) return { ok: false, error: 'TEMPLATE_MISSING' };
  try {
    copyTree(template, target, '', name, deps);
  } catch {
    try {
      deps.removeDir(target); // only the folder this call created: it did not exist before
    } catch {
      // nothing more to do; the code is still COPY_FAILED
    }
    return { ok: false, error: 'COPY_FAILED' };
  }
  return { ok: true, value: undefined };
}

export const nodeCreateAppDeps = (root: string): CreateAppDeps => ({
  root,
  exists: (p) => existsSync(p),
  readDir: (p) => readdirSync(p, { withFileTypes: true }).map((d) => ({ name: d.name, isDir: d.isDirectory() })),
  readFile: (p) => readFileSync(p),
  mkdir: (p) => mkdirSync(p, { recursive: true }),
  writeFile: (p, d) => writeFileSync(p, d),
  removeDir: (p) => rmSync(p, { recursive: true, force: true }),
});

/** Runs the CLI logic; returns the exit code. */
export function runCreateApp(
  name: string | undefined,
  deps: CreateAppDeps,
  out: (s: string) => void,
  err: (s: string) => void,
): number {
  const r = createApp(name ?? '', deps);
  if (!r.ok) {
    err(r.error);
    return 1;
  }
  out(`CREATED ${name}`);
  out('Next: pnpm install');
  out(`Then: pnpm --filter ${name} dev`);
  return 0;
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  process.exit(
    runCreateApp(process.argv[2], nodeCreateAppDeps(root), (s) => process.stdout.write(`${s}\n`), (s) => process.stderr.write(`${s}\n`)),
  );
}
