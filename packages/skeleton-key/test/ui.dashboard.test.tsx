// Dashboard smoke tests (Req 9.7, 9.8, 9.9, 27.4). jsdom, demo vault served from in-memory fixtures.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { DateEntry, DocFile, Document, IsoDate, RelPath, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { parseHash } from '../src/ui/app/route';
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
const date = (id: string, d: string, over: Partial<DateEntry> = {}): DateEntry => ({
  id,
  kind: 'expiry',
  date: iso(d),
  title: `Date ${id}`,
  memberIds: ['m1'],
  documentIds: [],
  recurrence: null,
  done: false,
  ...over,
});

function fixtureVault(): Vault {
  const base = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return {
    ...base,
    members: [
      { id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} },
      { id: 'm2', type: 'beta', displayName: 'Member Two', color: 'teal', fields: {} },
    ],
    documents: [
      doc('d1', { files: [file('01 Group A/a.txt', 'linked')], expiresOn: iso('2027-06-01') }),
      doc('d2', { files: [file('01 Group A/b.txt', 'linked')] }),
      doc('d3', { files: [file('01 Group A/gone.txt', 'missing')] }),
    ],
    dates: [
      date('e1', '2026-11-01'),
      date('e2', '2026-12-10'),
      date('e3', '2026-10-01', { done: true }),
    ],
  };
}

// Every listed file must be linked by the vault, or reconcile adds an Unreviewed document.
const files = (vault: Vault) => {
  const out: Record<string, string> = { [`${config.dataDir}/vault.json`]: serializeVault(vault) };
  for (const d of vault.documents) {
    for (const f of d.files) if (f.status === 'linked') out[f.path] = 'aaaaa';
  }
  return out;
};

async function openDashboard(vault: Vault, cfg = config) {
  mountApp({ config: cfg, fixtures: files(vault) });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/dashboard';
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('Dashboard', () => {
  it('renders status counts, warnings and the per-member summary for the fixture (9.7, 9.8)', async () => {
    await openDashboard(fixtureVault());
    const counts = (await screen.findByRole('heading', { name: en['ui.dashboard.counts.heading'] })).closest('section');
    expect(counts).not.toBeNull();
    const chip = (label: string): string =>
      within(counts as HTMLElement).getByText(label).closest('.sk-chip')?.querySelector('.sk-chip-count')?.textContent ?? '';
    expect(chip(en['ui.status.overdue'])).toBe('1');
    expect(chip(en['ui.status.dueSoon'])).toBe('1');
    expect(chip(en['ui.status.upcoming'])).toBe('1');
    expect(chip(en['ui.status.done'])).toBe('1');
    expect(screen.getByText('2 documents have no expiry date')).toBeTruthy();
    expect(screen.getByText('1 document has a missing file')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Member One' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Member Two' })).toBeTruthy();
  });

  it('writes the expected hash from each warning link (9.8, 9.9)', async () => {
    await openDashboard(fixtureVault());
    const expiry = await screen.findByRole('link', { name: /no expiry date/ });
    expect(expiry.getAttribute('href')).toBe('#/library?missingExpiry=1');
    expect(parseHash(expiry.getAttribute('href') ?? '')).toEqual({
      screen: 'library',
      filter: { missingExpiry: true },
    });
    const missing = screen.getByRole('link', { name: /missing file/ });
    expect(missing.getAttribute('href')).toBe('#/library?missingFiles=1');
    expect(parseHash(missing.getAttribute('href') ?? '')).toEqual({
      screen: 'library',
      filter: { missingFiles: true },
    });
  });

  it('ends with the News link card, which links to #/news (news-page 7.1)', async () => {
    await openDashboard(fixtureVault());
    const card = await waitFor(() => {
      const el = document.querySelector('[data-slot="news-link"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(card.querySelector('a')?.getAttribute('href')).toBe('#/news');
    expect(card.parentElement?.lastElementChild).toBe(card);
    expect(document.querySelector('section.sk-news-panel')).toBeNull();
  });
  it('shows the no-warnings message when nothing needs attention (9.7)', async () => {
    const v = fixtureVault();
    await openDashboard({
      ...v,
      documents: [doc('d1', { files: [file('01 Group A/a.txt', 'linked')], expiresOn: iso('2027-06-01') })],
    });
    expect(await screen.findByText(en['ui.dashboard.warnings.none'])).toBeTruthy();
  });

  it('shows empty states for a vault with no members, documents or dates (9.4, 9.9)', async () => {
    await openDashboard(createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }));
    expect(await screen.findByText(en['ui.dashboard.empty.title'])).toBeTruthy();
    expect(screen.getByText(en['ui.dashboard.members.empty.title'])).toBeTruthy();
    const add = screen.getByRole('link', { name: en['ui.dashboard.members.add'] });
    expect(add.getAttribute('href')).toBe('#/members');
    // Memory adapter can add files, so the add-documents link points at the Library.
    expect(screen.getByRole('link', { name: en['ui.dashboard.addDocuments'] }).getAttribute('href')).toBe('#/library');
  });
});
