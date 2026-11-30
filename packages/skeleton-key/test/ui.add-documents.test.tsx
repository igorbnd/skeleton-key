// Smoke tests for adding documents (Req 15.2, 15.7, 15.14, 15.16, 27.4).
// Demo (memory adapter) adds two files as one document; a read-only capability set shows the explanation;
// a forced vault-save failure after the files are written shows the "Unreviewed" message.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serializeVault } from '../src/core';
import type { Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { DirectAdapter } from '../src/storage/direct-adapter';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { counterIds } from './support/stubs';

// jsdom and Node use different Uint8Array classes; see ui.document-detail.test.tsx.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

const config = fixtureAppConfig.twoTypes;
const vault = (): Vault => ({
  ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }),
  members: [{ id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} }],
});

async function open(): Promise<void> {
  mountApp({ config, fixtures: { [`${config.dataDir}/vault.json`]: serializeVault(vault()) } });
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/library';
  await screen.findByRole('button', { name: en['ui.add.button'] });
}

const twoFiles = (): File[] => [new File(['one'], 'page1.txt', { type: 'text/plain' }), new File(['two'], 'page2.txt', { type: 'text/plain' })];

async function fillDialog(): Promise<HTMLElement> {
  const input = screen.getByTestId('sk-add-input');
  fireEvent.change(input, { target: { files: twoFiles() } });
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByLabelText('Member One'));
  fireEvent.change(within(dialog).getByLabelText(en['ui.add.category']), { target: { value: 'grp-a' } });
  fireEvent.change(within(dialog).getByLabelText(en['ui.add.titleLabel']), { target: { value: 'Pages' } });
  return dialog;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

describe('Add documents smoke tests', () => {
  it('adds two files as one document with two files in the demo (15.2, 15.7)', async () => {
    await open();
    const dialog = await fillDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.add.confirm'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const rows = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(rows).toHaveLength(1);
    fireEvent.click(within(screen.getByRole('listbox')).getByText('Pages'));
    // The detail panel lists both files of the one document.
    await waitFor(() => expect(document.querySelectorAll('.sk-detail-file')).toHaveLength(2));
  });

  it('shows the explanation and no drop zone when files cannot be added (15.14)', async () => {
    const orig = MemoryAdapter.fromManifest.bind(MemoryAdapter);
    vi.spyOn(MemoryAdapter, 'fromManifest').mockImplementation(async (...args) => {
      const r = await orig(...args);
      if (r.ok) (r.value.capabilities as { addFiles: boolean }).addFiles = false;
      return r;
    });
    await open();
    expect(document.querySelector('[data-droppable="true"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['ui.add.button'] }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(en['ui.add.explain.title'])).toBeTruthy();
  });

  it('shows the Unreviewed message when saving fails after the files were written (15.16)', async () => {
    await open();
    const dialog = await fillDialog();
    vi.spyOn(DirectAdapter.prototype, 'writeVault').mockResolvedValue({ ok: false, error: 'WRITE_FAILED' });
    fireEvent.click(within(dialog).getByRole('button', { name: en['ui.add.confirm'] }));
    await screen.findByText(en['ui.add.failed']);
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: en['ui.add.confirm'] })).toBeNull();
  });
});
