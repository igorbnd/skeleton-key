// Welcome screen and "Create recommended folders" smoke tests (Req 7, 6.7). jsdom, no network.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppConfig } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { templatePaths } from '../src/ui/screens/library/create-folders';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
const withTemplate: AppConfig = {
  ...fixtureAppConfig.twoTypes,
  locales: { en: { 't.basic': 'Basic set', 't.disc': 'Folder names are only suggestions.' } },
  folderTemplates: [
    {
      id: 'basic',
      label: 't.basic',
      folders: ['01 Group A', '02 Group B'],
      disclaimer: 't.disc',
      officialLink: 'https://example.org/guide',
    },
  ],
};
afterEach(() => {
  cleanup();
  window.location.hash = '';
});
describe('Welcome', () => {
  it('shows the promise, the mode with its reason and a disabled Open folder with the reason (7.1, 7.2, 7.4)', () => {
    mountApp({ config: withTemplate });
    expect(screen.getByText(en['ui.welcome.promise'])).toBeTruthy();
    expect(screen.getByText(en['platform.mode.NO_DIRECTORY_SUPPORT'])).toBeTruthy();
    const open = screen.getByRole('button', { name: en['ui.welcome.openFolder'] }) as HTMLButtonElement;
    expect(open.disabled).toBe(true);
    expect(open.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText(en['ui.welcome.demoOnly.explain'])).toBeTruthy();
    expect((screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('renders the hero, the callout actions, three cards, three steps and the footer disclaimer (5.2, 5.6, 5.7)', () => {
    const { container } = mountApp({ config: withTemplate });
    expect(screen.getByText(en['ui.welcome.eyebrow'])).toBeTruthy();
    expect(screen.getByText(en['ui.welcome.lead'])).toBeTruthy();
    const callout = container.querySelector('.sk-callout-card') as HTMLElement;
    expect(within(callout).getByRole('button', { name: en['ui.welcome.openFolder'] })).toBeTruthy();
    expect(within(callout).getByRole('button', { name: en['ui.welcome.tryDemo'] })).toBeTruthy();
    expect(container.querySelectorAll('.sk-welcome-cards > li')).toHaveLength(3);
    for (const key of ['mode', 'privacy', 'files'] as const) {
      expect(screen.getByText(en[`ui.welcome.card.${key}.title`])).toBeTruthy();
      expect(screen.getByText(en[`ui.welcome.card.${key}.chip`])).toBeTruthy();
    }
    expect(container.querySelectorAll('.sk-welcome-steps > li')).toHaveLength(3);
    for (const key of ['one', 'two', 'three'] as const) {
      expect(screen.getByText(en[`ui.welcome.steps.${key}.title`])).toBeTruthy();
    }
    const footer = container.querySelector('.sk-welcome-footer') as HTMLElement;
    expect(within(footer).getByText(en['ui.welcome.footer.privacy'])).toBeTruthy();
    const disclaimer = en['ui.welcome.footer.disclaimer'].replace('{appName}', withTemplate.name);
    expect(within(footer).getByText(disclaimer)).toBeTruthy();
  });
  it('shows no raw message keys on the screen (5.9, 14.3)', () => {
    const { container } = mountApp({ config: withTemplate });
    expect(container.textContent ?? '').not.toMatch(/\bui\.[a-z]+(\.[A-Za-z]+)+/);
  });
  it('renders the News_Slot only when news is configured, and requests nothing (7.7, 7.8)', () => {
    const a = mountApp({ config: fixtureAppConfig.twoTypes });
    expect(a.container.querySelector('[data-slot="news"]')).not.toBeNull();
    expect(a.requested).toEqual([]);
    cleanup();
    const b = mountApp({ config: fixtureAppConfig.oneTypeNoNews });
    expect(b.container.querySelector('[data-slot="news"]')).toBeNull();
    expect(b.requested).toEqual([]);
  });
  it('shows a loading state until the demo opens, then leaves Welcome (7.9)', async () => {
    mountApp({ config: withTemplate });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    expect(screen.getByText(en['ui.welcome.demoLoading'])).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    expect(screen.queryByText(en['ui.welcome.demoLoading'])).toBeNull();
  });
  it('shows the failure and keeps the actions when the manifest cannot be loaded (6.7)', async () => {
    mountApp({ config: withTemplate, fetch: () => Promise.reject(new Error('NETWORK_BLOCKED')) });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    expect(await screen.findByText(en['ui.welcome.demoFailed'])).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect((screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }) as HTMLButtonElement).disabled).toBe(false);
  });
});
describe('Create recommended folders', () => {
  const openEmptyLibrary = async (config: AppConfig) => {
    const m = mountApp({ config, hash: '#/library', fixtures: {} });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    window.location.hash = '#/library';
    await screen.findByText(en['ui.library.empty.title']);
    return m;
  };
  it('confirms with the disclaimer, the official link and the guidance phrase, then creates (7.10, 7.12)', async () => {
    await openEmptyLibrary(withTemplate);
    fireEvent.click(screen.getByRole('button', { name: en['ui.session.action.createFolders'] }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Folder names are only suggestions.')).toBeTruthy();
    const link = within(dialog).getByRole('link', { name: en['ui.officialNote.check'] });
    expect(link.getAttribute('href')).toBe('https://example.org/guide');
    expect(link.getAttribute('rel')).toContain('noopener');
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.createFolders.confirm'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(en['ui.createFolders.done'])).toBeTruthy();
  });
  it('is not offered when the config has no folder templates', async () => {
    await openEmptyLibrary({ ...withTemplate, folderTemplates: [] });
    expect(screen.queryByRole('button', { name: en['ui.session.action.createFolders'] })).toBeNull();
  });
  it('templatePaths builds RelPaths and rejects an invalid folder name', () => {
    expect(templatePaths({ id: 'x', label: 'x', folders: ['01 Group A', 'a//b'] })).toEqual(['01 Group A', 'a/b']);
    expect(templatePaths({ id: 'x', label: 'x', folders: ['..'] })).toBeNull();
  });
});
