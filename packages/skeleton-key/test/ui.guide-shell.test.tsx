// Guide routing inside the Shell: reachable without a session, nav item with a session, back link target.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';

const config = fixtureAppConfig.twoTypes;
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('guide in the shell', () => {
  it('opens with no session, with the heading, no header nav and a back link to the welcome page', () => {
    const { container } = mountApp({ config, hash: '#/guide' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.guide.title']);
    expect(container.querySelector('header nav')).toBeNull();
    expect(screen.queryByRole('link', { name: en['ui.nav.guide'] })).toBeNull();
    expect(screen.getByRole('link', { name: new RegExp(en['ui.guide.back.welcome']) }).getAttribute('href')).toBe('#/welcome');
  });

  it('with a demo session shows a Guide nav item, marks it current and links back to the dashboard', async () => {
    const { container } = mountApp({ config });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(container.querySelector('header nav')).toBeTruthy());
    const header = container.querySelector('header') as HTMLElement;
    const link = [...header.querySelectorAll('a')].find((a) => a.textContent === en['ui.nav.guide']) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('#/guide');
    fireEvent.click(link);
    await waitFor(() => expect(link.getAttribute('aria-current')).toBe('page'));
    expect(screen.getByRole('link', { name: new RegExp(en['ui.guide.back.dashboard']) }).getAttribute('href')).toBe('#/dashboard');
    const items = [...header.querySelectorAll('nav a')].map((a) => a.textContent);
    // Guide, News, Privacy in that order (news-page Req 8.2).
    expect(items.indexOf(en['ui.nav.news'])).toBe(items.indexOf(en['ui.nav.guide']) + 1);
    expect(items.indexOf(en['ui.nav.privacy'])).toBe(items.indexOf(en['ui.nav.news']) + 1);
  });

  it('unknown screens are still not-found', () => {
    mountApp({ config, hash: '#/guides' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.notFound.title']);
  });
});
