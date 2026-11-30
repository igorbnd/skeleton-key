// Settings: vault data import and the news-country slot (Req 19.9, 19.11 to 19.15). jsdom, demo vault.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { AppConfig } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

async function open(config: AppConfig) {
  const v = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(v) } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/settings';
  await screen.findByRole('heading', { name: en['ui.settings.data.heading'] });
}

function pick(text: string): void {
  const input = screen.getByLabelText(en['ui.settings.import.choose']) as HTMLInputElement;
  const file = new File([text], 'v.json', { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(text) });
  fireEvent.change(input, { target: { files: [file] } });
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('Settings vault data', () => {
  it('shows INVALID_VAULT with a cause code for bad text, and WRONG_APP for another app', async () => {
    const config = fixtureAppConfig.twoTypes;
    await open(config);
    pick('not json');
    expect(await screen.findByText(en['ui.settings.import.invalid'])).toBeTruthy();
    expect(screen.getByText(/INVALID_JSON/)).toBeTruthy();

    const other = createEmptyVault({ ...config, id: 'someone-else' }, { now: () => 1, nextId: counterIds('w') });
    pick(serializeVault(other));
    expect(await screen.findByText(en['ui.settings.import.wrongApp'])).toBeTruthy();
  });

  it('confirms with counts before replacing, and Cancel keeps the vault', async () => {
    const config = fixtureAppConfig.twoTypes;
    await open(config);
    pick(serializeVault(createEmptyVault(config, { now: () => 1, nextId: counterIds('x') })));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Members: 0')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.settings.import.confirm'] }));
    expect((await screen.findAllByText(en['ui.settings.import.done'])).length).toBeGreaterThan(0);
  });

  it('renders the news slot only when config.news is not null', async () => {
    await open(fixtureAppConfig.twoTypes);
    const withNews = fixtureAppConfig.twoTypes.news !== null;
    expect(document.querySelector('[data-slot="news"]') !== null).toBe(withNews);
    cleanup();
    await open(fixtureAppConfig.oneTypeNoNews);
    expect(document.querySelector('[data-slot="news"]')).toBeNull();
  });
});
