import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';

// Requirements 3.5, 16.1, 16.3.
const dir = new URL('./', import.meta.url);
const sources = readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
  .map((f) => ({ file: f, ast: ts.createSourceFile(f, readFileSync(new URL(f, dir), 'utf8'), ts.ScriptTarget.Latest, true) }));

const KEY_SHAPE = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)+$/;
const KEY_PROPS = new Set(['label', 'plural', 'officialNote', 'officialStaleNote', 'disclaimer']);

function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

describe('config guard', () => {
  it('has source files to inspect', () => {
    expect(sources.some((s) => s.file === 'config.ts')).toBe(true);
  });

  it('every label, plural, note and disclaimer value is a key-shaped string', () => {
    const config = sources.find((s) => s.file === 'config.ts')!.ast;
    const constants = new Map<string, string>();
    walk(config, (n) => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isStringLiteralLike(n.initializer)) {
        constants.set(n.name.text, n.initializer.text);
      }
    });
    const bad: string[] = [];
    let checked = 0;
    walk(config, (n) => {
      if (!ts.isPropertyAssignment(n) || !ts.isIdentifier(n.name) || !KEY_PROPS.has(n.name.text)) return;
      const init = n.initializer;
      // `label` also names plain strings in the object typed elsewhere; only string-valued ones are checked.
      let value: string | undefined;
      if (ts.isStringLiteralLike(init)) value = init.text;
      else if (ts.isIdentifier(init)) value = constants.get(init.text);
      checked++;
      if (value === undefined || !KEY_SHAPE.test(value)) bad.push(`${n.name.text}@${n.getStart(config)}`);
    });
    expect(checked).toBeGreaterThan(30);
    expect(bad).toEqual([]);
  });

  it('has no console.* calls', () => {
    const found: string[] = [];
    for (const { file, ast } of sources) {
      walk(ast, (n) => {
        if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'console') found.push(file);
      });
    }
    expect(found).toEqual([]);
  });

  it('makes no network calls', () => {
    const found: string[] = [];
    for (const { file, ast } of sources) {
      walk(ast, (n) => {
        if (ts.isIdentifier(n) && (n.text === 'fetch' || n.text === 'XMLHttpRequest')) found.push(`${file}:${n.text}`);
      });
    }
    expect(found).toEqual([]);
  });
});
