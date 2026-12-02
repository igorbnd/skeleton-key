// Shell smoke tests (Req 5.5, 5.10, 27.4, 27.5, 27.6). jsdom, no network.
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';

const config = fixtureAppConfig.twoTypes;
const footerText = en['ui.disclaimer'].replace('{appName}', config.name);

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

const openDemo = async (): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
};

describe('shell smoke', () => {
  it('Welcome renders with the app name, heading and disclaimer footer', () => {
    mountApp({ config });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.welcome.title']);
    expect(screen.getByText(config.name)).toBeTruthy();
    expect(screen.getByText(footerText)).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('sets html[lang] and makes no request before the user acts', () => {
    const { requested } = mountApp({ config });
    expect(document.documentElement.lang).toBe('en');
    expect(requested).toEqual([]);
  });

  it.each(['dashboard', 'library', 'timeline', 'members'])(
    'protected route %s without a session shows Welcome',
    (screen_) => {
      mountApp({ config, hash: `#/${screen_}` });
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.welcome.title']);
      expect(screen.getByText(footerText)).toBeTruthy();
    },
  );

  it.each(['settings', 'privacy'])('open-access route %s renders without a session', (screen_) => {
    mountApp({ config, hash: `#/${screen_}` });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en[`ui.nav.${screen_}` as 'ui.nav.settings']);
    expect(screen.getByText(footerText)).toBeTruthy();
  });

  it('not-found renders with a link back to Welcome and the footer', () => {
    mountApp({ config, hash: '#/no/such/page' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.notFound.title']);
    expect(screen.getByRole('link', { name: en['ui.notFound.link.welcome'] })).toBeTruthy();
    expect(screen.getByText(footerText)).toBeTruthy();
  });

  it('opening the demo goes to the dashboard and the nav marks the current page', async () => {
    const { requested } = mountApp({ config });
    await openDemo();
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.nav.dashboard']),
    );
    const current = screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page');
    expect(current.map((a) => a.textContent)).toEqual([en['ui.nav.dashboard']]);
    // Only same-origin demo URLs were requested.
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.every((u) => u.startsWith('https://app.test/'))).toBe(true);
  });

  it('with a session and no news, the nav has 7 links and #/news is not-found', async () => {
    mountApp({ config: fixtureAppConfig.oneTypeNoNews });
    await openDemo();
    expect(document.querySelectorAll('header nav a')).toHaveLength(7);
    act(() => {
      window.location.hash = '#/news';
    });
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.notFound.title']),
    );
  });
  it.each(['dashboard', 'library', 'timeline', 'members', 'settings', 'privacy', 'news'])(
    'with a session, route %s renders and is the only aria-current link',
    async (target) => {
      mountApp({ config });
      await openDemo();
      act(() => {
        window.location.hash = `#/${target}`;
      });
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
          target === 'news' ? en['ui.news.title'] : en[`ui.nav.${target}` as 'ui.nav.dashboard'],
        ),
      );
      const current = screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page');
      expect(current).toHaveLength(1);
      expect(current[0]?.getAttribute('href')).toBe(`#/${target}`);
      expect(screen.getByText(footerText)).toBeTruthy();
    },
  );

  it('not-found with a session links to the dashboard and marks no nav link current', async () => {
    mountApp({ config });
    await openDemo();
    act(() => {
      window.location.hash = '#/nowhere';
    });
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.notFound.title']),
    );
    expect(screen.getByRole('link', { name: en['ui.notFound.link.dashboard'] })).toBeTruthy();
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('aria-current') === 'page')).toBe(false);
  });
});

describe('shell header, active pill and keyboard access', () => {
  const tagged = {
    ...config,
    tagline: 'app.tagline',
    locales: {
      ...config.locales,
      en: { ...config.locales['en'], 'app.tagline': 'Kept in order' },
    },
  } as unknown as typeof config;

  it('shows the tagline and its rule only when config.tagline is set', () => {
    const { container, unmount } = mountApp({ config: tagged });
    expect(container.querySelector('.sk-header-tagline')?.textContent).toBe('Kept in order');
    expect(container.querySelector('.sk-header-rule')?.getAttribute('aria-hidden')).toBe('true');
    unmount();
    cleanup();
    const plain = mountApp({ config });
    expect(plain.container.querySelector('.sk-header-tagline')).toBeNull();
    expect(plain.container.querySelector('.sk-header-rule')).toBeNull();
  });

  it('marks only the active nav link with aria-current and the pill class', async () => {
    const { container } = mountApp({ config });
    await openDemo();
    await waitFor(() => expect(container.querySelector('.sk-nav-pill-active')).toBeTruthy());
    const active = container.querySelectorAll('.sk-nav a.sk-nav-pill-active');
    expect(active).toHaveLength(1);
    expect(active[0]?.getAttribute('aria-current')).toBe('page');
    expect(container.querySelectorAll('.sk-nav a[aria-current="page"]')).toHaveLength(1);
  });

  it('keeps every nav link keyboard reachable (native anchors, no negative tabindex)', async () => {
    const { container } = mountApp({ config });
    await openDemo();
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('.sk-nav a'));
    expect(links.length).toBe(8);
    for (const a of links) {
      expect(a.getAttribute('href')).toMatch(/^#\//);
      expect(a.tabIndex).toBeGreaterThanOrEqual(0);
      a.focus();
      expect(document.activeElement).toBe(a);
    }
  });

  it('declares a sticky header in the shell stylesheet', () => {
    const css = readFileSync(resolve(__dirname, '../src/ui/app/shell.css'), 'utf8');
    expect(/\.sk-header\s*\{[^}]*position:\s*sticky/.test(css)).toBe(true);
  });

  it('renders no inline style attributes or style elements in the shell', async () => {
    const { container } = mountApp({ config: tagged });
    await openDemo();
    const header = container.querySelector('.sk-header');
    expect(header?.querySelectorAll('[style]')).toHaveLength(0);
    expect(header?.querySelectorAll('style')).toHaveLength(0);
    expect(container.querySelectorAll('.sk-app [style]')).toHaveLength(0);
  });
});
