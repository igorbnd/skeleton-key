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

/** Recorded fixtures are data, not kit source. */
const isFixture = (f: string) => relative(pkgRoot, f).split('\\').join('/').startsWith('test/fixtures/');

/**
 * Test files that exercise recorded real-world feed fixtures (and the real include/exclude terms from the
 * source configuration) must name those hosts and terms. Only these exact test files are exempt from the
 * D-13 word scan; src/ is never exempt. Add a file here only with a reason.
 */
const FIXTURE_TEST_ALLOWLIST: readonly string[] = ['test/news.atom.test.ts', 'test/news.filter.test.ts', 'test/news.watched-pages.test.ts', 'test/news.refresh.test.ts'];
const isAllowlisted = (f: string) => FIXTURE_TEST_ALLOWLIST.includes(relative(pkgRoot, f).split('\\').join('/'));

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRegex = (w: string) => new RegExp(`(?<![A-Za-z0-9])${escape(w)}(?![A-Za-z0-9])`, 'i');

describe('D-13 foundation guard: the kit contains no domain words', () => {
  const files = walk(pkgRoot).filter(
    (f) => SOURCE_EXT.test(f) && !IGNORED_FILES.has(f.split('/').pop() ?? '') && !f.endsWith('foundation.test.ts') && !isFixture(f) && !isAllowlisted(f),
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

  it('covers src/ui, src/i18n (including locale JSON values) and harness/', () => {
    const rels = files.map((f) => relative(pkgRoot, f).split('\\').join('/'));
    expect(rels.some((r) => r.startsWith('src/ui/') && r.endsWith('.tsx'))).toBe(true);
    expect(rels).toContain('src/i18n/locales/en.json');
    expect(rels).toContain('src/i18n/locales/uk.json');
    expect(rels.some((r) => r.startsWith('harness/'))).toBe(true);
  });
  it('excludes recorded fixtures (data) but still scans test sources', () => {
    expect(files.some((f) => relative(pkgRoot, f).startsWith('test/fixtures/news/'))).toBe(false);
    expect(files.some((f) => relative(pkgRoot, f).startsWith('test/'))).toBe(true);
    expect(isFixture(join(pkgRoot, 'test/fixtures/news/a.atom.xml'))).toBe(true);
    expect(isFixture(join(pkgRoot, 'src/news/a.ts'))).toBe(false);
  });
  it('exempts only the documented fixture-backed tests, never src/', () => {
    expect(FIXTURE_TEST_ALLOWLIST.every((f) => f.startsWith('test/') && /\.test\.ts$/.test(f))).toBe(true);
    expect(isAllowlisted(join(pkgRoot, 'test/news.atom.test.ts'))).toBe(true);
    expect(isAllowlisted(join(pkgRoot, 'src/news/atom.ts'))).toBe(false);
    expect(isAllowlisted(join(pkgRoot, 'test/arbitraries.ts'))).toBe(false);
    expect(files.some((f) => relative(pkgRoot, f).startsWith('src/news/'))).toBe(true);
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

// ---- Core purity guard (Requirements 13.5, 13.6) ----

/** Replace comments (and optionally string literals) with spaces, keeping newlines so line numbers survive. */
export function stripSource(src: string, stripStrings: boolean): string {
  let out = '';
  let i = 0;
  const blank = (s: string) => s.replace(/[^\n]/g, ' ');
  while (i < src.length) {
    const c = src[i]!;
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') j++;
        else if (c !== '`' && src[j] === '\n') break;
        j++;
      }
      const stop = Math.min(j + 1, src.length);
      const lit = src.slice(i, stop);
      out += stripStrings ? c + blank(lit.slice(1, -1)) + c : lit;
      i = stop;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const FORBIDDEN_APIS: ReadonlyArray<{ name: string; re: RegExp }> = [
  { name: 'Date.now', re: /\bDate\.now\b/ },
  { name: 'new Date', re: /\bnew\s+Date\b/ },
  { name: 'Math.random', re: /\bMath\.random\b/ },
  { name: 'crypto.', re: /\bcrypto\./ },
  { name: 'performance.', re: /\bperformance\./ },
  { name: 'fetch(', re: /\bfetch\s*\(/ },
  { name: 'localStorage', re: /\blocalStorage\b/ },
  { name: 'indexedDB', re: /\bindexedDB\b/ },
  { name: 'globalThis', re: /\bglobalThis\b/ },
  { name: 'window.', re: /\bwindow\./ },
  {
    name: 'document.<dom>',
    re: /\bdocument\.(getElementById|querySelector|querySelectorAll|createElement|body|cookie|location)/,
  },
];

export interface Finding {
  file: string;
  line: number;
  what: string;
}

export function findForbiddenApis(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  stripSource(source, true)
    .split('\n')
    .forEach((line, i) => {
      for (const { name, re } of FORBIDDEN_APIS) {
        if (re.test(line)) findings.push({ file, line: i + 1, what: name });
      }
    });
  return findings;
}

/**
 * Core may import only `zod` and other core files, and a file in one core module
 * may reach another module only through that module's index.
 * `file` is relative to src/core, using '/' separators.
 */
export function findForbiddenImports(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const text = stripSource(source, false);
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
  const dirParts = file.split('/').slice(0, -1);
  for (const m of text.matchAll(re)) {
    const spec = m[2]!;
    const line = text.slice(0, m.index).split('\n').length;
    if (spec === 'zod') continue;
    if (!spec.startsWith('.')) {
      findings.push({ file, line, what: `import "${spec}"` });
      continue;
    }
    const target: string[] = [...dirParts];
    let escapes = false;
    for (const part of spec.split('/')) {
      if (part === '..') {
        if (target.length === 0) escapes = true;
        else target.pop();
      } else if (part !== '.' && part !== '') target.push(part);
    }
    if (escapes) {
      findings.push({ file, line, what: `import "${spec}" escapes core` });
      continue;
    }
    // A cross-module import must end at the module's index.
    const importerModule = dirParts[0] ?? '';
    const targetModule = target[0] ?? '';
    const last = target[target.length - 1]?.replace(/\.(js|ts)$/, '');
    const isModuleEntry = target.length === 1 || (target.length === 2 && last === 'index');
    if (targetModule !== importerModule && !isModuleEntry) {
      findings.push({ file, line, what: `import "${spec}" bypasses module index` });
    }
  }
  return findings;
}

const fmt = (f: Finding) => `${f.file}:${f.line} ${f.what}`;

describe('D-14 foundation guard: core purity', () => {
  const coreRoot = join(pkgRoot, 'src', 'core');
  const coreFiles = walk(coreRoot).filter((f) => /\.tsx?$/.test(f));

  it('core imports only zod and other core files via module index', () => {
    const found = coreFiles.flatMap((f) =>
      findForbiddenImports(relative(coreRoot, f).split('\\').join('/'), readFileSync(f, 'utf8')),
    );
    expect(found.map(fmt)).toEqual([]);
  });

  it('core uses no clock, randomness, network, storage or DOM APIs', () => {
    const found = coreFiles.flatMap((f) => findForbiddenApis(relative(pkgRoot, f), readFileSync(f, 'utf8')));
    expect(found.map(fmt)).toEqual([]);
  });
});

describe('foundation guard self-tests', () => {
  it('detects a planted denylist word with file, line and word, and passes clean text', () => {
    const word = denylist.words[0]!;
    const planted = `const a = 1;\nconst x = "${word}";`;
    const hits = planted
      .split('\n')
      .flatMap((l, i) => (wordRegex(word).test(l) ? [`f.ts:${i + 1} contains "${word}"`] : []));
    expect(hits).toEqual([`f.ts:2 contains "${word}"`]);
    expect(denylist.words.some((w) => wordRegex(w).test('export const total = sum(values);'))).toBe(false);
  });

  it('detects each forbidden API in code', () => {
    const samples = [
      'Date.now()', 'new Date()', 'Math.random()', 'crypto.subtle', 'performance.now()', 'fetch(url)',
      'localStorage.x', 'indexedDB.open()', 'globalThis.x', 'window.alert()', 'document.querySelector("a")',
      'document.body', 'document.cookie',
    ];
    for (const s of samples) expect(findForbiddenApis('f.ts', s).length, s).toBeGreaterThan(0);
  });

  it('ignores forbidden words inside comments and strings', () => {
    const src = '// Date.now()\n/* new Date()\n Math.random() */\nconst s = "fetch(x) window.";\nconst t = `crypto.x`;';
    expect(findForbiddenApis('f.ts', src)).toEqual([]);
  });

  it('reports the file and line of a forbidden API', () => {
    expect(findForbiddenApis('f.ts', 'a;\n/* x\n*/\nconst t = Date.now();')).toEqual([
      { file: 'f.ts', line: 4, what: 'Date.now' },
    ]);
  });

  it('does not flag a plain variable named document', () => {
    const src = 'const document = vault.documents[0];\nreturn document.id + document.name;';
    expect(findForbiddenApis('f.ts', src)).toEqual([]);
  });

  it('detects forbidden imports', () => {
    expect(findForbiddenImports('vault/a.ts', "import fs from 'node:fs';").length).toBe(1);
    expect(findForbiddenImports('vault/a.ts', "import { x } from 'lodash';").length).toBe(1);
    expect(findForbiddenImports('vault/a.ts', "import { x } from '../dates/internal';").length).toBe(1);
    expect(findForbiddenImports('vault/a.ts', "import { x } from '../../../apps/x';").length).toBe(1);
  });

  it('accepts clean imports', () => {
    const src = [
      "import { z } from 'zod';",
      "import { a } from './b';",
      "import { c } from '../dates';",
      "import { d } from '../dates/index';",
      "// import x from 'fs'",
    ].join('\n');
    expect(findForbiddenImports('vault/a.ts', src)).toEqual([]);
    expect(findForbiddenImports('index.ts', "export * from './vault';")).toEqual([]);
  });
});

// ---- Storage and platform guard (vault-storage Requirements 1.3 to 1.8, 2.10, 10.2) ----

const SP_MODULES = ['storage', 'platform'] as const;

const SP_FORBIDDEN: ReadonlyArray<{ name: string; re: RegExp; allowIn?: string }> = [
  { name: 'Date.now', re: /\bDate\.now\b/ },
  { name: 'new Date() without arguments', re: /\bnew\s+Date\s*\(\s*\)/ },
  { name: 'Math.random', re: /\bMath\.random\b/ },
  { name: 'console.', re: /\bconsole\./ },
  { name: 'navigator.userAgent', re: /\bnavigator\.userAgent\b/ },
  { name: 'crypto.subtle outside storage/hash.ts', re: /\bcrypto\.subtle\b/, allowIn: 'storage/hash.ts' },
  { name: 'direct fetch( call', re: /\bfetch\s*\(/ },
  { name: 'fetch reference outside storage/memory/adapter.ts', re: /\bfetch\b/, allowIn: 'storage/memory/adapter.ts' },
  { name: 'hard-coded data folder or app name', re: /['"`]_[a-z][a-z0-9-]*\/?['"`]/ },
];

/** `file` is relative to src, with '/' separators. */
export function findStorageForbidden(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  stripSource(source, true)
    .split('\n')
    .forEach((line, i) => {
      for (const { name, re, allowIn } of SP_FORBIDDEN) {
        if (allowIn === file) continue;
        if (re.test(line)) findings.push({ file, line: i + 1, what: name });
      }
    });
  // The data-folder literal check needs the string contents, so run it on comment-stripped text.
  return findings.filter((f) => f.what !== 'hard-coded data folder or app name').concat(
    stripSource(source, false)
      .split('\n')
      .flatMap((line, i) => (/['"`]_[a-z][a-z0-9-]*\/?['"`]/.test(line) ? [{ file, line: i + 1, what: 'hard-coded data folder or app name' }] : [])),
  );
}

/** `file` is relative to src, for example `storage/memory/adapter.ts`. */
export function findStorageImportViolations(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const text = stripSource(source, false);
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
  const dirParts = file.split('/').slice(0, -1);
  const self = dirParts[0] ?? '';
  for (const m of text.matchAll(re)) {
    const spec = m[2]!;
    const line = text.slice(0, m.index).split('\n').length;
    if (spec === 'zod') continue;
    if (!spec.startsWith('.')) {
      findings.push({ file, line, what: `import "${spec}"` });
      continue;
    }
    const target: string[] = [...dirParts];
    for (const part of spec.split('/')) {
      if (part === '..') target.pop();
      else if (part !== '.' && part !== '') target.push(part);
    }
    const targetModule = target[0] ?? '';
    if (targetModule === self) continue;
    const last = target[target.length - 1]?.replace(/\.(js|ts)$/, '');
    const isEntry = target.length === 1 || (target.length === 2 && last === 'index');
    if (targetModule === 'core') {
      if (!isEntry) findings.push({ file, line, what: `import "${spec}" bypasses core index` });
    } else if (self === 'storage' && targetModule === 'platform') {
      findings.push({ file, line, what: `import "${spec}": storage must not import platform` });
    } else if (self === 'platform' && targetModule === 'storage') {
      if (!isEntry) findings.push({ file, line, what: `import "${spec}" bypasses storage index` });
    } else {
      findings.push({ file, line, what: `import "${spec}" leaves ${self}` });
    }
  }
  return findings;
}

const MUTATING_PREFIX = /^(remove|delete|rename|overwrite|truncate)/i;

export function findMutatingExports(source: string): string[] {
  const text = stripSource(source, true);
  const names: string[] = [];
  for (const m of text.matchAll(/\bexport\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g)) {
    names.push(m[1]!);
  }
  // Names in `export { a, b as c }` come from the unstripped text because strip keeps braces.
  for (const m of stripSource(source, false).matchAll(/\bexport\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of m[1]!.split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.push(name);
    }
  }
  return names.filter((n) => MUTATING_PREFIX.test(n));
}

describe('vault-storage foundation guard: storage/ and platform/', () => {
  const srcRoot = join(pkgRoot, 'src');
  const files = SP_MODULES.flatMap((mod) => {
    try {
      return walk(join(srcRoot, mod)).filter((f) => /\.tsx?$/.test(f));
    } catch {
      return [];
    }
  }).map((f) => ({ rel: relative(srcRoot, f).split('\\').join('/'), abs: f }));

  it('uses no clock, randomness, console, user-agent sniffing or stray network and crypto APIs', () => {
    const found = files.flatMap((f) => findStorageForbidden(f.rel, readFileSync(f.abs, 'utf8')));
    expect(found.map(fmt)).toEqual([]);
  });

  it('imports core only through its index and keeps storage and platform apart', () => {
    const found = files.flatMap((f) => findStorageImportViolations(f.rel, readFileSync(f.abs, 'utf8')));
    expect(found.map(fmt)).toEqual([]);
  });

  it('exports no remove, delete, rename, overwrite or truncate name from storage/index.ts', () => {
    const idx = join(srcRoot, 'storage', 'index.ts');
    expect(findMutatingExports(readFileSync(idx, 'utf8'))).toEqual([]);
  });

  it('self-test: planted violations are reported', () => {
    const bad = [
      'const a = Date.now();',
      'const b = new Date();',
      'const c = Math.random();',
      'console.log(x);',
      'navigator.userAgent;',
      'crypto.subtle.digest();',
      'fetch(u);',
      'const d = "_openimmi";',
    ].join('\n');
    const whats = findStorageForbidden('storage/x.ts', bad).map((f) => f.what);
    for (const w of ['Date.now', 'new Date() without arguments', 'Math.random', 'console.', 'navigator.userAgent', 'crypto.subtle outside storage/hash.ts', 'direct fetch( call', 'hard-coded data folder or app name']) {
      expect(whats, w).toContain(w);
    }
    expect(findStorageImportViolations('storage/a.ts', "import x from '../platform';").length).toBe(1);
    expect(findStorageImportViolations('storage/a.ts', "import x from '../core/dates';").length).toBe(1);
    expect(findStorageImportViolations('platform/a.ts', "import x from '../storage/errors';").length).toBe(1);
    expect(findStorageImportViolations('storage/a.ts', "import x from 'lodash';").length).toBe(1);
    expect(findMutatingExports('export function removeFile() {}\nexport { a as deleteIt, ok };').sort()).toEqual(['deleteIt', 'removeFile']);
  });

  it('self-test: clean fixtures pass', () => {
    const ok = [
      "import { z } from 'zod';",
      "import type { Vault } from '../core';",
      "import { h } from '../../core/index';",
      "import { a } from './errors';",
      'const d = new Date(ms);',
      'const s = crypto.subtle; // only allowed in hash.ts',
      '// console.log("x") Date.now()',
      'const e = deps.fetchFn(url);',
    ].join('\n');
    expect(findStorageForbidden('storage/hash.ts', ok)).toEqual([]);
    expect(findStorageImportViolations('storage/memory/adapter.ts', ok)).toEqual([]);
    expect(findStorageImportViolations('platform/a.ts', "import { A } from '../storage';")).toEqual([]);
    expect(findMutatingExports('export const addFile = 1;\nexport type { A, B };')).toEqual([]);
  });
});

// ---- Playground guard (vault-storage Requirements 17.1, 17.4, 17.5, 1.8) ----

describe('vault-storage guard: the dev-only playground stays out of the package and builds', () => {
  const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
    exports: Record<string, string>;
    files?: string[];
    scripts: Record<string, string>;
  };
  const playgroundFiles = walk(join(pkgRoot, 'playground'));

  it('has playground sources', () => {
    expect(playgroundFiles.some((f) => f.endsWith('index.html'))).toBe(true);
    expect(playgroundFiles.some((f) => f.endsWith('main.ts'))).toBe(true);
  });

  it('is absent from `exports` and the published `files`', () => {
    expect(Object.values(pkg.exports).filter((p) => /playground/i.test(p))).toEqual([]);
    expect(pkg.files).toEqual(['src']);
  });

  it('has no build script, and only the dev script mentions it', () => {
    expect(Object.keys(pkg.scripts)).not.toContain('build');
    const mentions = Object.entries(pkg.scripts).filter(([, v]) => /playground/.test(v)).map(([k]) => k);
    expect(mentions.sort()).toEqual(['playground', 'typecheck']);
    expect(pkg.scripts.playground).toMatch(/^vite --config playground\/vite\.config\.ts$/);
  });

  it('is not imported from src, so no build of the kit can reach it', () => {
    const hits = walk(join(pkgRoot, 'src'))
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /playground/i.test(readFileSync(f, 'utf8')))
      .map((f) => relative(pkgRoot, f));
    expect(hits).toEqual([]);
  });

  it('shows no console output and no domain words, and calls the picker only from click handlers', () => {
    const src = readFileSync(join(pkgRoot, 'playground', 'main.ts'), 'utf8');
    expect(stripSource(src, true)).not.toMatch(/\bconsole\./);
    // Only the controller's `pick()` and `reconnect()` (called inside `handlers`) may prompt.
    const code = stripSource(src, true);
    expect(code.match(/controller\.(pick|reconnect)\(\)/g)?.length).toBe(2);
    // The one real picker call sits behind the controller's gesture gate.
    expect(code.match(/\.showDirectoryPicker\(/g)?.length).toBe(1);
    expect(code.indexOf('if (!gesture) return')).toBeGreaterThan(-1);
    expect(code.indexOf('if (!gesture) return')).toBeLessThan(code.indexOf('.showDirectoryPicker('));
    expect(code).not.toMatch(/requestPermission\s*\(\s*\)/);
    const onLoad = code.slice(code.indexOf('loadHandle'));
    expect(onLoad).not.toMatch(/controller\.(pick|reconnect)\(/);
  });
});

// ---- News guard (news-feed Requirements 1.2, 1.4, 1.5, 1.6, 7.8, 18.1) ----
// Documented exceptions:
//  - refresh.ts and worker.ts may use `fetch` as an injected parameter (typed `fetch: typeof fetch`, or destructured from
//    the deps object) and call it, and may call `.fetch(` on an injected object (for example `env.ASSETS.fetch`).
//  - worker.ts alone may use `new Date()` with no arguments and pass the global `fetch` as a value, because the
//    scheduled wiring builds `now: () => new Date()` and `{ fetch }` for runScheduledRefresh (design, "scheduled").
//  - Host names: no domain literal in any string. Hosts come from the sources config, never from kit code.

const NEWS_FETCH_FILES = new Set(['news/refresh.ts', 'news/worker.ts']);
const NEWS_DOMAIN_LITERAL =
  /(?<![A-Za-z0-9_-])(?:[a-z0-9-]+\.)*(?:gov\.uk|co\.uk|ac\.uk|com|org|net|io|dev|app|eu|uk|ua|us|info|edu|gov)(?![A-Za-z0-9_-])/i;
const NEWS_ALLOWED_PACKAGES = new Set(['zod']);
const NEWS_FORBIDDEN_PACKAGE = /^(react|react-dom|react\/.*|@radix-ui\/.*|node:.*|fs|path|os|crypto|child_process|http|https|url|buffer|stream|util|cloudflare:.*|@cloudflare\/.*|wrangler|miniflare)$/;

/** `file` is relative to src, for example `news/refresh.ts`. */
export function findNewsForbidden(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const add = (line: number, what: string) => findings.push({ file, line, what });
  const noStrings = stripSource(source, true);
  noStrings.split('\n').forEach((line, i) => {
    const n = i + 1;
    if (/\bconsole\./.test(line)) add(n, 'console.');
    if (/\bDate\.now\b/.test(line)) add(n, 'Date.now');
    if (/\bMath\.random\b/.test(line)) add(n, 'Math.random');
    if (/\bnew\s+Date\s*\(\s*\)/.test(line) && file !== 'news/worker.ts') add(n, 'new Date() without arguments');
    if (/\b(?:globalThis|window|self)\s*\.\s*fetch\b/.test(line)) add(n, 'global fetch');
    if (/\b(?:localStorage|indexedDB|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/.test(line)) add(n, 'browser I/O API');
  });
  // fetch rules
  const allowed = NEWS_FETCH_FILES.has(file);
  const injected = allowed && /\bfetch\s*:\s*typeof\s+fetch\b|\{[^}]*\bfetch\b[^}]*\}\s*[:=)]/.test(noStrings);
  noStrings.split('\n').forEach((line, i) => {
    const n = i + 1;
    const bare = /(?<![.\w$])fetch\s*\(/.test(line);
    if (!allowed) {
      if (/(?<![.\w$])fetch\b(?!\s*:)/.test(line.replace(/\btypeof\s+fetch\b/g, ''))) add(n, 'fetch outside refresh.ts and worker.ts');
      if (/\.fetch\s*\(/.test(line)) add(n, 'fetch outside refresh.ts and worker.ts');
    } else if (bare && !injected) {
      add(n, 'fetch( call without an injected fetch parameter');
    }
  });
  // host names inside string literals
  const code = stripSource(source, false);
  for (const m of code.matchAll(/(['"`])(?:\\.|(?!\1)[^\\\n])*\1/g)) {
    if (NEWS_DOMAIN_LITERAL.test(m[0].slice(1, -1))) {
      add(code.slice(0, m.index).split('\n').length, 'host name literal');
    }
  }
  return findings;
}

/** `file` is relative to src. Other kit modules are reachable only through their index; storage, platform and ui never. */
export function findNewsImportViolations(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const text = stripSource(source, false);
  const re = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
  const dirParts = file.split('/').slice(0, -1);
  for (const m of text.matchAll(re)) {
    const spec = m[2]!;
    const line = text.slice(0, m.index).split('\n').length;
    if (!spec.startsWith('.')) {
      if (NEWS_FORBIDDEN_PACKAGE.test(spec) || !NEWS_ALLOWED_PACKAGES.has(spec)) findings.push({ file, line, what: `import "${spec}"` });
      continue;
    }
    const target: string[] = [...dirParts];
    for (const part of spec.split('/')) {
      if (part === '..') target.pop();
      else if (part !== '.' && part !== '') target.push(part);
    }
    const mod = target[0] ?? '';
    if (mod === 'news') continue;
    const last = target[target.length - 1]?.replace(/\.(js|ts)$/, '');
    const isEntry = target.length === 1 || (target.length === 2 && last === 'index');
    if (mod === 'storage' || mod === 'platform' || mod === 'ui') findings.push({ file, line, what: `import "${spec}": news must not import ${mod}` });
    else if (!isEntry) findings.push({ file, line, what: `import "${spec}" bypasses module index` });
  }
  return findings;
}

describe('news-feed foundation guard: src/news/', () => {
  const srcRoot = join(pkgRoot, 'src');
  const files = walk(join(srcRoot, 'news'))
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => ({ rel: relative(srcRoot, f).split('\\').join('/'), abs: f }));

  it('scans the news module', () => {
    expect(files.map((f) => f.rel)).toContain('news/index.ts');
  });
  it('uses no console, clock, randomness, host literal or stray fetch', () => {
    expect(files.flatMap((f) => findNewsForbidden(f.rel, readFileSync(f.abs, 'utf8'))).map(fmt)).toEqual([]);
  });
  it('imports only zod, news files and other kit modules through index, never storage, platform or ui', () => {
    expect(files.flatMap((f) => findNewsImportViolations(f.rel, readFileSync(f.abs, 'utf8'))).map(fmt)).toEqual([]);
  });
  it('contains no denylisted word', () => {
    const hits = files.flatMap((f) =>
      readFileSync(f.abs, 'utf8').split('\n').flatMap((l, i) => denylist.words.filter((w) => wordRegex(w).test(l)).map((w) => `${f.rel}:${i + 1} "${w}"`)),
    );
    expect(hits).toEqual([]);
  });

  it('self-test: planted violations are reported', () => {
    const bad = [
      'console.log(1);', 'Date.now();', 'Math.random();', 'const d = new Date();', 'globalThis.fetch(u);',
      "const u = 'https://www.gov.uk/x';", "const v = 'example.com';", 'fetch(u);',
    ].join('\n');
    const whats = findNewsForbidden('news/atom.ts', bad).map((f) => f.what);
    for (const w of ['console.', 'Date.now', 'Math.random', 'new Date() without arguments', 'global fetch', 'host name literal', 'fetch outside refresh.ts and worker.ts']) {
      expect(whats, w).toContain(w);
    }
    expect(findNewsForbidden('news/refresh.ts', 'fetch(u);').map((f) => f.what)).toEqual(['fetch( call without an injected fetch parameter']);
    for (const spec of ['react', 'node:fs', '@cloudflare/workers-types', 'cloudflare:workers', 'lodash', '../storage', '../platform/x', '../ui', '../core/dates']) {
      expect(findNewsImportViolations('news/a.ts', `import x from '${spec}';`).length, spec).toBe(1);
    }
  });
  it('self-test: clean fixtures and documented exceptions pass', () => {
    const ok = [
      "import { z } from 'zod';", "import { ok } from '../core';", "import { t } from '../i18n/index';", "import { a } from './types';",
      'const d = new Date(ms);', '// console.log(Date.now()) https://www.gov.uk', 'const s = "no host here";',
      'async function f(fetchFn: typeof fetch) { return fetchFn(u); }',
    ].join('\n');
    expect(findNewsForbidden('news/watched-pages.ts', ok)).toEqual([]);
    expect(findNewsImportViolations('news/a.ts', ok)).toEqual([]);
    const refresh = 'export function run(env: { fetch: typeof fetch }) { return env.fetch(u); }\nconst { fetch } = env;\nfetch(u);';
    expect(findNewsForbidden('news/refresh.ts', refresh)).toEqual([]);
    const worker = 'const now = () => new Date();\nenv.ASSETS.fetch(req);\nrun(s, { fetch, kv });';
    expect(findNewsForbidden('news/worker.ts', worker)).toEqual([]);
    expect(findNewsForbidden('news/refresh.ts', 'const now = new Date();').length).toBe(1);
  });
});
