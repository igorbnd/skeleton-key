// Settings smoke tests (Req 5.6, 19.1, 19.3, 19.6, 19.11, 27.4). jsdom, demo vault.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serializeVault } from '../src/core';
import type { IsoDate, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};
const config = { ...fixtureAppConfig.twoTypes, locales: { uk: {} } };
const MEMBER = 'Zorblax';

function seeded(): Vault {
  const v = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return {
    ...v,
    members: [{ id: 'm1', type: 'alpha', displayName: MEMBER, color: 'amber', fields: {} }],
    dates: [
      {
        id: 'e1',
        kind: 'expiry',
        date: '2027-03-01' as IsoDate,
        title: `${MEMBER} thing`,
        memberIds: ['m1'],
        documentIds: [],
        recurrence: null,
        done: false,
      },
    ],
  } as Vault;
}

async function open(vault: Vault): Promise<void> {
  mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(vault) } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/settings';
  await screen.findByRole('heading', { name: en['ui.settings.language'] });
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
  document.documentElement.lang = '';
  vi.restoreAllMocks();
});

describe('Settings smoke', () => {
  it('changing the language re-renders in the second locale and sets lang', async () => {
    await open(seeded());
    fireEvent.change(screen.getByRole('combobox', { name: en['ui.settings.language'] }), { target: { value: 'uk' } });
    await screen.findByRole('heading', { name: uk['ui.settings.language'] });
    expect(document.documentElement.lang).toBe('uk');
  });

  it('refuses a bad lead time with INVALID_LEAD_DAYS', async () => {
    await open(seeded());
    const input = screen.getAllByRole('textbox')[0] as HTMLInputElement;
    fireEvent.change(input, { target: { value: '-3' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    await screen.findByText(en['ui.error.INVALID_LEAD_DAYS']);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('the .ics download of a discreet vault has no member name', async () => {
    await open(seeded());
    let blob: Blob | null = null;
    (URL as { createObjectURL: unknown }).createObjectURL = (b: Blob) => {
      blob = b;
      return 'blob:x';
    };
    (URL as { revokeObjectURL: unknown }).revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(en['ui.settings.calendar.download'].slice(0, 12)) }));
    await waitFor(() => expect(blob).not.toBeNull());
    const text = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(blob as unknown as Blob);
    });
    expect(text).toContain('BEGIN:VEVENT');
    expect(text).not.toContain(MEMBER);
  });
});
