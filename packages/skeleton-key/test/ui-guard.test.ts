import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { findBoundaryViolation } from '../src/ui/boundary-phrases';
import enMessages from '../src/i18n/locales/en.json';
import ukMessages from '../src/i18n/locales/uk.json';

const pkgRoot = join(import.meta.dirname, '..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const rel = (f: string) => relative(pkgRoot, f).split('\\').join('/');

/** Production sources of the UI and i18n modules (tests are excluded). */
const codeFiles = [...walk(join(pkgRoot, 'src', 'ui')), ...walk(join(pkgRoot, 'src', 'i18n'))].filter(
  (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
);
const cssFiles = walk(join(pkgRoot, 'src', 'ui')).filter((f) => f.endsWith('.css'));

export interface Finding {
  file: string;
  line: number;
  what: string;
}
const fmt = (f: Finding) => `${f.file}:${f.line} ${f.what}`;

function parse(file: string, source: string): ts.SourceFile {
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}
const lineOf = (sf: ts.SourceFile, node: ts.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

// ---- Allow-list (every entry is justified; extend only with a reason) ----
/** Attributes whose string value is shown to the user or read by assistive technology. */
const USER_FACING_ATTRS = new Set(['aria-label', 'aria-description', 'aria-placeholder', 'title', 'alt', 'placeholder', 'label']);
/**
 * String literals that look like sentences but are not user-facing.
 * Keep this empty unless a real case appears. Entry format: `file:text`.
 */
const STRING_ALLOW_LIST: ReadonlySet<string> = new Set<string>([]);
/**
 * Allow-listed attribute values. The ISO date format hint `YYYY-MM-DD` is a fixed
 * technical format (Requirement 4.9 stores ISO dates), the same in every locale, not prose.
 */
const FORMAT_HINT = /^[YMD]{1,4}(?:[-/.][YMD]{1,4})*$/;
/** JSX text that is punctuation or symbols only is allowed (no letters). */
const hasLetters = (s: string) => /\p{L}/u.test(s);
/** Sentence-like: starts with a capital, has at least two words. */
const SENTENCE_LIKE = /^\p{Lu}\p{L}*[,.:;!?]?(?:\s+[\p{L}\p{N}'’,.:;!?()-]+)+$/u;

export function findHardCodedStrings(file: string, source: string): Finding[] {
  const sf = parse(file, source);
  const out: Finding[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isJsxText(node)) {
      const text = node.getText(sf).trim();
      if (text !== '' && hasLetters(text)) out.push({ file, line: lineOf(sf, node), what: `JSX text "${text.slice(0, 30)}"` });
    }
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) || (ts.isJsxAttribute(node) && ts.isJsxNamespacedName(node.name))) {
      const name = node.name.getText(sf);
      const init = node.initializer;
      if (USER_FACING_ATTRS.has(name) && init) {
        const lit = ts.isStringLiteral(init) ? init : ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression) ? init.expression : undefined;
        if (lit && hasLetters(lit.text) && !FORMAT_HINT.test(lit.text)) out.push({ file, line: lineOf(sf, node), what: `${name}="${lit.text.slice(0, 30)}"` });
      }
    }
    if (ts.isStringLiteralLike(node) && !ts.isJsxAttribute(node.parent) && !ts.isLiteralTypeNode(node.parent)) {
      const text = node.text;
      if (SENTENCE_LIKE.test(text) && !STRING_ALLOW_LIST.has(`${file}:${text}`)) {
        out.push({ file, line: lineOf(sf, node), what: `string literal "${text.slice(0, 30)}"` });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

// ---- Colours ----
/** Files that define tokens. STATUS_TOKEN_PAIRS lives in theme/contrast.ts and mirrors the token files. */
const COLOUR_FILES = new Set(['src/ui/tokens.css', 'src/ui/tokens.dark.css', 'src/ui/theme/contrast.ts']);
const NAMED_COLOUR_PROP = /(?:^|[\s{;])(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|outline-color|fill|stroke)\s*:\s*(?:white|black|red|green|blue|yellow|orange|gray|grey|purple|pink)\b/i;

/**
 * Allow-listed lines (file, then a fragment of the line). The HEIC worker paints a white
 * page behind transparent pixels before JPEG encoding. That is image data, not theming,
 * and a worker has no access to CSS tokens.
 */
const COLOUR_LINE_ALLOW: ReadonlyArray<readonly [string, string]> = [['src/ui/preview/heic.worker.ts', "fillStyle = '#fff'"]];

export function findHardCodedColours(file: string, source: string): Finding[] {
  if (COLOUR_FILES.has(file)) return [];
  const out: Finding[] = [];
  source.split('\n').forEach((line, i) => {
    if (COLOUR_LINE_ALLOW.some(([f, frag]) => f === file && line.includes(frag))) return;
    // `&#x27;`-style entities and `#id` selectors in CSS are not colours: require hex digits only, 3/4/6/8 long.
    const hex = [...line.matchAll(/#([0-9a-fA-F]+)\b/g)].some((m) => [3, 4, 6, 8].includes(m[1]!.length) && (!file.endsWith('.css') || /[:\s(,]#/.test(line)));
    if (hex || /\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|hwb)\s*\(/.test(line) || NAMED_COLOUR_PROP.test(line)) {
      out.push({ file, line: i + 1, what: 'hard-coded colour' });
    }
  });
  return out;
}

// ---- console, innerHTML, app names, config comparisons ----
export function findConsole(file: string, source: string): Finding[] {
  const sf = parse(file, source);
  const out: Finding[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'console') {
      out.push({ file, line: lineOf(sf, n), what: 'console.*' });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

export function findInnerHtml(file: string, source: string): Finding[] {
  return source.split('\n').flatMap((l, i) => (/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(l) ? [{ file, line: i + 1, what: 'raw HTML injection' }] : []));
}

/** Built from parts so this file itself passes the domain-word guard. */
const APP_FOLDER_RE = new RegExp(['open' + 'immi', 'glove' + 'box'].map((n) => `_${n}`).join('|'), 'i');
export function findAppNames(file: string, source: string): Finding[] {
  return source.split('\n').flatMap((l, i) => (APP_FOLDER_RE.test(l) ? [{ file, line: i + 1, what: 'hard-coded data folder' }] : []));
}

const CONFIG_PROPS = new Set(['id', 'name', 'dataDir']);
const CMP_OPS = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);
const isConfigAccess = (n: ts.Node, sf: ts.SourceFile): boolean =>
  ts.isPropertyAccessExpression(n) && CONFIG_PROPS.has(n.name.text) && /config/i.test(n.expression.getText(sf));

export function findConfigComparisons(file: string, source: string): Finding[] {
  const sf = parse(file, source);
  const out: Finding[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isBinaryExpression(n) && CMP_OPS.has(n.operatorToken.kind)) {
      const lit = (x: ts.Node) => ts.isStringLiteralLike(x);
      if ((isConfigAccess(n.left, sf) && lit(n.right)) || (isConfigAccess(n.right, sf) && lit(n.left))) {
        out.push({ file, line: lineOf(sf, n), what: 'AppConfig id/name/dataDir compared to a literal' });
      }
    }
    if (ts.isSwitchStatement(n) && isConfigAccess(n.expression, sf)) {
      out.push({ file, line: lineOf(sf, n), what: 'switch on AppConfig id/name/dataDir' });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

describe('ui-guard: kit UI and i18n sources', () => {
  const sources = codeFiles.map((abs) => ({ file: rel(abs), text: readFileSync(abs, 'utf8') }));
  it('scans the ui and i18n sources', () => {
    expect(sources.length).toBeGreaterThan(20);
    expect(sources.some((s) => s.file.startsWith('src/i18n/'))).toBe(true);
    expect(sources.some((s) => s.file.endsWith('.tsx'))).toBe(true);
  });
  it('has no hard-coded user-facing strings or JSX text', () => {
    expect(sources.flatMap((s) => findHardCodedStrings(s.file, s.text)).map(fmt)).toEqual([]);
  });
  it('has no hard-coded colours outside the token files', () => {
    const all = [...sources, ...cssFiles.map((abs) => ({ file: rel(abs), text: readFileSync(abs, 'utf8') }))];
    expect(all.flatMap((s) => findHardCodedColours(s.file, s.text)).map(fmt)).toEqual([]);
  });
  it('has no console.* calls', () => {
    expect(sources.flatMap((s) => findConsole(s.file, s.text)).map(fmt)).toEqual([]);
  });
  it('has no dangerouslySetInnerHTML or innerHTML assignment', () => {
    expect(sources.flatMap((s) => findInnerHtml(s.file, s.text)).map(fmt)).toEqual([]);
  });
  it('names no app data folder', () => {
    expect(sources.flatMap((s) => findAppNames(s.file, s.text)).map(fmt)).toEqual([]);
  });
  it('never compares AppConfig id, name or dataDir with a literal', () => {
    expect(sources.flatMap((s) => findConfigComparisons(s.file, s.text)).map(fmt)).toEqual([]);
  });
});

describe('ui-guard: catalogue boundary phrases (Requirements 21.3, 21.5, 21.6, 2.13)', () => {
  for (const [locale, messages] of [['en', enMessages], ['uk', ukMessages]] as const) {
    it(`${locale} catalogue has no "you must", eligibility or government-host wording`, () => {
      const hits = Object.entries(messages as Record<string, string>).flatMap(([key, value]) => {
        const v = findBoundaryViolation(value);
        return v ? [`${locale}:${key} matches ${v}`] : [];
      });
      expect(hits).toEqual([]);
    });
  }
});

describe('ui-guard self-tests', () => {
  it('flags hard-coded strings, JSX text and user-facing attributes', () => {
    expect(findHardCodedStrings('a.tsx', 'const x = <p>Hello there</p>;').length).toBe(1);
    expect(findHardCodedStrings('a.tsx', 'const x = <img alt="Some picture" />;').length).toBe(1);
    expect(findHardCodedStrings('a.ts', 'const m = "Open the folder now";').length).toBe(1);
  });
  it('accepts keys, class names, punctuation and expressions', () => {
    const ok = 'const x = <p className="a b" data-x="y">{t("ui.key")}<span>•</span> / </p>; const k = "storage.error.X"; const c = "a b";';
    expect(findHardCodedStrings('a.tsx', ok)).toEqual([]);
  });
  it('flags colours but not token references', () => {
    expect(findHardCodedColours('a.css', 'a { color: #fff; }').length).toBe(1);
    expect(findHardCodedColours('a.ts', "const c = 'rgb(1,2,3)';").length).toBe(1);
    expect(findHardCodedColours('a.css', 'a { color: var(--sk-fg); } #root { margin: 0 }')).toEqual([]);
    expect(findHardCodedColours('src/ui/tokens.css', ':root { --a: #fff; }')).toEqual([]);
  });
  it('flags console, innerHTML, app folders and config comparisons', () => {
    expect(findConsole('a.ts', 'console.log(1)').length).toBe(1);
    expect(findInnerHtml('a.tsx', '<div dangerouslySetInnerHTML={x} />').length).toBe(1);
    expect(findAppNames('a.ts', `const d = '_${'open' + 'immi'}';`).length).toBe(1);
    expect(findConfigComparisons('a.ts', "if (config.id === 'x') {}").length).toBe(1);
    expect(findConfigComparisons('a.ts', "if ('x' !== config.dataDir) {}").length).toBe(1);
    expect(findConfigComparisons('a.ts', 'if (config.id === other.id) {}')).toEqual([]);
  });
  it('detects boundary phrases in two languages and government hosts', () => {
    for (const s of ['You must renew', 'you need to apply', 'You are eligible', 'Ви повинні подати', 'Вам потрібно', 'Ви маєте право', `see www.gov${'.uk'}/x`, `https://x.gov${'.ua'}/`]) {
      expect(findBoundaryViolation(s), s).toBeDefined();
    }
    for (const s of ['not affiliated with any government', 'Check the official guidance', 'Відкрити теку']) {
      expect(findBoundaryViolation(s), s).toBeUndefined();
    }
  });
});
