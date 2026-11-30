// Library smoke tests (Req 10.7, 11.4, 11.9, 12.5, 27.4). Adds only what ui.library, ui.document-detail and
// ui.merge-split do not cover: an edit reaching the Dashboard, and merge/split keeping the saved file-path multiset.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseVault, serializeVault } from '../src/core';
import type { Document, RelPath, Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { DirectAdapter } from '../src/storage/direct-adapter';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

// jsdom and Node use different Uint8Array classes; see ui.document-detail.test.tsx.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

const config = fixtureAppConfig.twoTypes;
const doc = (id: string, title: string, paths: string[], expiresOn?: string): Document => ({
  id,
  files: paths.map((p) => ({ path: p as RelPath, fingerprint: { name: p, size: 5, lastModified: 1 }, status: 'linked' as const })),
  reviewed: true,
  title,
  category: 'grp-a',
  memberIds: ['m1'],
  ...(expiresOn ? { expiresOn: expiresOn as never } : {}),
  tags: [],
  notes: '',
  fields: {},
});
const vault = (): Vault => ({
  ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }),
  members: [{ id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} }],
  documents: [
    doc('d1', 'Alpha letter', ['01 Group A/a.txt'], '2026-12-20'),
    doc('d2', 'Beta form', ['01 Group A/b.txt']),
    doc('d3', 'Gamma pages', ['01 Group A/p1.txt', '01 Group A/p2.txt']),
  ],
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
const sortedPaths = (v: Vault): string[] => v.documents.flatMap((d) => d.files.map((f) => f.path)).sort();
const expected = sortedPaths(vault());

/** Captures the text of every vault.json write so the saved vault can be inspected. */
function captureSaves(): { last: () => Vault } {
  const orig = DirectAdapter.prototype.writeVault;
  let text = '';
  vi.spyOn(DirectAdapter.prototype, 'writeVault').mockImplementation(function (this: DirectAdapter, t, e) {
    text = t;
    return orig.call(this, t, e);
  });
  return {
    last: () => {
      const r = parseVault(text);
      if (!r.ok) throw new Error('saved vault does not parse');
      return r.value;
    },
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

describe('Library smoke tests', () => {
  it('shows an edited expiry date on the Dashboard (11.9)', async () => {
    await open();
    pick('Alpha letter');
    fireEvent.change(screen.getByLabelText(en['ui.detail.field.expiresOn']), { target: { value: '2026-12-05' } });
    fireEvent.click(screen.getByRole('button', { name: en['ui.detail.save'] }));
    await screen.findByText(en['ui.detail.saved']);
    window.location.hash = '#/dashboard';
    await waitFor(() => {
      const times = Array.from(document.querySelectorAll('.sk-dash-next time')).map((el) => el.getAttribute('datetime'));
      expect(times).toContain('2026-12-05');
      expect(times).not.toContain('2026-12-20');
    });
  });

  it('keeps the saved file-path multiset across merge and split (12.5)', async () => {
    const saves = captureSaves();
    await open();
    const list = screen.getByRole('listbox');
    fireEvent.keyDown(within(list).getByText('Alpha letter').closest('[role=option]') as HTMLElement, { key: ' ' });
    fireEvent.keyDown(within(list).getByText('Beta form').closest('[role=option]') as HTMLElement, { key: ' ' });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en['ui.merge.action']) }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.merge.confirm'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(sortedPaths(saves.last())).toEqual(expected));
    expect(saves.last().documents).toHaveLength(2);

    pick('Gamma pages');
    fireEvent.click(screen.getAllByRole('button', { name: en['ui.split.action'] })[1] as HTMLElement);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: en['ui.split.confirm'] }));
    await waitFor(() => expect(saves.last().documents).toHaveLength(3));
    expect(sortedPaths(saves.last())).toEqual(expected);
  });
});
