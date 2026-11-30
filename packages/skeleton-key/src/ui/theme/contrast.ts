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
  { scheme: 'light', status: 'overdue', fg: '#b42318', bg: '#fdeceb' },
  { scheme: 'light', status: 'due-soon', fg: '#8a5300', bg: '#fff3dc' },
  { scheme: 'light', status: 'upcoming', fg: '#1d5fa8', bg: '#e8f1fc' },
  { scheme: 'light', status: 'done', fg: '#2f6b3c', bg: '#e9f5ec' },
  { scheme: 'dark', status: 'overdue', fg: '#ff8a80', bg: '#3a1d1b' },
  { scheme: 'dark', status: 'due-soon', fg: '#f2b24c', bg: '#33270f' },
  { scheme: 'dark', status: 'upcoming', fg: '#7db4f0', bg: '#14263a' },
  { scheme: 'dark', status: 'done', fg: '#8fcb9b', bg: '#15291a' },
];
