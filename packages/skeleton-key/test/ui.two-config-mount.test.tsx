// Two-config mount test (Req 7.7, 24.5, 24.6, 24.7). jsdom, no network.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { AppConfig, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { GENERIC_ICON } from '../src/ui/icons';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

// jsdom and Node use different Uint8Array classes; see ui.document-detail.test.tsx.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

// Distinct names and locale strings, same message keys.
const A_TERMS = ['Quillfeather', 'Zorblaxes', 'Zorblax', 'Wumpa'];
const B_TERMS = ['Marblethorn', 'Glimmerkins', 'Glimmerkin', 'Fnord'];

const configA: AppConfig = {
  ...fixtureAppConfig.twoTypes,
  name: 'Quillfeather',
  locales: { en: { 'm.alpha': 'Zorblax', 'm.alphas': 'Zorblaxes', 'm.beta': 'Wumpa', 'm.betas': 'Wumpas' } },
  // An icon name that is not in the registry.
  memberTypes: fixtureAppConfig.twoTypes.memberTypes.map((t) => ({ ...t, icon: 'no-such-icon' })),
};
const configB: AppConfig = {
  ...fixtureAppConfig.oneTypeNoNews,
  name: 'Marblethorn',
  locales: { en: { 'm.alpha': 'Glimmerkin', 'm.alphas': 'Glimmerkins' } },
};

function vaultFor(config: AppConfig, name: string): Vault {
  const v = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return { ...v, members: [{ id: 'm1', type: 'alpha', displayName: name, color: 'amber', fields: {} }] };
}

async function openMembers(config: AppConfig, member: string) {
  const m = mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(vaultFor(config, member)) } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/members';
  await screen.findByText(member);
  return m;
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('two configs, one kit', () => {
  it('shows no text of one config with the other, on Welcome and on Members (24.5)', async () => {
    const a1 = mountApp({ config: configA });
    expect(a1.container.textContent).toContain('Quillfeather');
    for (const t of B_TERMS) expect(document.body.textContent).not.toContain(t);
    cleanup();
    const b1 = mountApp({ config: configB });
    expect(b1.container.textContent).toContain('Marblethorn');
    for (const t of A_TERMS) expect(document.body.textContent).not.toContain(t);
    cleanup();

    await openMembers(configA, 'Ann');
    expect(document.body.textContent).toContain('Zorblaxes');
    for (const t of B_TERMS) expect(document.body.textContent).not.toContain(t);
    cleanup();
    window.location.hash = '';

    await openMembers(configB, 'Bo');
    expect(document.body.textContent).toContain('Glimmerkins');
    for (const t of A_TERMS) expect(document.body.textContent).not.toContain(t);
  });

  it('renders no news slot and makes no news request when news is null (7.7, 24.6)', async () => {
    const requested: string[] = [];
    const m = mountApp({ config: configB, requested });
    expect(m.container.querySelector('[data-slot="news"]')).toBeNull();
    expect(m.container.querySelector('[data-slot="news-link"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    for (const hash of ['#/dashboard', '#/settings', '#/privacy']) {
      window.location.hash = hash;
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeTruthy());
      expect(document.querySelector('[data-slot="news"]')).toBeNull();
      expect(document.querySelector('[data-slot="news-link"]')).toBeNull();
    }
    window.location.hash = '#/news';
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.notFound.title']));
    expect(document.querySelector('[data-slot="news"]')).toBeNull();
    expect(requested.some((u) => u.includes('/api/'))).toBe(false);
  });

  it('falls back to the generic icon for an unknown icon name (24.7)', async () => {
    await openMembers(configA, 'Ann');
    const heading = screen.getByRole('heading', { name: 'Zorblaxes' });
    const svg = heading.closest('section, div, li')?.querySelector('svg') ?? heading.parentElement?.querySelector('svg');
    expect(svg).not.toBeNull();
    const Generic = GENERIC_ICON;
    const ref = render(<Generic />).container.querySelector('svg');
    expect(svg?.innerHTML).toBe(ref?.innerHTML);
  });
});
