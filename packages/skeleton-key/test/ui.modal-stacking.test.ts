// Dialogs stack above the sticky header and scroll inside the viewport.
// jsdom does no layout, so this reads the kit stylesheet that sets the stacking order.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '..', 'src', 'ui', 'app', 'shell.css'), 'utf8');

/** Declarations of the first rule whose selector is exactly `selector`. */
function rule(selector: string): Record<string, string[]> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  expect(match, `rule ${selector}`).not.toBeNull();
  const out: Record<string, string[]> = {};
  for (const decl of (match?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim();
    (out[prop] ??= []).push(decl.slice(i + 1).trim());
  }
  return out;
}

const z = (selector: string): number => Number(rule(selector)['z-index']?.[0]);

describe('dialog stacking and scrolling', () => {
  it('puts the overlay and the dialog above the sticky header and the skip link', () => {
    expect(rule('.sk-header').position).toEqual(['sticky']);
    const header = z('.sk-header');
    const skip = z('.sk-skip-link');
    const overlay = z('.sk-modal-overlay');
    const dialog = z('.sk-modal');
    for (const n of [header, skip, overlay, dialog]) expect(Number.isInteger(n)).toBe(true);
    expect(overlay).toBeGreaterThan(Math.max(header, skip));
    expect(dialog).toBeGreaterThan(overlay);
  });

  it('keeps a tall dialog inside the viewport and scrollable', () => {
    const modal = rule('.sk-modal');
    expect(modal.position).toEqual(['fixed']);
    expect(modal.overflow).toEqual(['auto']);
    // A `vh` fallback first, then `dvh`, both leaving a margin.
    expect(modal['max-height']).toEqual(['calc(100vh - 2 * var(--sk-space-4))', 'calc(100dvh - 2 * var(--sk-space-4))']);
  });
});
