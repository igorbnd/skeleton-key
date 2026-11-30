// Library smoke tests (Req 10.4 to 10.13). jsdom, demo vault served from in-memory fixtures.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { DocFile, Document, IsoDate, RelPath, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

const config = fixtureAppConfig.twoTypes;
const iso = (s: string): IsoDate => s as IsoDate;

const file = (path: string, status: DocFile['status']): DocFile => ({
  path: path as RelPath,
  fingerprint: { name: path.split('/').pop() ?? path, size: 5, lastModified: 1 },
  status,
});
const doc = (id: string, over: Partial<Document>): Document => ({
  id,
  files: [],
  reviewed: true,
  title: `Doc ${id}`,
  category: 'grp-a',
  memberIds: ['m1'],
  tags: [],
  notes: '',
  fields: {},
  ...over,
});

function fixtureVault(): Vault {
  const base = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return {
    ...base,
    members: [{ id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} }],
    documents: [
      doc('d1', { title: 'Alpha letter', files: [file('01 Group A/a.txt', 'linked')], expiresOn: iso('2027-06-01') }),
      doc('d2', { title: 'Beta form', files: [file('01 Group A/b.txt', 'linked')] }),
      doc('d3', { title: 'Gamma lost', files: [file('01 Group A/gone.txt', 'missing')] }),
      doc('d4', { title: 'Delta new', reviewed: false, files: [file('01 Group A/c.txt', 'linked')] }),
    ],
  };
}

const files = (vault: Vault) => {
  const out: Record<string, string> = { [`${config.dataDir}/vault.json`]: serializeVault(vault) };
  for (const d of vault.documents) {
    for (const f of d.files) if (f.status === 'linked') out[f.path] = 'aaaaa';
  }
  return out;
};

async function openLibrary(vault: Vault, hash = '#/library') {
  mountApp({ config, fixtures: files(vault) });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = hash;
  return screen.findByRole('listbox', { name: en['ui.library.list.label'] });
}

const rowsOf = (): HTMLElement[] => within(screen.getByRole('listbox')).getAllByRole('option');
const titles = (): string[] =>
  rowsOf().map((o) => o.querySelector('.sk-lib-row-title')?.textContent ?? '');

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('Library', () => {
  it('renders a tree and a listbox with status as text, and the metadata-only note (10.6, 10.9, 10.13)', async () => {
    await openLibrary(fixtureVault());
    expect(screen.getByRole('tree')).toBeTruthy();
    expect(titles()).toEqual(['Alpha letter', 'Beta form', 'Gamma lost', 'Delta new']);
    const row = rowsOf()[2] as HTMLElement;
    expect(within(row).getByText(en['ui.docStatus.missing'])).toBeTruthy();
    expect(screen.getByText(en['ui.library.search.note'])).toBeTruthy();
  });

  it('applies the missingExpiry and missingFiles hash filters (10.8, 8.2)', async () => {
    await openLibrary(fixtureVault(), '#/library?missingExpiry=1');
    await waitFor(() => expect(titles()).toEqual(['Beta form', 'Gamma lost', 'Delta new']));
    window.location.hash = '#/library?missingFiles=1';
    await waitFor(() => expect(titles()).toEqual(['Gamma lost']));
  });

  it('filters by expiry status and by unreviewed (10.5, 10.12)', async () => {
    await openLibrary(fixtureVault(), '#/library?status=none');
    await waitFor(() => expect(titles()).toEqual(['Beta form', 'Gamma lost', 'Delta new']));
    window.location.hash = '#/library?status=upcoming';
    await waitFor(() => expect(titles()).toEqual(['Alpha letter']));
    window.location.hash = '#/library';
    fireEvent.click(await screen.findByRole('button', { name: '1 unreviewed document' }));
    await waitFor(() => expect(titles()).toEqual(['Delta new']));
    expect(window.location.hash).toBe('#/library?unreviewed=1');
  });

  it('searches on every change and offers Clear filters when nothing matches (10.7, 10.10)', async () => {
    await openLibrary(fixtureVault());
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'beta' } });
    await waitFor(() => expect(titles()).toEqual(['Beta form']));
    expect(window.location.hash).toBe('#/library?query=beta');
    fireEvent.change(box, { target: { value: 'zzz' } });
    expect(await screen.findByText(en['ui.library.noMatch.title'])).toBeTruthy();
    const clear = screen.getAllByRole('button', { name: en['ui.library.clearFilters'] })[0] as HTMLElement;
    fireEvent.click(clear);
    await waitFor(() => expect(titles()).toHaveLength(4));
  });

  it('moves focus with arrow keys and selects with Enter, Escape deselects (10.13)', async () => {
    await openLibrary(fixtureVault());
    const rows = rowsOf();
    (rows[0] as HTMLElement).focus();
    fireEvent.keyDown(rows[0] as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[1]);
    fireEvent.keyDown(rows[1] as HTMLElement, { key: 'Enter' });
    expect(rows[1]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(rows[1] as HTMLElement, { key: 'Escape' });
    expect(rows[1]?.getAttribute('aria-selected')).toBe('false');
  });

  it('shows the empty state when the vault has no documents (10.11)', async () => {
    mountApp({ config, fixtures: files(createEmptyVault(config, { now: () => 1, nextId: counterIds('v') })) });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    window.location.hash = '#/library';
    expect(await screen.findByText(en['ui.library.empty.title'])).toBeTruthy();
  });
});
