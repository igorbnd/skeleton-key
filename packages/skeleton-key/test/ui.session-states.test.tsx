// Smoke tests for the demo banner and the session states (Req 6.6, 6.7, 8.12, 8.16, 8.17, 27.4).
// A FakeDirectoryHandle sits behind the picker, so saves hit the real FsAccessAdapter and session.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { Vault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { I18nProvider } from '../src/ui/app/i18n-provider';
import { LiveRegionProvider } from '../src/ui/app/live-region';
import { SessionProvider, browserEnv, useSession } from '../src/ui/app/session-provider';
import type { SessionEnv } from '../src/ui/app/session-provider';
import { Shell } from '../src/ui/app/shell';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { FakeDirectoryHandle } from './support/fake-directory-handle';
import { counterIds } from './support/stubs';

const config = fixtureAppConfig.twoTypes;
const VAULT_PATH = `${config.dataDir}/vault.json`;

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

function Probe(): React.ReactNode {
  const { session, save } = useSession();
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (session) void save({ ...session.vault, vault: { ...session.vault.vault, name: 'Edited name' } });
        }}
      >
        probe-edit
      </button>
      <button type="button" onClick={() => session?.close()}>
        probe-close
      </button>
    </div>
  );
}

function folderEnv(handle: FakeDirectoryHandle): SessionEnv {
  const base = browserEnv();
  return {
    ...base,
    capabilityEnv: { ...base.capabilityEnv, showDirectoryPicker: () => Promise.resolve({}), isSecureContext: true },
    showDirectoryPicker: () => Promise.resolve(handle),
    clock: { now: () => Date.parse('2026-12-01T12:00:00Z'), today: () => '2026-12-01' as never },
    randomId: counterIds('t'),
  };
}

async function openFolder(): Promise<FakeDirectoryHandle> {
  const handle = new FakeDirectoryHandle({ name: 'Test folder', permission: 'granted', requestResult: 'granted' });
  const vault: Vault = createEmptyVault(config, { now: () => Date.parse('2026-12-01T12:00:00Z'), nextId: counterIds('v') });
  handle.seedFile(VAULT_PATH, serializeVault(vault));
  window.location.hash = '';
  render(
    <I18nProvider config={config}>
      <LiveRegionProvider>
        <SessionProvider config={config} env={folderEnv(handle)}>
          <Shell config={config} />
          <Probe />
        </SessionProvider>
      </LiveRegionProvider>
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.openFolder'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  return handle;
}

describe('demo session', () => {
  it('opens the demo and shows the demo banner (6.6)', async () => {
    mountApp({ config });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    expect(screen.getByText(en['ui.session.banner.demo'])).toBeTruthy();
  });

  it('shows the failure and keeps Open folder and demo actions when the manifest fails (6.7)', async () => {
    mountApp({ config, fetch: () => Promise.reject(new Error('NETWORK_BLOCKED')) });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    expect(await screen.findByText(en['ui.welcome.demoFailed'])).toBeTruthy();
    expect(screen.getByRole('button', { name: en['ui.welcome.openFolder'] })).toBeTruthy();
    expect((screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('folder session states', () => {
  it('opens the conflict dialog with both actions on CONFLICT (8.12)', async () => {
    const handle = await openFolder();
    handle.seedFile(VAULT_PATH, serializeVault({ ...createEmptyVault(config, { now: () => 1, nextId: counterIds('x') }), vault: { id: 'other', name: 'Changed elsewhere', createdAt: '2026-12-01T00:00:00Z' } }), 1_800_000_000_000);
    fireEvent.click(screen.getByRole('button', { name: 'probe-edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: en['ui.session.conflict.reload'] })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: en['ui.session.conflict.keepCopy'] })).toBeTruthy();
  });

  it('shows needs-permission and keeps the edit on PERMISSION_DENIED (8.16)', async () => {
    const handle = await openFolder();
    handle.setPermission('prompt');
    fireEvent.click(screen.getByRole('button', { name: 'probe-edit' }));
    expect(await screen.findByText(en['ui.session.needsPermission'])).toBeTruthy();
    expect(screen.getByText(en['ui.session.editsKept'])).toBeTruthy();
    expect(screen.getByTestId('unsaved')).toBeTruthy();
    expect(screen.getByRole('button', { name: en['ui.session.action.reconnect'] })).toBeTruthy();
  });

  it('returns to Welcome when a save reports SESSION_CLOSED (8.17)', async () => {
    await openFolder();
    fireEvent.click(screen.getByRole('button', { name: 'probe-close' }));
    fireEvent.click(screen.getByRole('button', { name: 'probe-edit' }));
    await waitFor(() => expect(screen.queryByRole('navigation')).toBeNull());
    expect(window.location.hash === '' || window.location.hash === '#/welcome' || window.location.hash === '#/').toBe(true);
    expect(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] })).toBeTruthy();
  });
});
