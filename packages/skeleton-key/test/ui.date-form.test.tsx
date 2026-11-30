// Date form and mark-done wiring in the Timeline (Req 17.1 to 17.9, 17.12 to 17.14, 21.4). jsdom.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { AppConfig, DateEntry, IsoDate, RelPath, Vault } from '../src/core';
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

const base = fixtureAppConfig.twoTypes;
const config: AppConfig = {
  ...base,
  locales: { en: { 'k.rule': 'A rule quoted exactly.', 'k.follow': 'Check again' } },
  dateKinds: [
    { id: 'expiry', label: 'k.expiry', defaultLeadDays: 30 },
    { id: 'renewal', label: 'k.renewal', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['alpha'], officialNote: 'k.rule', officialLink: 'https://example.invalid/rule', followUp: { label: 'k.follow', afterMonths: 3 } },
  ],
};
const iso = (s: string): IsoDate => s as IsoDate;
const entry = (id: string, over: Partial<DateEntry>): DateEntry => ({
  id, kind: 'expiry', date: iso('2099-12-10'), title: `Date ${id}`, memberIds: ['m1'], documentIds: [], recurrence: null, done: false, ...over,
});
function vaultWith(dates: DateEntry[]): Vault {
  const v = createEmptyVault(config, { now: () => 1, nextId: counterIds('v') });
  return {
    ...v,
    members: [{ id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} }],
    documents: [{
      id: 'd1', files: [{ path: '01 Group A/a.txt' as RelPath, fingerprint: { name: 'a.txt', size: 5, lastModified: 1 }, status: 'linked' as const }],
      reviewed: true, title: 'Doc One', category: 'grp-a', memberIds: ['m1'], tags: [], notes: '', fields: {}, expiresOn: iso('2099-01-01'),
    }],
    dates,
  };
}
async function open(dates: DateEntry[]) {
  mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(vaultWith(dates)), '01 Group A/a.txt': 'aaaaa' } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/timeline';
  await screen.findByRole('heading', { name: en['ui.timeline.group.past'] });
}
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('Date form', () => {
  it('refuses an invalid form with codes, then adds a date (17.4 to 17.7)', async () => {
    await open([entry('e1', {})]);
    fireEvent.click(screen.getByRole('button', { name: en['ui.timeline.addDate'] }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(new RegExp(en['ui.dateForm.field.date'].slice(0, 4))), { target: { value: '2026-02-30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.action.save'] }));
    expect(within(dialog).getByText(en['ui.error.TITLE_REQUIRED'])).toBeTruthy();
    expect(within(dialog).getByText(en['ui.error.INVALID_DATE'])).toBeTruthy();
    expect(within(dialog).getByText(en['ui.error.NO_MEMBER_SELECTED'])).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Member One' }));
    fireEvent.change(within(dialog).getByLabelText(new RegExp(en['ui.dateForm.field.title'])), { target: { value: 'Brand new' } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(en['ui.dateForm.field.date'].slice(0, 4))), { target: { value: '2099-05-05' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.action.save'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Brand new')).toBeTruthy();
  });

  it('pre-fills recurrence, quotes the official note and offers a follow-up only as an opt-in suggestion (17.3, 17.12, 17.13)', async () => {
    await open([entry('e1', {})]);
    fireEvent.click(screen.getByRole('button', { name: en['ui.timeline.addDate'] }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Member One' }));
    fireEvent.change(within(dialog).getByRole('combobox', { name: en['ui.dateForm.field.kind'] }), { target: { value: 'renewal' } });
    expect((within(dialog).getByRole('checkbox', { name: en['ui.dateForm.recurrence.enable'] }) as HTMLInputElement).checked).toBe(true);
    expect((within(dialog).getByLabelText(en['ui.dateForm.recurrence.every']) as HTMLInputElement).value).toBe('1');
    expect(within(dialog).getByText('A rule quoted exactly.')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: new RegExp(en['ui.officialNote.check']) }).getAttribute('href')).toBe('https://example.invalid/rule');
    expect(within(dialog).getByText(en['ui.dateForm.followUp.notDeadline'])).toBeTruthy();
    expect((within(dialog).getByRole('checkbox', { name: en['ui.dateForm.followUp.add'] }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(dialog).getByRole('checkbox', { name: en['ui.dateForm.recurrence.enable'] }));
    expect(within(dialog).queryByLabelText(en['ui.dateForm.recurrence.every'])).toBeNull();
  });

  it('shows INVALID_RECURRENCE for a zero interval (17.6)', async () => {
    await open([entry('e1', {})]);
    fireEvent.click(screen.getByRole('button', { name: en['ui.timeline.addDate'] }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: en['ui.dateForm.recurrence.enable'] }));
    fireEvent.change(within(dialog).getByLabelText(en['ui.dateForm.recurrence.every']), { target: { value: '0' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.action.save'] }));
    expect(within(dialog).getByText(en['ui.error.INVALID_RECURRENCE'])).toBeTruthy();
  });

  it('keeps a derived expiry read-only with a link to edit the document (17.14)', async () => {
    await open([]);
    const row = screen.getByText('Doc One').closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: new RegExp(en['ui.timeline.row.view']) }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('button', { name: en['ui.action.save'] })).toBeNull();
    expect(within(dialog).getByRole('link', { name: en['ui.dateForm.editDocument'] }).getAttribute('href')).toBe('#/library?doc=d1');
    expect(within(row).queryByRole('button', { name: new RegExp(en['ui.timeline.row.markDone']) })).toBeNull();
  });
});

describe('Mark done', () => {
  it('marks a non-recurring date done and saves (17.8)', async () => {
    await open([entry('e1', {})]);
    const row = screen.getByText('Date e1').closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: new RegExp(en['ui.timeline.row.markDone']) }));
    await waitFor(() => expect(screen.queryByText('Date e1')).toBeNull());
    expect(screen.getByText(en['ui.timeline.markDone.done'])).toBeTruthy();
  });

  it('moves a recurring date to its next occurrence and keeps it listed (17.9)', async () => {
    await open([entry('e1', { date: iso('2099-12-10'), recurrence: { every: 1, unit: 'year' } })]);
    const row = screen.getByText('Date e1').closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: new RegExp(en['ui.timeline.row.markDone']) }));
    expect(await screen.findByText(en['ui.timeline.markDone.next'])).toBeTruthy();
    const after = screen.getByText('Date e1').closest('li') as HTMLElement;
    expect(after.querySelector('time')?.getAttribute('datetime')).toBe('2100-12-10');
  });
});
