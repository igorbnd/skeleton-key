import { err, ok, type Result } from '../../core';

/** WCAG 2.x relative luminance of a `#rrggbb` colour. */
export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || m[1] === undefined) return Number.NaN;
  const n = parseInt(m[1], 16);
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio, between 1 and 21. Symmetric in its arguments. */
export function contrastRatio(fg: string, bg: string): number {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export type StatusName = 'overdue' | 'due-soon' | 'upcoming' | 'done';

export interface StatusTokenPair {
  readonly scheme: 'light' | 'dark';
  readonly status: StatusName;
  readonly fg: string;
  readonly bg: string;
}

/** Copied literally from tokens.css and tokens.dark.css. Update both together. */
export const STATUS_TOKEN_PAIRS: readonly StatusTokenPair[] = [
  { scheme: 'light', status: 'overdue', fg: '#a53f2a', bg: '#f8e6e0' },
  { scheme: 'light', status: 'due-soon', fg: '#8f5614', bg: '#f8ecd9' },
  { scheme: 'light', status: 'upcoming', fg: '#0e5a57', bg: '#e4efed' },
  { scheme: 'light', status: 'done', fg: '#1f6e41', bg: '#e2f2e7' },
  { scheme: 'dark', status: 'overdue', fg: '#f09a85', bg: '#3a1f19' },
  { scheme: 'dark', status: 'due-soon', fg: '#e8b25f', bg: '#35260f' },
  { scheme: 'dark', status: 'upcoming', fg: '#5fc2bb', bg: '#1b2f2d' },
  { scheme: 'dark', status: 'done', fg: '#7fcf98', bg: '#17291d' },
];

export type ContrastScheme = 'light' | 'dark';
/** Theme label used in reports: 'kit' for the default theme, or an app's own id. */
export type ContrastTheme = string;

export interface ContrastEntry {
  readonly scheme: ContrastScheme;
  readonly theme: ContrastTheme;
  readonly name: string;
  readonly fg: string;
  readonly bg: string;
  readonly minRatio: 3 | 4.5;
}

/** Token values of one scheme, keyed by CSS custom property name (`--sk-color-text`). */
export type TokenValues = Readonly<Record<string, string>>;

const PAGE_AND_SURFACES = ['bg', 'bg-deep', 'surface', 'surface-2'] as const;
const STATUSES: readonly StatusName[] = ['overdue', 'due-soon', 'upcoming', 'done'];

/**
 * Builds every required pair (Requirement 12.2, 12.3, 12.6) from one scheme's token values.
 * Throws when a token is missing or not `#rrggbb`, so a broken theme fails loudly.
 */
export function matrixFromTokens(
  theme: ContrastTheme,
  scheme: ContrastScheme,
  tokens: TokenValues,
): ContrastEntry[] {
  const out: ContrastEntry[] = [];
  const get = (name: string): string => {
    const v = tokens[`--sk-color-${name}`];
    if (v === undefined || !/^#[0-9a-f]{6}$/i.test(v)) {
      throw new Error(`${theme} ${scheme}: --sk-color-${name} is missing or not #rrggbb`);
    }
    return v;
  };
  const add = (fg: string, bg: string, minRatio: 3 | 4.5): void => {
    out.push({ scheme, theme, name: `--sk-color-${fg} on --sk-color-${bg}`, fg: get(fg), bg: get(bg), minRatio });
  };
  for (const text of ['text', 'text-secondary', 'text-muted']) {
    for (const bg of PAGE_AND_SURFACES) add(text, bg, 4.5);
  }
  add('accent', 'surface', 4.5);
  add('accent-contrast', 'accent', 4.5);
  add('accent-contrast', 'accent-hover', 4.5);
  for (const s of STATUSES) {
    add(`status-${s}-fg`, `status-${s}-bg`, 4.5);
    add(`status-${s}-fg`, 'bg', 4.5);
    add(`status-${s}-fg`, 'surface', 4.5);
  }
  add('nav-active-fg', 'nav-active-bg', 4.5);
  add('focus', 'bg', 3);
  add('focus', 'surface', 3);
  add('border-strong', 'bg', 3);
  add('border-strong', 'surface', 3);
  return out;
}

/** Copied literally from tokens.css and tokens.dark.css. Update both together. */
const KIT_TOKENS: Readonly<Record<ContrastScheme, TokenValues>> = {
  light: {
    '--sk-color-bg': '#f7f3ec',
    '--sk-color-bg-deep': '#efe8dc',
    '--sk-color-surface': '#fffdf9',
    '--sk-color-surface-2': '#fbf8f2',
    '--sk-color-text': '#1d2422',
    '--sk-color-text-secondary': '#3a423f',
    '--sk-color-text-muted': '#5c625c',
    '--sk-color-border-strong': '#8a8579',
    '--sk-color-accent': '#0e5a57',
    '--sk-color-accent-hover': '#0a4643',
    '--sk-color-accent-contrast': '#ffffff',
    '--sk-color-focus': '#0e5a57',
    '--sk-color-nav-active-bg': '#1d2422',
    '--sk-color-nav-active-fg': '#fffdf9',
  },
  dark: {
    '--sk-color-bg': '#171512',
    '--sk-color-bg-deep': '#100f0d',
    '--sk-color-surface': '#201d19',
    '--sk-color-surface-2': '#27231e',
    '--sk-color-text': '#f1ece2',
    '--sk-color-text-secondary': '#d6d0c4',
    '--sk-color-text-muted': '#a8a193',
    '--sk-color-border-strong': '#7d766a',
    '--sk-color-accent': '#5fc2bb',
    '--sk-color-accent-hover': '#80d3cc',
    '--sk-color-accent-contrast': '#0b1b1a',
    '--sk-color-focus': '#5fc2bb',
    '--sk-color-nav-active-bg': '#ece6da',
    '--sk-color-nav-active-fg': '#171512',
  },
};

function statusTokens(scheme: ContrastScheme): TokenValues {
  const out: Record<string, string> = {};
  for (const p of STATUS_TOKEN_PAIRS) {
    if (p.scheme !== scheme) continue;
    out[`--sk-color-status-${p.status}-fg`] = p.fg;
    out[`--sk-color-status-${p.status}-bg`] = p.bg;
  }
  return out;
}

/**
 * Every required pair of the kit default theme in both schemes. App themes build the same
 * pairs with `matrixFromTokens(appId, scheme, tokens)`.
 */
export const CONTRAST_MATRIX: ReadonlyArray<ContrastEntry> = (['light', 'dark'] as const).flatMap((scheme) =>
  matrixFromTokens('kit', scheme, { ...KIT_TOKENS[scheme], ...statusTokens(scheme) }),
);

/**
 * Checks every entry against its required ratio. The first failure is reported with the theme,
 * the scheme and the pair name (Requirement 12.5).
 */
export function checkContrastMatrix(entries: readonly ContrastEntry[]): Result<true, string> {
  for (const e of entries) {
    const ratio = contrastRatio(e.fg, e.bg);
    if (!(ratio >= e.minRatio)) {
      return err(`${e.theme} ${e.scheme}: ${e.name} is ${ratio.toFixed(2)}:1, needs ${e.minRatio}:1`);
    }
  }
  return ok(true);
}
