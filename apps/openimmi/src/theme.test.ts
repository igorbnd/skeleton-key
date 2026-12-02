import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isDesignTokenName } from '@skeleton-key/kit/ui';
import { openImmiConfig } from './config';

// Requirements 9.1, 9.2, 9.3.
const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');

interface Rule { selector: string; decls: Record<string, string> }

function parseRules(source: string): Rule[] {
  const rules: Rule[] = [];
  // Innermost `selector { declarations }` blocks. An enclosing @media prefix cannot match: it contains `{`.
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = (m[1] ?? '').trim().replace(/^@media[^{]*$/, '');
    const decls: Record<string, string> = {};
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i < 0) continue;
      decls[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
    rules.push({ selector, decls });
  }
  return rules;
}

const rules = parseRules(stripped);
const REQUIRED = ['--sk-color-bg', '--sk-color-surface', '--sk-color-text', '--sk-color-accent', '--sk-color-accent-hover', '--sk-color-accent-contrast', '--sk-color-focus', '--sk-color-nav-active-bg', '--sk-color-nav-active-fg', '--sk-color-status-overdue-fg', '--sk-color-status-done-bg'];

function declsFor(predicate: (selector: string) => boolean): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rules) if (predicate(r.selector)) Object.assign(out, r.decls);
  return out;
}

describe('theme.css', () => {
  const light = declsFor((s) => (s.includes(`[data-theme='light']`) && !s.includes(`:not([data-theme='light'])`)) || s.includes(`:not([data-theme='dark'])`));
  const darkAttr = declsFor((s) => s.startsWith(`:root[data-theme='dark']`));
  const darkMedia = declsFor((s) => s.includes(`:not([data-theme='light'])`));

  it('overrides the same colour tokens in light, dark and prefers-color-scheme (9.1, 9.2)', () => {
    for (const block of [light, darkAttr, darkMedia]) {
      for (const name of REQUIRED) expect(block[name], name).toBeDefined();
      expect(Object.keys(block).sort()).toEqual(Object.keys(light).sort());
    }
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(darkAttr).toEqual(darkMedia);
  });

  it('config.theme stays empty so inline root styles never shadow the dark overrides (9.2)', () => {
    expect(light).not.toEqual({});
    expect(openImmiConfig.theme).toEqual({});
  });

  it('every custom property name is a kit design token (9.1)', () => {
    for (const r of rules) for (const name of Object.keys(r.decls)) expect(isDesignTokenName(name), name).toBe(true);
    for (const name of Object.keys(openImmiConfig.theme ?? {})) expect(isDesignTokenName(name), name).toBe(true);
  });

  it('has only :root selectors, no component selectors (9.1)', () => {
    for (const r of rules) expect(r.selector.startsWith(':root'), r.selector).toBe(true);
  });

  it('has no @import, remote url() or remote font reference (9.3)', () => {
    for (const bad of ['@import', 'url(http', 'url(//', 'url("http', "url('http", 'http://', 'https://', '@font-face']) {
      expect(css.includes(bad), bad).toBe(false);
    }
  });
});
