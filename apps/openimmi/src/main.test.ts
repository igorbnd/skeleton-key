import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const file = join(import.meta.dirname, 'main.tsx');
const text = readFileSync(file, 'utf8');
const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

describe('main.tsx', () => {
  it('has fewer than 20 lines', () => {
    expect(text.trimEnd().split('\n').length).toBeLessThan(20);
  });

  it('has no JSX text and no string literals beyond import specifiers and the error code', () => {
    const jsxText: string[] = [];
    const strings: string[] = [];
    walk(source, (n) => {
      if (ts.isJsxText(n) && n.text.trim() !== '') jsxText.push(n.text);
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        if (!(ts.isImportDeclaration(n.parent) && n.parent.moduleSpecifier === n)) strings.push(n.text);
      }
    });
    expect(jsxText).toEqual([]);
    expect([...new Set(strings)]).toEqual(['SERVICE_WORKER_UNAVAILABLE']);
  });

  it('writes nothing to the console', () => {
    expect(text).not.toMatch(/\bconsole\b/);
  });
});
