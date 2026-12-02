// News_Panel jsdom tests (Req 12.1, 12.2, 12.4, 12.5, 12.7 to 12.11, 18.2). Fetch is guarded; fakes are injected.
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { freshIndexedDb, installNewsFake, item, newsBody } from './support/news-ui';
import type { NewsItemFixture } from './support/news-ui';
import { mountApp } from './support/mount-app';
const config = fixtureAppConfig.twoTypes;
const many = (n: number): NewsItemFixture[] => Array.from({ length: n }, (_, i) => item(i + 1));
beforeEach(() => {
  resetSuggestedCountryForTest();
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
});
const panel = (): HTMLElement => document.querySelector('section.sk-news-panel') as HTMLElement;
describe('News_Panel states', () => {
  it('shows a busy loading state, then the items', async () => {
    let release: (r: Response) => void = () => undefined;
    const fake = installNewsFake({ news: () => new Promise<Response>((r) => (release = r)) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await waitFor(() => expect(fake.newsCalls()).toHaveLength(1));
    expect(panel().getAttribute('aria-busy')).toBe('true');
    expect(within(panel()).getByText(en['ui.news.loading'])).toBeTruthy();
    release(newsBody([item(1)]));
    await screen.findByText('Headline 1');
    expect(panel().getAttribute('aria-busy')).toBe('false');
  });
  it('shows the error with Try again, keeps the page usable, and retries', async () => {
    let n = 0;
    const fake = installNewsFake({ news: () => (n++ === 0 ? new Response('', { status: 503 }) : newsBody([item(1)])) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await screen.findByText(en['ui.news.error']);
    const alert = within(panel()).getByRole('alert');
    expect(alert.textContent).toContain(en['ui.news.error']);
    expect(screen.getByRole('link', { name: new RegExp(en['ui.news.back.welcome']) })).toBeTruthy();
    expect(screen.getByText(en['ui.disclaimer'].replace('{appName}', config.name))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en['ui.news.retry'] }));
    await screen.findByText('Headline 1');
    expect(fake.newsCalls()).toHaveLength(2);
  });
  it('treats a failed request (offline) as the error state', async () => {
    installNewsFake({ news: () => Promise.reject(new TypeError('offline')) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    expect(await screen.findByText(en['ui.news.error'])).toBeTruthy();
  });
  it('shows the unconfigured state', async () => {
    installNewsFake({ news: () => new Response(JSON.stringify({ items: [], configured: false }), { status: 200 }) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    expect(await screen.findByText(en['ui.news.unconfigured.title'])).toBeTruthy();
    expect(screen.getByText(en['ui.news.unconfigured.body'])).toBeTruthy();
  });
  it('shows the empty state', async () => {
    installNewsFake({ news: () => newsBody([]) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    expect(await screen.findByText(en['ui.news.empty.title'])).toBeTruthy();
  });
});
describe('News_Panel items', () => {
  it('requests exactly /api/news?country=<code> with no credentials', async () => {
    const seen: RequestInit[] = [];
    const fake = installNewsFake();
    const guarded = globalThis.fetch;
    globalThis.fetch = ((i: RequestInfo | URL, init?: RequestInit) => {
      if (init) seen.push(init);
      return guarded(i, init);
    }) as typeof fetch;
    try {
      mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
      await screen.findByText('Headline 1');
    } finally {
      globalThis.fetch = guarded;
    }
    expect(fake.newsCalls()).toEqual(['/api/news?country=XX']);
    const init = seen.find((s) => s.referrerPolicy === 'no-referrer');
    expect(init?.credentials).toBe('omit');
  });
  it('renders link attributes, the page-updated label, attribution and updated-at', async () => {
    installNewsFake({ news: () => newsBody([item(1), item(2, { kind: 'page-updated', source: 'watched:/x' })]) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    const link = (await screen.findByText('Headline 1')).closest('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://news.example/a/1');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.textContent).toContain(en['ui.news.external']);
    expect(screen.getAllByText(en['ui.news.pageUpdated'])).toHaveLength(1);
    expect(screen.getByText('Attribution line')).toBeTruthy();
    expect(panel().textContent).toContain('Last updated');
    expect(panel().textContent).toContain(en['ui.news.notAdvice']);
  });
  it('renders a hostile title and summary as text only', async () => {
    const hostile = '<img src=x onerror="alert(1)"><script>boom()</script>';
    installNewsFake({ news: () => newsBody([item(1, { title: hostile, summary: hostile })]) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await waitFor(() => expect(panel().textContent).toContain(hostile));
    expect(panel().querySelector('img, script')).toBeNull();
    expect(panel().querySelectorAll('[onerror]')).toHaveLength(0);
  });
  it('drops items whose link is not https', async () => {
    installNewsFake({ news: () => newsBody([item(1, { url: 'javascript:alert(1)' }), item(2)]) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await screen.findByText('Headline 2');
    expect(screen.queryByText('Headline 1')).toBeNull();
  });
  it('shows every item on the News screen and none on Welcome', async () => {
    installNewsFake({ news: () => newsBody(many(12)) });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await screen.findByText('Headline 1');
    expect(panel().querySelectorAll('.sk-news-item')).toHaveLength(12);
    act(() => {
      window.location.hash = '#/welcome';
    });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.welcome.title']));
    expect(document.querySelectorAll('.sk-news-item')).toHaveLength(0);
    expect(document.querySelector('[data-slot="news-link"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.nav.dashboard']));
    expect(document.querySelectorAll('.sk-news-item')).toHaveLength(0);
    expect(document.querySelector('[data-slot="news-link"]')).not.toBeNull();
  });
});
describe('config.news is null', () => {
  it('renders no panel and makes no request', async () => {
    const fake = installNewsFake();
    mountApp({ config: fixtureAppConfig.oneTypeNoNews, env: freshIndexedDb().env });
    await screen.findByRole('button', { name: en['ui.welcome.tryDemo'] });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    expect(document.querySelector('[data-slot="news"]')).toBeNull();
    act(() => {
      window.location.hash = '#/news';
    });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.notFound.title']));
    expect(document.querySelector('[data-slot="news"]')).toBeNull();
    expect(fake.calls).toEqual([]);
  });
});
