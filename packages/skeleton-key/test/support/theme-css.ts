import { readFileSync } from 'node:fs';
import { matrixFromTokens } from '../../src/ui/theme/contrast';
import type { ContrastEntry, ContrastTheme, TokenValues } from '../../src/ui/theme/contrast';

/** Declarations of every rule whose selector starts with `selectorStart`, merged in order. */
export function tokensFromCss(css: string, selectorStart: string): TokenValues {
  const out: Record<string, string> = {};
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!(m[1] ?? '').trim().startsWith(selectorStart)) continue;
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i >= 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

/**
 * Required contrast pairs of an app theme. Light values fall back to the kit defaults the
 * theme does not override, so `base` must be the kit's tokens for that scheme.
 */
export function appThemeMatrix(
  theme: Exclude<ContrastTheme, 'kit'>,
  themeCssPath: URL,
  base: Readonly<Record<'light' | 'dark', TokenValues>>,
): ContrastEntry[] {
  const css = readFileSync(themeCssPath, 'utf8');
  return (['light', 'dark'] as const).flatMap((scheme) =>
    matrixFromTokens(theme, scheme, { ...base[scheme], ...tokensFromCss(css, `:root[data-theme='${scheme}']`) }),
  );
}
