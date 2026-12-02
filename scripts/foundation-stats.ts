// `pnpm foundation:stats`: non-blank line counts of the kit against every app.
// Counts the kit's `src/**` and each app's `src`, `worker`, `config` and `scripts`. Tests, fixtures, locale JSON,
// `public/`, `dist/`, generated demo vaults, dotfiles and `node_modules` are excluded.
// Errors are codes only: KIT_NOT_FOUND, READ_FAILED. Neither prints a path.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type StatsCode = 'KIT_NOT_FOUND' | 'READ_FAILED';
export type DirEntry = { name: string; isDir: boolean };
export type StatsDeps = {
  exists: (path: string) => boolean;
  readDir: (path: string) => DirEntry[];
  readFile: (path: string) => string;
};
export type FoundationStats = {
  kit: number;
  apps: { name: string; lines: number }[];
  line: string;
};
export type StatsResult = { ok: true; value: FoundationStats } | { ok: false; error: StatsCode };

const KIT_SRC = ['packages', 'skeleton-key', 'src'];
const APP_DIRS = ['src', 'worker', 'config', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'public', 'fixtures', 'demo-vault', 'locales']);
const TEST_FILE = /\.test\.tsx?$/;

/** Number of lines that contain a non-whitespace character. Independent of `\n` versus `\r\n`. */
export function countNonBlankLines(text: string): number {
  let n = 0;
  for (const line of text.split(/\r\n|\n|\r/)) if (line.trim() !== '') n += 1;
  return n;
}

function isCounted(name: string): boolean {
  return !name.startsWith('.') && !TEST_FILE.test(name);
}

class ReadFailed extends Error {}

function countDir(dir: string, deps: StatsDeps): number {
  let entries: DirEntry[];
  try {
    entries = deps.readDir(dir);
  } catch {
    throw new ReadFailed();
  }
  let total = 0;
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const full = join(dir, e.name);
    if (e.isDir) {
      if (!SKIP_DIRS.has(e.name)) total += countDir(full, deps);
    } else if (isCounted(e.name)) {
      try {
        total += countNonBlankLines(deps.readFile(full));
      } catch {
        throw new ReadFailed();
      }
    }
  }
  return total;
}

function titleCase(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function foundationStats(root: string, deps: StatsDeps): StatsResult {
  const kitSrc = join(root, ...KIT_SRC);
  if (!deps.exists(kitSrc)) return { ok: false, error: 'KIT_NOT_FOUND' };
  try {
    const kit = countDir(kitSrc, deps);
    const appsRoot = join(root, 'apps');
    const apps: { name: string; lines: number }[] = [];
    if (deps.exists(appsRoot)) {
      const names = deps
        .readDir(appsRoot)
        .filter((e) => e.isDir && !e.name.startsWith('.') && e.name !== 'node_modules')
        .map((e) => e.name)
        .sort();
      for (const name of names) {
        let lines = 0;
        for (const sub of APP_DIRS) {
          const dir = join(appsRoot, name, sub);
          if (deps.exists(dir)) lines += countDir(dir, deps);
        }
        apps.push({ name: titleCase(name), lines });
      }
    }
    const line = ['Skeleton Key: ' + kit + ' lines', ...apps.map((a) => `${a.name}: ${a.lines}`)].join(' · ');
    return { ok: true, value: { kit, apps, line } };
  } catch (e) {
    if (e instanceof ReadFailed) return { ok: false, error: 'READ_FAILED' };
    throw e;
  }
}

export const nodeStatsDeps: StatsDeps = {
  exists: existsSync,
  readDir: (p) => readdirSync(p, { withFileTypes: true }).map((d) => ({ name: d.name, isDir: d.isDirectory() })),
  readFile: (p) => readFileSync(p, 'utf8'),
};

/** CLI body. Returns the exit code. */
export function runFoundationStats(root: string, deps: StatsDeps, out: (s: string) => void, err: (s: string) => void): number {
  const r = foundationStats(root, deps);
  if (!r.ok) {
    err(r.error);
    return 1;
  }
  out(r.value.line);
  return 0;
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  process.exit(runFoundationStats(root, nodeStatsDeps, (s) => process.stdout.write(`${s}\n`), (s) => process.stderr.write(`${s}\n`)));
}
