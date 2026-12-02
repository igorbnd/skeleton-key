import type { UiErrorCode } from '../errors';

/** The fixed set of custom properties `AppConfig.theme` may set. */
export const DESIGN_TOKEN_NAMES = [
  '--sk-color-bg',
  '--sk-color-bg-deep',
  '--sk-color-surface',
  '--sk-color-surface-2',
  '--sk-color-text',
  '--sk-color-text-secondary',
  '--sk-color-text-muted',
  '--sk-color-border',
  '--sk-color-border-strong',
  '--sk-color-accent',
  '--sk-color-accent-hover',
  '--sk-color-accent-soft',
  '--sk-color-accent-faint',
  '--sk-color-accent-contrast',
  '--sk-color-focus',
  '--sk-color-nav-active-bg',
  '--sk-color-nav-active-fg',
  '--sk-color-status-overdue-fg',
  '--sk-color-status-overdue-bg',
  '--sk-color-status-due-soon-fg',
  '--sk-color-status-due-soon-bg',
  '--sk-color-status-upcoming-fg',
  '--sk-color-status-upcoming-bg',
  '--sk-color-status-done-fg',
  '--sk-color-status-done-bg',
  '--sk-space-1',
  '--sk-space-2',
  '--sk-space-3',
  '--sk-space-4',
  '--sk-space-5',
  '--sk-space-6',
  '--sk-space-7',
  '--sk-space-8',
  '--sk-radius-sm',
  '--sk-radius-md',
  '--sk-radius-lg',
  '--sk-radius-card',
  '--sk-radius-pill',
  '--sk-elevation-1',
  '--sk-elevation-2',
  '--sk-shadow-low',
  '--sk-shadow-soft',
  '--sk-shadow-accent',
  '--sk-font-sans',
  '--sk-font-display',
  '--sk-eyebrow-tracking',
  '--sk-motion-duration',
  '--sk-motion-ease',
] as const;

export type DesignTokenName = (typeof DESIGN_TOKEN_NAMES)[number];

const TOKEN_SET: ReadonlySet<string> = new Set(DESIGN_TOKEN_NAMES);

export function isDesignTokenName(name: string): name is DesignTokenName {
  return TOKEN_SET.has(name);
}

/** The minimal slice of an element that `applyTheme` needs: the CSSOM setter only. */
export interface ThemeTarget {
  readonly style: { setProperty(name: string, value: string): void };
}

/**
 * Applies known tokens through `style.setProperty` (CSSOM, never a style attribute string
 * or a `<style>` element). Unknown names are skipped and reported by code only.
 * Returns the names that were applied.
 */
export function applyTheme(
  target: ThemeTarget,
  theme: Readonly<Record<string, string>>,
  onInvalid?: (code: UiErrorCode) => void,
): DesignTokenName[] {
  const applied: DesignTokenName[] = [];
  for (const [name, value] of Object.entries(theme)) {
    if (isDesignTokenName(name)) {
      target.style.setProperty(name, value);
      applied.push(name);
    } else {
      onInvalid?.('INVALID_THEME_TOKEN');
    }
  }
  return applied;
}
