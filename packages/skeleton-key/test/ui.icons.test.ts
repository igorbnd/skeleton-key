import { describe, expect, it } from 'vitest';
import { GENERIC_ICON, ICON_NAMES, resolveIcon } from '../src/ui/icons.js';

describe('ui icon registry', () => {
  it('resolves every known name to a non-generic component', () => {
    for (const n of ICON_NAMES) expect(resolveIcon(n)).not.toBe(GENERIC_ICON);
  });
  it('falls back for unknown, undefined and prototype names', () => {
    for (const n of [undefined, '', 'nope', 'constructor', '__proto__', 'toString'])
      expect(resolveIcon(n)).toBe(GENERIC_ICON);
  });
});
