// DOM smoke test for the Glovebox app (Req 5.10, 5.11).
// Mounts the kit app with `gloveboxConfig` and the real demo-vault files from `public/demo-vault`.
// Run from the repo root: `pnpm vitest run apps/glovebox`.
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
import { gloveboxConfig } from './config';

const en = buildCatalogue('en', gloveboxConfig.locales).t;
const uk = buildCatalogue('uk', gloveboxConfig.locales).t;

// jsdom and Node use different Uint8Array classes; File#arrayBuffer is missing on the Node side.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

// Tests run from the repo root (see the header), where the dom Vitest project lives.
const DEMO_DIR = `${resolvePath(process.cwd(), 'apps/glovebox/public/demo-vault')}/`;
const FIXED_LAST_MODIFIED = 1764496800000;
const VAULT_PATH = `${gloveboxConfig.dataDir}/vault.json`;
let vaultText = '';

// The committed vault.json has dates relative to the day it was generated. Re-date it to the test clock
// with the generator's own offsets, keeping the committed file fingerprints, so the counts are stable.
beforeAll(async () => {
  const committed = parseVault(readFileSync(`${DEMO_DIR}${VAULT_PATH}`, 'utf8'));
  const fresh = await generateDemoVault(TEST_TODAY as IsoDate, demoTemplate, gloveboxConfig, {
    encodeHeic: async () => ({ ok: false, error: 'HEIC_UNUSED' }) as never,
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
  mountApp({ config: gloveboxConfig, fetch: demoFetch() });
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

describe('Glovebox app smoke', () => {
  it('opens the demo with overdue, due-soon and upcoming counts and no raw key, in en and uk (5.10)', async () => {
    await openDemo();
    const countsFor = async (t: typeof en): Promise<void> => {
      const counts = (await screen.findByRole('heading', { name: t('ui.dashboard.counts.heading') })).closest('section') as HTMLElement;
      const chip = (label: string): number =>
        Number(within(counts).getByText(label).closest('.sk-chip')?.querySelector('.sk-chip-count')?.textContent ?? '0');
      expect(chip(t('ui.status.overdue'))).toBeGreaterThanOrEqual(1);
      expect(chip(t('ui.status.dueSoon'))).toBeGreaterThanOrEqual(1);
      expect(chip(t('ui.status.upcoming'))).toBeGreaterThanOrEqual(1);
      expect(RAW_KEY.exec(document.body.textContent ?? '')?.[0]).toBeUndefined();
    };
    await countsFor(en);
    expect(screen.getByRole('link', { name: 'Blue hatchback' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'The flat' })).toBeTruthy();

    window.location.hash = '#/settings';
    fireEvent.change(await screen.findByRole('combobox', { name: en('ui.settings.language') }), { target: { value: 'uk' } });
    await screen.findByRole('heading', { name: uk('ui.settings.language') });
    expect(document.documentElement.lang).toBe('uk');
    window.location.hash = '#/dashboard';
    await countsFor(uk);
  });

  it('adds files in memory under the category folder, says it copies, and deletes nothing (5.11)', async () => {
    await openDemo('#/library');
    await screen.findByRole('button', { name: en('ui.add.button') });
    await screen.findAllByRole('option');
    const before = document.querySelectorAll('[role="option"]').length;
    const titlesBefore = Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent);
    const files = [new File(['one'], 'page1.txt', { type: 'text/plain' }), new File(['two'], 'page2.txt', { type: 'text/plain' })];
    fireEvent.change(screen.getByTestId('sk-add-input'), { target: { files } });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(en('ui.add.copies'))).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText('Blue hatchback'));
    fireEvent.change(within(dialog).getByLabelText(en('ui.add.category')), { target: { value: 'mot' } });
    fireEvent.change(within(dialog).getByLabelText(en('ui.add.titleLabel')), { target: { value: 'Extra pages' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en('ui.add.confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(await screen.findByText('Extra pages'));
    await waitFor(() => expect(document.querySelectorAll('.sk-detail-file')).toHaveLength(2));
    // Nothing was removed or replaced: every earlier row is still listed, plus the new one.
    const titlesAfter = Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent);
    expect(titlesAfter.length).toBe(before + 1);
    for (const t of titlesBefore) expect(titlesAfter).toContain(t);
  });
});
