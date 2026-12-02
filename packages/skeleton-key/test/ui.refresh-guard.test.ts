import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const pkgRoot = join(import.meta.dirname, '..');
const uiRoot = join(pkgRoot, 'src/ui');
const TOKEN_FILES = new Set(['tokens.css', 'tokens.dark.css']);
const MAX_MS = 150;
const MOTION_PROPS = new Set(['opacity', 'transform']);

type Finding = { rule: string; detail: string };

const stripCssComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');

/** Replaces the body of every `@media (prefers-reduced-motion ...)` block with spaces. */
export function blankReducedMotion(css: string): string {
  const re = /@media[^{]*prefers-reduced-motion[^{]*\{/g;
  let out = css;
  let m: RegExpExecArray | null;
  while ((m = re.exec(out)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < out.length && depth > 0) {
      if (out[i] === '{') depth++;
      else if (out[i] === '}') depth--;
      i++;
    }
    out = out.slice(0, m.index) + ' '.repeat(i - m.index) + out.slice(i);
  }
  return out;
}

const toMs = (t: string): number => (t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000);
const TIME = /^-?\d*\.?\d+m?s$/;

function splitTop(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function checkTimes(tokens: string[], findings: Finding[], decl: string) {
  for (const t of tokens) {
    if (TIME.test(t) && toMs(t) > MAX_MS) findings.push({ rule: 'motion-duration', detail: `${decl}: ${t}` });
  }
}

export function scanCss(source: string, fileName: string): Finding[] {
  const findings: Finding[] = [];
  const css = blankReducedMotion(stripCssComments(source));
  const tokenFile = TOKEN_FILES.has(fileName);
  if (!tokenFile) {
    for (const m of css.matchAll(/:\s*[^;{}]*?(#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\()/g)) {
      findings.push({ rule: 'colour-literal', detail: m[1] ?? '' });
    }
  }
  if (/<style\b/i.test(css)) findings.push({ rule: 'style-element', detail: fileName });
  const decl = /(?:^|[;{\s])(transition(?:-[a-z-]+)?|animation(?:-[a-z-]+)?)\s*:\s*([^;}]+)/g;
  for (const m of css.matchAll(decl)) {
    const prop = m[1] ?? '';
    const value = (m[2] ?? '').trim();
    if (value === 'none' || value === 'inherit' || value === 'initial') continue;
    if (prop.startsWith('animation')) {
      // A looping loader that only rotates is the single permitted long animation.
      if (/\binfinite\b/.test(value) && !/-/.test(prop.slice('animation'.length)) ) continue;
      checkTimes(value.split(/[\s,]+/), findings, `${prop}`);
      continue;
    }
    if (prop === 'transition-duration' || prop === 'transition-delay') {
      checkTimes(value.split(/[\s,]+/), findings, prop);
      continue;
    }
    if (prop === 'transition-property') {
      for (const p of splitTop(value)) {
        if (!MOTION_PROPS.has(p)) findings.push({ rule: 'motion-property', detail: `${prop}: ${p}` });
      }
      continue;
    }
    if (prop === 'transition') {
      for (const layer of splitTop(value)) {
        const toks = layer.split(/\s+/);
        checkTimes(toks, findings, prop);
        const name = toks.find((t) => !TIME.test(t) && !/^(ease|ease-in|ease-out|ease-in-out|linear)$/.test(t) && !t.includes('('));
        if (name && !MOTION_PROPS.has(name)) findings.push({ rule: 'motion-property', detail: `${prop}: ${name}` });
      }
    }
  }
  return findings;
}

export function scanTsx(source: string): Finding[] {
  const findings: Finding[] = [];
  if (/\bstyle\s*=/.test(source)) findings.push({ rule: 'inline-style', detail: 'style=' });
  if (/<style\b/i.test(source)) findings.push({ rule: 'style-element', detail: '<style' });
  for (const m of source.matchAll(/['"`](#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([^'"`]*)['"`]?/g)) {
    findings.push({ rule: 'colour-literal', detail: m[1] ?? '' });
  }
  return findings;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe('ui-refresh guard: colour literals, inline styles and motion', () => {
  it('kit UI sources contain no violations', () => {
    const problems: string[] = [];
    for (const file of walk(uiRoot)) {
      const rel = relative(pkgRoot, file).split('\\').join('/');
      const name = file.split('/').pop() ?? '';
      let found: Finding[] = [];
      if (file.endsWith('.css')) found = scanCss(readFileSync(file, 'utf8'), name);
      else if (file.endsWith('.tsx')) found = scanTsx(readFileSync(file, 'utf8'));
      for (const f of found) problems.push(`${rel}: ${f.rule} (${f.detail})`);
    }
    expect(problems).toEqual([]);
  });

  describe('planted-violation self-tests', () => {
    const rules = (fs: Finding[]) => fs.map((f) => f.rule);
    it('flags hex, rgb and hsl literals outside token files', () => {
      expect(rules(scanCss('.a { color: #fff; }', 'x.css'))).toContain('colour-literal');
      expect(rules(scanCss('.a { background: rgba(0,0,0,.5); }', 'x.css'))).toContain('colour-literal');
      expect(rules(scanCss('.a { color: hsl(1 2% 3%); }', 'x.css'))).toContain('colour-literal');
    });
    it('allows colour literals in token files and ignores id selectors', () => {
      expect(scanCss(':root { --x: #fff; --s: rgba(0,0,0,.1); }', 'tokens.css')).toEqual([]);
      expect(scanCss('#abc { margin: 0; }', 'x.css')).toEqual([]);
    });
    it('flags inline styles and style elements in TSX and CSS', () => {
      expect(rules(scanTsx('<div style={{ color: "red" }} />'))).toContain('inline-style');
      expect(rules(scanTsx('<style>a{}</style>'))).toContain('style-element');
      expect(rules(scanTsx('const c = "#ff0000";'))).toContain('colour-literal');
    });
    it('flags transitions over 150ms or on other properties', () => {
      expect(rules(scanCss('.a { transition: opacity 300ms ease; }', 'x.css'))).toContain('motion-duration');
      expect(rules(scanCss('.a { transition: background 100ms; }', 'x.css'))).toContain('motion-property');
      expect(rules(scanCss('.a { transition-property: color; }', 'x.css'))).toContain('motion-property');
      expect(rules(scanCss('.a { animation: fade 400ms ease; }', 'x.css'))).toContain('motion-duration');
    });
    it('allows short opacity/transform motion and reduced-motion overrides', () => {
      expect(scanCss('.a { transition: opacity 120ms ease, transform 120ms ease; }', 'x.css')).toEqual([]);
      expect(scanCss('@media (prefers-reduced-motion: reduce) { * { transition: all 1s !important; } }', 'x.css')).toEqual([]);
    });
  });
});
