// Privacy panel news text and the same-origin network entry (Req 15.1, 15.2, 18.2).
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { freshIndexedDb, installNewsFake } from './support/news-ui';
import { mountApp } from './support/mount-app';
type Callback = (list: { getEntries(): PerformanceEntry[] }) => void;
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
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(0), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  return {
    emit: (names) =>
      act(() => {
        cb?.({ getEntries: () => names.map((name) => ({ name, initiatorType: 'fetch' }) as unknown as PerformanceEntry) });
      }),
  };
}
async function openPrivacy(config = fixtureAppConfig.twoTypes): Promise<void> {
  mountApp({ config, env: freshIndexedDb().env });
  fireEvent.click(await screen.findByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/privacy';
}
beforeEach(() => {
  resetSuggestedCountryForTest();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = '';
});
describe('Privacy panel news block', () => {
  it('explains /api/news, /api/where, no direct source contact and the host metadata', async () => {
    installNewsFake();
    await openPrivacy();
    await screen.findByRole('heading', { name: en['ui.privacy.news.heading'] });
    for (const key of ['ui.privacy.news.text', 'ui.privacy.news.api', 'ui.privacy.news.where', 'ui.privacy.news.sources'] as const) {
      expect(screen.getByText(en[key])).toBeTruthy();
    }
    expect(screen.getByText(en['ui.privacy.host'])).toBeTruthy();
  });
  it('omits the news block when config.news is null', async () => {
    installNewsFake();
    await openPrivacy(fixtureAppConfig.oneTypeNoNews);
    await screen.findByTestId('other-sites');
    expect(document.querySelector('[data-slot="privacy-news"]')).toBeNull();
    expect(document.querySelector('a[href="#/news"]')).toBeNull();
  });
  it('links to the News page from the news block only when news is on', async () => {
    installNewsFake();
    await openPrivacy();
    const link = await screen.findByRole('link', { name: en['ui.privacy.news.link'] });
    expect(link.getAttribute('href')).toBe('#/news');
    expect(link.closest('[data-slot="privacy-news"]')).not.toBeNull();
  });
  it('lists /api/news as a same-origin request with 0 other sites', async () => {
    const obs = stubObserver();
    installNewsFake();
    await openPrivacy();
    const total = await screen.findByTestId('other-sites');
    obs.emit([`${window.location.origin}/api/news?country=GB`]);
    await waitFor(() => expect(screen.getByText(window.location.origin)).toBeTruthy());
    expect(total.textContent).toContain(en['ui.privacy.thirdParty.none']);
    const group = screen.getByText(window.location.origin).closest('li');
    expect(group?.textContent).toContain(en['ui.privacy.monitor.thisSite']);
  });
});
