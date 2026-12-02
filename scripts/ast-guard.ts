import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

// Shared AST checks for the per-app guard tests. Findings carry a code, a relative file and a line
// number only, never source text.
export type GuardFinding = { code: string; file: string; line: number };

const FORBIDDEN_NETWORK = new Set(['fetch', 'XMLHttpRequest', 'sendBeacon']);
const KIT_ENTRIES = new Set(['', 'core', 'storage', 'platform', 'ui', 'i18n', 'news']);
const SOURCE_DIRS = ['src', 'worker', 'scripts'];

export function listAppSources(appDir: string): string[] {
  const out: string[] = [];
  for (const sub of SOURCE_DIRS) {
    const root = path.join(appDir, sub);
    if (!existsSync(root)) continue;
    for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (/\.(ts|tsx|mts)$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith('.d.ts')) out.push(path.join(root, f));
    }
  }
  return out.sort();
}

function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
}

function lineOf(sf: ts.SourceFile, n: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
}

export function findNetworkAndConsole(appDir: string): GuardFinding[] {
  const found: GuardFinding[] = [];
  for (const file of listAppSources(appDir)) {
    const sf = parse(file);
    const rel = path.relative(appDir, file);
    walk(sf, (n) => {
      if (ts.isIdentifier(n)) {
        if (FORBIDDEN_NETWORK.has(n.text)) found.push({ code: `NETWORK_${n.text.toUpperCase()}`, file: rel, line: lineOf(sf, n) });
        else if (n.text === 'console') found.push({ code: 'CONSOLE_CALL', file: rel, line: lineOf(sf, n) });
      }
    });
  }
  return found;
}

function specifiers(sf: ts.SourceFile): { spec: string; node: ts.Node }[] {
  const out: { spec: string; node: ts.Node }[] = [];
  walk(sf, (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      out.push({ spec: n.moduleSpecifier.text, node: n });
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const a = n.arguments[0];
      if (a && ts.isStringLiteralLike(a)) out.push({ spec: a.text, node: n });
    }
  });
  return out;
}

/** Imports that reach another app, or a kit path that is not a public entry point. */
export function findBoundaryImports(appDir: string, repoRoot: string): GuardFinding[] {
  const found: GuardFinding[] = [];
  const appsRoot = path.join(repoRoot, 'apps') + path.sep;
  const kitRoot = path.join(repoRoot, 'packages', 'skeleton-key') + path.sep;
  const ownApp = appDir + path.sep;
  for (const file of listAppSources(appDir)) {
    const sf = parse(file);
    const rel = path.relative(appDir, file);
    for (const { spec, node } of specifiers(sf)) {
      const line = lineOf(sf, node);
      const kit = /^@skeleton-key\/kit(?:\/(.*))?$/.exec(spec);
      if (kit) {
        if (!KIT_ENTRIES.has(kit[1] ?? '')) found.push({ code: 'KIT_INTERNAL_IMPORT', file: rel, line });
      } else if (spec.startsWith('.')) {
        const target = path.resolve(path.dirname(file), spec) + path.sep;
        if (target.startsWith(kitRoot)) found.push({ code: 'KIT_INTERNAL_IMPORT', file: rel, line });
        else if (target.startsWith(appsRoot) && !target.startsWith(ownApp)) found.push({ code: 'CROSS_APP_IMPORT', file: rel, line });
      } else if (/(^|\/)apps\/|^openimmi$|^glovebox$/.test(spec)) {
        found.push({ code: 'CROSS_APP_IMPORT', file: rel, line });
      } else if (/packages\/skeleton-key/.test(spec)) {
        found.push({ code: 'KIT_INTERNAL_IMPORT', file: rel, line });
      }
    }
  }
  return found;
}
