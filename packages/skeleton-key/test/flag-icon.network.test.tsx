import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlagIcon, FlagProvider } from '../src/ui/primitives/flag-icon-view';

const CONFIGURED = ['GB', 'UA'] as const;
const CODES = [...CONFIGURED, 'zz', '', 'ABCDE'];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ui-P64 flag-icon: FlagIcon performs no network access', () => {
  // Feature: ui-visual-refresh, Property 5: Flag_Icon performs no network access
  it('ui-P64 flag-icon: rendering configured, unknown, empty and long codes triggers no fetch, XHR or image source', () => {
    // **Validates: Requirements 7.4, 14.4**
    const fetchSpy = vi.fn();
    const xhrSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('XMLHttpRequest', xhrSpy);

    const imageTags: string[] = [];
    const record = (name: string): void => {
      const tag = name.toLowerCase();
      if (tag === 'img' || tag === 'image') imageTags.push(tag);
    };
    const realCreate = document.createElement.bind(document);
    const realCreateNs = document.createElementNS.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((name: string, options?: ElementCreationOptions) => {
      record(name);
      return realCreate(name, options);
    }) as typeof document.createElement);
    vi.spyOn(document, 'createElementNS').mockImplementation(((ns: string, name: string, options?: ElementCreationOptions) => {
      record(name);
      return realCreateNs(ns, name, options);
    }) as typeof document.createElementNS);

    for (const code of CODES) {
      const { container } = render(
        <FlagProvider codes={CONFIGURED}>
          <FlagIcon code={code} />
        </FlagProvider>,
      );
      for (const el of Array.from(container.querySelectorAll('*'))) {
        for (const attr of ['src', 'href', 'xlink:href']) {
          expect(el.getAttribute(attr) ?? '').toBe('');
        }
      }
      cleanup();
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrSpy).not.toHaveBeenCalled();
    expect(imageTags).toEqual([]);
  });
});
