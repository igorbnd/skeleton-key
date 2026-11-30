// Merge and split (Req 12.1 to 12.7). jsdom, demo vault from in-memory fixtures.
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
const two = (): Document => {
  const d = mk('d3', 'Gamma pages', undefined, true);
  return { ...d, files: ['p1', 'p2'].map((n) => ({ path: `01 Group A/${n}.txt` as RelPath, fingerprint: { name: `${n}.txt`, size: 5, lastModified: 1 }, status: 'linked' as const })) };
};
const vault = (): Vault => ({
  ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }),
  members: [{ id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} }],
  documents: [mk('d1', 'Alpha letter', 'AB123456', true), mk('d2', 'Beta form', 'ZZ999999', false), two()],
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


describe('merge and split', () => {
  it('disables split for a single-file document and says why', async () => {
    await open();
    pick('Alpha letter');
    const btn = screen.getByRole('button', { name: en['ui.split.action'] }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText(en['ui.split.reason'])).toBeTruthy();
  });

  it('merges two marked documents into the chosen target and selects it', async () => {
    await open();
    const list = screen.getByRole('listbox');
    fireEvent.keyDown(within(list).getByText('Alpha letter').closest('[role=option]') as HTMLElement, { key: ' ' });
    fireEvent.keyDown(within(list).getByText('Beta form').closest('[role=option]') as HTMLElement, { key: ' ' });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en['ui.merge.action']) }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(en['ui.merge.body'])).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText('Beta form'));
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.merge.confirm'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(screen.getByRole('listbox')).queryByText('Alpha letter')).toBeNull();
    expect((screen.getByLabelText(new RegExp(en['ui.detail.field.title'])) as HTMLInputElement).value).toBe('Beta form');
    expect(screen.getAllByLabelText(/^Label for file/)).toHaveLength(2);
    expect(screen.getByText(/Merged 1 document into/)).toBeTruthy();
  });

  it('splits one file of a two-file document into a new selected document', async () => {
    await open();
    pick('Gamma pages');
    const buttons = screen.getAllByRole('button', { name: en['ui.split.action'] });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.split.confirm'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getAllByLabelText(/^Label for file/)).toHaveLength(1);
    expect(screen.getByText(en['ui.split.done'])).toBeTruthy();
    expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(4);
  });
});
