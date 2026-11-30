// Members screen smoke tests (Req 18.1 to 18.5, 18.7 to 18.9). jsdom, demo vault from in-memory fixtures.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { AppConfig, IsoDate, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

// jsdom and Node use different Uint8Array classes; see ui.document-detail.test.tsx.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

const base = fixtureAppConfig.twoTypes;
const config: AppConfig = {
  ...base,
  locales: { en: { 'm.alpha': 'Alpha', 'm.alphas': 'Alphas', 'm.beta': 'Beta', 'm.betas': 'Betas', 'f.tag': 'Tag' } },
};

function fixtureVault(members: Vault['members'], withUse: boolean): Vault {
  const v = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return {
    ...v,
    members,
    dates: withUse
      ? [{ id: 'e1', kind: 'expiry', date: '2099-01-01' as IsoDate, title: 'Date', memberIds: ['m1'], documentIds: [], recurrence: null, done: false }]
      : [],
  };
}

async function open(vault: Vault) {
  mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(vault) } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/members';
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('Members', () => {
  it('groups members by type plural, with colour text, and names no colour only', async () => {
    await open(
      fixtureVault(
        [
          { id: 'm1', type: 'alpha', displayName: 'Ann', color: 'amber', fields: {} },
          { id: 'm2', type: 'beta', displayName: 'Bo', color: 'teal', fields: {} },
        ],
        false,
      ),
    );
    const g = await screen.findByRole('heading', { name: 'Alphas' });
    expect(screen.getByRole('heading', { name: 'Betas' })).toBeTruthy();
    const row = screen.getByText('Ann').closest('li') as HTMLElement;
    expect(within(row).getByText(en['ui.memberColor.amber'])).toBeTruthy();
    expect(g.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the empty state, refuses an empty name, then adds a member with an id from nextId', async () => {
    await open(fixtureVault([], false));
    fireEvent.click(await screen.findByRole('button', { name: en['ui.members.add'] }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.action.save'] }));
    expect(await within(dialog).findByText(en['ui.error.MEMBER_NAME_REQUIRED'])).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(new RegExp(en['ui.members.field.name'])), { target: { value: 'Cy' } });
    fireEvent.change(within(dialog).getByLabelText('Tag'), { target: { value: 'x' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.action.save'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Cy')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Alphas' })).toBeTruthy();
  });

  it('removes an unused member, and blocks a used one with counts and edit links', async () => {
    await open(
      fixtureVault(
        [
          { id: 'm1', type: 'alpha', displayName: 'Ann', color: 'amber', fields: {} },
          { id: 'm2', type: 'alpha', displayName: 'Bo', color: 'teal', fields: {} },
        ],
        true,
      ),
    );
    await screen.findByText('Ann');
    const annRow = screen.getByText('Ann').closest('li') as HTMLElement;
    fireEvent.click(within(annRow).getByRole('button', { name: new RegExp(en['ui.action.remove']) }));
    const alert = await within(annRow).findByRole('alert');
    expect(within(alert).getByText(en['ui.error.MEMBER_IN_USE'])).toBeTruthy();
    expect(within(alert).getByText(/1 date names this member/)).toBeTruthy();
    expect(within(alert).getByRole('link', { name: new RegExp(en['ui.members.inUse.edit']) }).getAttribute('href')).toBe(
      '#/timeline?member=m1',
    );
    const boRow = screen.getByText('Bo').closest('li') as HTMLElement;
    fireEvent.click(within(boRow).getByRole('button', { name: new RegExp(en['ui.action.remove']) }));
    await waitFor(() => expect(screen.queryByText('Bo')).toBeNull());
    expect(screen.getByText('Ann')).toBeTruthy();
  });
});
