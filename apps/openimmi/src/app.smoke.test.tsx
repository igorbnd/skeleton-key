// DOM smoke test for the OpenImmi app (Req 6.3, 8.6, 17.4, 17.6, 18.1-18.6).
// Mounts the kit app with `openImmiConfig` and the real demo-vault files from `public/demo-vault`.
// Run from the repo root: `pnpm vitest run apps/openimmi/src/app.smoke.test.tsx`.
import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseVault, serializeVault } from '@skeleton-key/kit/core';
import type { IsoDate } from '@skeleton-key/kit/core';
import { buildCatalogue } from '@skeleton-key/kit/i18n';
// D-14 exception, scoped to this test file in eslint.config.js: `mount-app` is kit test support and is not a public entry point.
import { TEST_BASE_URL, TEST_TODAY, mountApp } from '../../../packages/skeleton-key/test/support/mount-app';
import { demoTemplate } from '../scripts/demo-template';
import { generateDemoVault } from '../../../scripts/demo-vault/generate.ts';
import { openImmiConfig } from './config';
const en = buildCatalogue('en', openImmiConfig.locales).t;
const uk = buildCatalogue('uk', openImmiConfig.locales).t;
// jsdom and Node use different Uint8Array classes; File#arrayBuffer is missing on the Node side.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};
// Tests run from the repo root (see the header), where the dom Vitest project lives.
const DEMO_DIR = `${resolvePath(process.cwd(), 'apps/openimmi/public/demo-vault')}/`;
const FIXED_LAST_MODIFIED = 1764496800000;
const VAULT_PATH = `${openImmiConfig.dataDir}/vault.json`;
let vaultText = '';
// The committed vault.json has dates relative to the day it was generated. Re-date it to the test clock
// with the generator's own offsets, keeping the committed file fingerprints, so the counts are stable.
beforeAll(async () => {
  const committed = parseVault(readFileSync(`${DEMO_DIR}${VAULT_PATH}`, 'utf8'));
  const fresh = await generateDemoVault(TEST_TODAY as IsoDate, demoTemplate, openImmiConfig, {
    encodeHeic: async () => ({ ok: true, value: new Uint8Array([0, 0, 0, 12, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]) }),
  });
  if (!committed.ok || !fresh.ok) throw new Error('DEMO_FIXTURE_FAILED');
  const freshVault = parseVault(fresh.value.vaultText);
  if (!freshVault.ok) throw new Error('DEMO_FIXTURE_FAILED');
  const byId = new Map(freshVault.value.documents.map((d) => [d.id, d]));
  vaultText = serializeVault({
    ...committed.value,
    dates: freshVault.value.dates,
    documents: committed.value.documents.map((d) => {
      const f = byId.get(d.id);
      const { issuedOn, expiresOn, ...rest } = d;
      void issuedOn;
      void expiresOn;
      return {
        ...rest,
        ...(f?.issuedOn === undefined ? {} : { issuedOn: f.issuedOn }),
        ...(f?.expiresOn === undefined ? {} : { expiresOn: f.expiresOn }),
      };
    }),
  });
});
type Fetch = NonNullable<Parameters<typeof mountApp>[0]['fetch']>;
/** Serves the real demo-vault manifest and files from disk, with the re-dated vault.json. */
function demoFetch(): Fetch {
  const prefix = `${TEST_BASE_URL}demo-vault/`;
  const respond = (body: unknown, bytes?: Uint8Array) =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body),
      arrayBuffer: () => {
        const b = bytes ?? new Uint8Array();
        return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
      },
    });
  return (url) => {
    if (!url.startsWith(prefix)) return Promise.reject(new Error('NETWORK_BLOCKED'));
    const path = decodeURIComponent(url.slice(prefix.length));
    if (path === 'manifest.json') {
      const raw = JSON.parse(readFileSync(`${DEMO_DIR}manifest.json`, 'utf8')) as { files: { path: string }[] };
      return respond({ files: raw.files.map((f) => ({ ...f, lastModified: FIXED_LAST_MODIFIED })) });
    }
    if (path === VAULT_PATH) return respond(null, new TextEncoder().encode(vaultText));
    try {
      return respond(null, new Uint8Array(readFileSync(`${DEMO_DIR}${path}`)));
    } catch {
      return Promise.reject(new Error('NOT_FOUND'));
    }
  };
}
async function openDemo(hash = ''): Promise<void> {
  mountApp({ config: openImmiConfig, fetch: demoFetch() });
  fireEvent.click(screen.getByRole('button', { name: en('ui.welcome.tryDemo') }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  if (hash !== '') window.location.hash = hash;
}
const RAW_KEY = /(^|\s)(ui|c|storage|platform)\.[A-Za-z][\w.]*/m;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});
describe('OpenImmi app smoke', () => {
  it('renders the Welcome screen with Open folder, the demo action and the footer (18.1, 17.6)', () => {
    mountApp({ config: openImmiConfig, fetch: demoFetch() });
    expect(screen.getByRole('button', { name: en('ui.welcome.tryDemo') })).toBeTruthy();
    expect(screen.getByRole('button', { name: en('ui.welcome.openFolder') })).toBeTruthy();
    expect(
      screen.getByText('OpenImmi organises your records. It is not legal advice and is not affiliated with any government.'),
    ).toBeTruthy();
  });
  it('opens the demo on the Dashboard with every count, warning and summary populated (18.1, 18.2)', async () => {
    await openDemo();
    const counts = (await screen.findByRole('heading', { name: en('ui.dashboard.counts.heading') })).closest('section') as HTMLElement;
    const chip = (label: string): number =>
      Number(within(counts).getByText(label).closest('.sk-chip')?.querySelector('.sk-chip-count')?.textContent ?? '0');
    expect(chip(en('ui.status.overdue'))).toBeGreaterThanOrEqual(1);
    expect(chip(en('ui.status.dueSoon'))).toBeGreaterThanOrEqual(1);
    expect(chip(en('ui.status.upcoming'))).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/documents? ha(s|ve) no expiry date/)).toBeTruthy();
    for (const name of ['Olena', 'Mykola', 'Sofiia', 'Bublyk']) expect(screen.getByRole('link', { name })).toBeTruthy();
    // The unlinked scan is an Unreviewed document.
    window.location.hash = '#/library';
    expect(await screen.findByText(/unreviewed document/i)).toBeTruthy();
  });
  it('adds two files as one document in memory, under the category folder (18.3)', async () => {
    await openDemo('#/library');
    const button = await screen.findByRole('button', { name: en('ui.add.button') });
    expect(button).toBeTruthy();
    const files = [new File(['one'], 'page1.txt', { type: 'text/plain' }), new File(['two'], 'page2.txt', { type: 'text/plain' })];
    fireEvent.change(screen.getByTestId('sk-add-input'), { target: { files } });
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Olena'));
    fireEvent.change(within(dialog).getByLabelText(en('ui.add.category')), { target: { value: 'identity' } });
    fireEvent.change(within(dialog).getByLabelText(en('ui.add.titleLabel')), { target: { value: 'Extra pages' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en('ui.add.confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(await screen.findByText('Extra pages'));
    await waitFor(() => expect(document.querySelectorAll('.sk-detail-file')).toHaveLength(2));
    // The row shows the category the files were copied under.
    expect((screen.getByText('Extra pages').closest('[role="option"]') as HTMLElement).textContent).toContain('Identity');
  });
  it('exports an .ics file with discreet titles by default (18.4)', async () => {
    await openDemo('#/settings');
    let blob: Blob | null = null;
    (URL as { createObjectURL: unknown }).createObjectURL = (b: Blob) => {
      blob = b;
      return 'blob:x';
    };
    (URL as { revokeObjectURL: unknown }).revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    fireEvent.click(await screen.findByRole('button', { name: en('ui.settings.calendar.download') }));
    await waitFor(() => expect(blob).not.toBeNull());
    const text = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(blob as unknown as Blob);
    });
    expect(text).toContain('BEGIN:VEVENT');
    for (const secret of ['Olena', 'Mykola', 'Sofiia', 'Bublyk', 'Passport', 'Rabies', 'Biometrics']) {
      expect(text).not.toContain(secret);
    }
  });
  it('shows the demo failure and keeps Open folder when the manifest request fails (18.5)', async () => {
    mountApp({ config: openImmiConfig, fetch: () => Promise.reject(new Error('NETWORK_BLOCKED')) });
    fireEvent.click(screen.getByRole('button', { name: en('ui.welcome.tryDemo') }));
    expect(await screen.findByText(en('ui.welcome.demoFailed'))).toBeTruthy();
    expect(screen.getByRole('button', { name: en('ui.welcome.openFolder') })).toBeTruthy();
  });
  it('shows the Ukraine page flag next to the Ukraine-linked date kinds (18.6, 8.6)', async () => {
    await openDemo('#/timeline');
    const stale = String(openImmiConfig.locales['en']?.['c.stale.ukraine']);
    const rows = await screen.findAllByText(new RegExp(stale.slice(0, 40)));
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const row = screen.getByText('Rabies booster').closest('li') as HTMLElement;
    expect(within(row).getByText(new RegExp(stale.slice(0, 40)))).toBeTruthy();
  });
  it('shows no raw message key in English or Ukrainian on any screen (6.3, 17.4)', async () => {
    await openDemo();
    const routes = ['dashboard', 'library', 'timeline', 'members', 'settings', 'privacy'];
    const sweep = async (label: string): Promise<void> => {
      for (const r of routes) {
        window.location.hash = `#/${r}`;
        await waitFor(() => expect(document.querySelector('main, [role="main"]')).not.toBeNull());
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(RAW_KEY.exec(document.body.textContent ?? '')?.[0], `${label} ${r}`).toBeUndefined();
      }
    };
    await sweep('en');
    window.location.hash = '#/settings';
    fireEvent.change(await screen.findByRole('combobox', { name: en('ui.settings.language') }), { target: { value: 'uk' } });
    await screen.findByRole('heading', { name: uk('ui.settings.language') });
    expect(document.documentElement.lang).toBe('uk');
    expect(
      screen.getByText(uk('ui.disclaimer', { appName: openImmiConfig.name })),
    ).toBeTruthy();
    await sweep('uk');
  });
});
