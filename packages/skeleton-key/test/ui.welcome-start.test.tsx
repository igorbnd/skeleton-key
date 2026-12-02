// "Where do I start?" block (jsdom, no session, no network).
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';

const config = fixtureAppConfig.twoTypes;
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('welcome start block', () => {
  it('renders without a session, shows the data folder, links to the guide, makes no request', () => {
    const requested: string[] = [];
    const { container } = mountApp({ config, requested });
    expect(screen.getByRole('heading', { name: en['ui.welcome.start.title'] })).toBeTruthy();
    expect(screen.getByText(en['ui.welcome.start.line2'].replace('{dataDir}', config.dataDir))).toBeTruthy();
    expect(screen.getByRole('link', { name: new RegExp(en['ui.welcome.start.link']) }).getAttribute('href')).toBe('#/guide');
    expect(requested).toEqual([]);
    // Placed after the hero and before the cards; the numbered steps list is unchanged.
    const order = [...container.querySelectorAll('.sk-welcome-hero, .sk-welcome-start, .sk-welcome-cards')].map((e) => e.className);
    expect(order.map((c) => c.split(' ').find((x) => x.startsWith('sk-welcome-')))).toEqual(['sk-welcome-hero', 'sk-welcome-start', 'sk-welcome-cards']);
    expect(container.querySelectorAll('.sk-welcome-steps > li')).toHaveLength(3);
  });
});
