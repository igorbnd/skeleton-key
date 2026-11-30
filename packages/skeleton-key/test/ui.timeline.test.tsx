// Timeline screen smoke tests (Req 16.5 to 16.9, 21.1, 21.2). jsdom, demo vault from in-memory fixtures.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { AppConfig, DateEntry, IsoDate, RelPath, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

const base = fixtureAppConfig.twoTypes;
const config: AppConfig = {
  ...base,
  locales: { en: { 'k.noteLink': 'A rule quoted exactly.', 'k.noteOnly': 'Another quoted rule.' } },
  dateKinds: [
    ...base.dateKinds,
    { id: 'linked', label: 'k.linked', defaultLeadDays: 7, officialNote: 'k.noteLink', officialLink: 'https://example.invalid/rule' },
    { id: 'plain', label: 'k.plain', defaultLeadDays: 7, officialNote: 'k.noteOnly' },
  ],
};
const iso = (s: string): IsoDate => s as IsoDate;
const entry = (id: string, over: Partial<DateEntry>): DateEntry => ({
  id,
  kind: 'expiry',
  date: iso('2026-12-10'),
  title: `Date ${id}`,
  memberIds: ['m1'],
  documentIds: [],
  recurrence: null,
  done: false,
  ...over,
});

function fixtureVault(withDates: boolean): Vault {
  const v = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return {
    ...v,
    members: [
      { id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} },
      { id: 'm2', type: 'alpha', displayName: 'Member Two', color: 'teal', fields: {} },
    ],
    documents: [
      {
        id: 'd1', files: [{ path: '01 Group A/a.txt' as RelPath, fingerprint: { name: 'a.txt', size: 5, lastModified: 1 }, status: 'linked' as const }], reviewed: true, title: 'Doc One', category: 'grp-a',
        memberIds: ['m1'], tags: [], notes: '', fields: {}, expiresOn: iso('2099-01-01'),
      },
    ],
    dates: withDates
      ? [
          entry('e1', { kind: 'linked', date: iso('2000-01-01') }),
          entry('e2', { kind: 'plain', memberIds: ['m2'], date: iso('2099-02-02') }),
          entry('e3', { done: true, date: iso('2099-03-03') }),
        ]
      : [],
  };
}

async function openTimeline(vault: Vault, hash = '#/timeline') {
  mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(vault), '01 Group A/a.txt': 'aaaaa' } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = hash;
  return screen.findByRole('heading', { name: en['ui.timeline.group.past'] });
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('Timeline', () => {
  it('shows two groups, official notes, a document link for exp: entries, and hides done by default', async () => {
    await openTimeline(fixtureVault(true));
    expect(screen.getByRole('heading', { name: en['ui.timeline.group.later'] })).toBeTruthy();
    expect(screen.queryByText('Date e3')).toBeNull();
    const past = screen.getByText('Date e1').closest('li') as HTMLElement;
    expect(within(past).getByText('A rule quoted exactly.')).toBeTruthy();
    const link = within(past).getByRole('link', { name: new RegExp(en['ui.officialNote.check']) });
    expect(link.getAttribute('href')).toBe('https://example.invalid/rule');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    const plain = screen.getByText('Date e2').closest('li') as HTMLElement;
    expect(within(plain).getByText('Another quoted rule.')).toBeTruthy();
    expect(within(plain).queryByRole('link', { name: new RegExp(en['ui.officialNote.check']) })).toBeNull();
    expect(within(plain).getByText(new RegExp(en['ui.officialNote.check']))).toBeTruthy();
    const exp = screen.getByText('Doc One').closest('li') as HTMLElement;
    expect(within(exp).getByRole('link', { name: en['ui.timeline.openDocument'] }).getAttribute('href')).toBe(
      '#/library?doc=d1',
    );
  });

  it('puts earlier dates under the past heading and the rest under today and later (16.4)', async () => {
    await openTimeline(fixtureVault(true));
    const pastHeading = screen.getByRole('heading', { name: en['ui.timeline.group.past'] });
    const laterHeading = screen.getByRole('heading', { name: en['ui.timeline.group.later'] });
    const e1 = screen.getByText('Date e1');
    const e2 = screen.getByText('Date e2');
    const after = (a: Node, b: Node): boolean => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(after(pastHeading, e1) && after(e1, laterHeading)).toBe(true);
    expect(after(laterHeading, e2)).toBe(true);
  });
  it('filters by member through the hash and reveals done dates on request (16.5, 16.6)', async () => {
    await openTimeline(fixtureVault(true), '#/timeline?member=m2');
    await waitFor(() => expect(screen.queryByText('Date e1')).toBeNull());
    expect(screen.getByText('Date e2')).toBeTruthy();
    window.location.hash = '#/timeline';
    fireEvent.click(await screen.findByRole('checkbox', { name: en['ui.timeline.showDone'] }));
    expect(screen.getByText('Date e3')).toBeTruthy();
  });

  it('shows the empty state with "Add a date" when there are no items', async () => {
    mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault({ ...fixtureVault(false), documents: [] }) } });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    window.location.hash = '#/timeline';
    expect(await screen.findByRole('button', { name: en['ui.timeline.addDate'] })).toBeTruthy();
    expect(screen.getByText(en['ui.timeline.empty.title'])).toBeTruthy();
  });
});
