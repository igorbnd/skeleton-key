// Document detail panel (Req 11.3, 11.6, 11.8, 11.11, 11.13). jsdom, demo vault from in-memory fixtures.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { Document, RelPath, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

// jsdom and Node use different Uint8Array classes, so MemoryStore's `instanceof` check misses the
// encoded vault text and falls through to `arrayBuffer()`. Give such arrays that method for this file.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

const config = fixtureAppConfig.twoTypes;
const mk = (id: string, title: string, number: string | undefined, reviewed: boolean): Document => ({
  id,
  files: [{ path: `01 Group A/${id}.txt` as RelPath, fingerprint: { name: `${id}.txt`, size: 5, lastModified: 1 }, status: 'linked' }],
  reviewed,
  title,
  category: 'grp-a',
  memberIds: ['m1'],
  ...(number ? { number } : {}),
  tags: [],
  notes: '',
  fields: {},
});
const vault = (): Vault => ({
  ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }),
  members: [{ id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} }],
  documents: [mk('d1', 'Alpha letter', 'AB123456', true), mk('d2', 'Beta form', 'ZZ999999', false)],
});
async function open() {
  const v = vault();
  const fixtures: Record<string, string> = { [`${config.dataDir}/vault.json`]: serializeVault(v) };
  for (const d of v.documents) for (const f of d.files) fixtures[f.path] = 'aaaaa';
  mountApp({ config, fixtures });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/library';
  await screen.findByRole('listbox');
}
const pick = (name: string): void => {
  fireEvent.click(within(screen.getByRole('listbox')).getByText(name));
};
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('document detail panel', () => {
  it('shows an empty state, then masks the number and hides it again on selection change', async () => {
    await open();
    expect(screen.getByText(en['ui.detail.empty.title'])).toBeTruthy();
    pick('Alpha letter');
    expect(screen.getByText('••••••56')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en['ui.detail.number.show'] }));
    expect((screen.getByLabelText(en['ui.detail.field.number']) as HTMLInputElement).value).toBe('AB123456');
    pick('Beta form');
    expect(screen.getByText('••••••99')).toBeTruthy();
    expect(screen.queryByDisplayValue('ZZ999999')).toBeNull();
  });

  it('refuses a blank title and a bad date, with code messages, and keeps the hash free of values', async () => {
    await open();
    pick('Alpha letter');
    fireEvent.change(screen.getByLabelText(new RegExp(en['ui.detail.field.title'])), { target: { value: '  ' } });
    fireEvent.change(screen.getByLabelText(en['ui.detail.field.expiresOn']), { target: { value: '2027-13-01' } });
    fireEvent.click(screen.getByRole('button', { name: en['ui.detail.save'] }));
    expect(await screen.findByText(en['ui.error.TITLE_REQUIRED'])).toBeTruthy();
    expect(screen.getByText(en['ui.error.INVALID_DATE'])).toBeTruthy();
    expect(window.location.hash).not.toContain('Alpha');
  });

  it('saves an edit through the session and offers Mark as reviewed only for unreviewed documents', async () => {
    await open();
    pick('Alpha letter');
    expect(screen.queryByRole('button', { name: en['ui.detail.markReviewed'] })).toBeNull();
    fireEvent.change(screen.getByLabelText(en['ui.detail.field.expiresOn']), { target: { value: '2030-05-05' } });
    fireEvent.click(screen.getByRole('button', { name: en['ui.detail.save'] }));
    expect(await screen.findByText(en['ui.detail.saved'])).toBeTruthy();
    pick('Beta form');
    fireEvent.click(screen.getByRole('button', { name: en['ui.detail.markReviewed'] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: en['ui.detail.markReviewed'] })).toBeNull());
  });
});
