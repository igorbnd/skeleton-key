// Shell smoke tests (Req 5.5, 5.10, 27.4, 27.5, 27.6). jsdom, no network.
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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

  it.each(['dashboard', 'library', 'timeline', 'members', 'settings', 'privacy'])(
    'with a session, route %s renders and is the only aria-current link',
    async (target) => {
      mountApp({ config });
      await openDemo();
      act(() => {
        window.location.hash = `#/${target}`;
      });
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
          en[`ui.nav.${target}` as 'ui.nav.dashboard'],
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
