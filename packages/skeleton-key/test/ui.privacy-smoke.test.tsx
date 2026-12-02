// Privacy panel smoke tests (Req 20.8, 20.9, 20.11, 27.4) with a stubbed PerformanceObserver.
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';

type Callback = (list: { getEntries(): PerformanceEntry[] }) => void;

/** Installs a fake observer and returns a function that delivers entries to the panel. */
function stubObserver(): { emit: (names: string[]) => void } {
  let cb: Callback | null = null;
  class FakeObserver {
    static supportedEntryTypes = ['resource'];
    constructor(c: Callback) {
      cb = c;
    }
    observe(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal('PerformanceObserver', FakeObserver);
  return {
    emit: (names) =>
      act(() => {
        cb?.({ getEntries: () => names.map((name) => ({ name, initiatorType: 'fetch' }) as unknown as PerformanceEntry) });
      }),
  };
}

async function openPrivacy(): Promise<void> {
  mountApp({ config: fixtureAppConfig.twoTypes });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/privacy';
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('Privacy panel smoke', () => {
  it('shows 0 other-site requests, then a count when a foreign origin arrives', async () => {
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(0), 0));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    const obs = stubObserver();
    await openPrivacy();
    const total = await screen.findByTestId('other-sites');
    expect(total.textContent).toContain(en['ui.privacy.thirdParty.none']);

    obs.emit([`${window.location.origin}/a.js`, 'https://other.example/x.png']);
    await waitFor(() => expect(screen.getByTestId('other-sites').textContent).toContain('1 request to another site'));
    expect(screen.getByText('https://other.example')).toBeTruthy();
  });

  it('renders the unsupported state when PerformanceObserver is absent', async () => {
    vi.stubGlobal('PerformanceObserver', undefined);
    await openPrivacy();
    expect(await screen.findByText(en['ui.error.NETWORK_MONITOR_UNSUPPORTED'])).toBeTruthy();
    expect(screen.queryByTestId('other-sites')).toBeNull();
  });
  it('links to the guide from "Where your data lives"', () => {
    mountApp({ config: fixtureAppConfig.twoTypes, hash: '#/privacy' });
    expect(screen.getByRole('link', { name: en['ui.privacy.guideLink'] }).getAttribute('href')).toBe('#/guide');
  });
});
