import { act, cleanup, render } from '@testing-library/react';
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
  it('ui-P64 flag-icon: rendering configured, unknown, empty and long codes triggers no fetch, XHR or image source', async () => {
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
      // Let the provider's loading effect settle before inspecting the DOM.
      await act(async () => {
        await Promise.resolve();
      });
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

describe('flag-icon: FLAG_LOAD_FAILED text fallback', () => {
  it('renders the country name as text and reports only the code when the flag import rejects', async () => {
    // **Validates: Requirements 7.5**
    vi.resetModules();
    vi.doMock('country-flag-icons/react/3x2', () => {
      throw new Error('load failed');
    });
    const onError = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      const view = await import('../src/ui/primitives/flag-icon-view');
      const { container, getByText } = render(
        <view.FlagProvider codes={['GB']} onError={onError}>
          <view.FlagIcon code="GB" />
          <span>United Kingdom</span>
        </view.FlagProvider>,
      );
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(getByText('United Kingdom')).toBeTruthy();
      expect(container.querySelector('[data-flag]')?.getAttribute('data-flag')).toBe('fallback');
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith('FLAG_LOAD_FAILED');
      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
      expect(logSpy).not.toHaveBeenCalled();
    } finally {
      vi.doUnmock('country-flag-icons/react/3x2');
      vi.resetModules();
    }
  });
});
