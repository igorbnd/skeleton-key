// Smoke tests for the preview pipeline (Req 13.3, 13.4, 13.10, 13.11, 13.14, 27.4).
// URL.createObjectURL / revokeObjectURL are stubbed; the session is a stub with a controllable readFile.
import { Blob as NodeBlob } from 'node:buffer';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Document, RelPath } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { I18nProvider } from '../src/ui/app/i18n-provider';
import { DocumentPreview } from '../src/ui/preview/document-preview';
import { fixtureAppConfig } from './arbitraries';

const files = new Map<string, NodeBlob | 'NOT_FOUND'>();
// The session object must be referentially stable: the preview effect depends on it.
vi.mock('../src/ui/app/session-provider', () => {
  const value = {
    session: {
      readFile: (path: string) =>
        Promise.resolve(
          files.get(path) === 'NOT_FOUND' || !files.has(path)
            ? { ok: false, error: 'NOT_FOUND' }
            : { ok: true, value: files.get(path) },
        ),
    },
  };
  return { useSession: () => value };
});

const created: string[] = [];
const revoked: string[] = [];

function doc(paths: string[]): Document {
  return {
    id: 'd1',
    title: 'T',
    reviewed: true,
    category: 'identity',
    memberIds: [],
    tags: [],
    notes: '',
    fields: {},
    files: paths.map((p) => ({
      path: p as RelPath,
      fingerprint: { name: p, size: 1, lastModified: 1 },
      status: 'linked' as const,
    })),
  } as unknown as Document;
}

function show(paths: string[]): ReturnType<typeof render> {
  return render(
    <I18nProvider config={fixtureAppConfig.twoTypes} initialLocale="en">
      <DocumentPreview doc={doc(paths)} />
    </I18nProvider>,
  );
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

beforeEach(() => {
  files.clear();
  created.length = 0;
  revoked.length = 0;
  let n = 0;
  URL.createObjectURL = (() => {
    const u = `blob:stub/${++n}`;
    created.push(u);
    return u;
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = ((u: string) => {
    revoked.push(u);
  }) as typeof URL.revokeObjectURL;
});

afterEach(() => {
  cleanup();
});

describe('Preview smoke tests', () => {
  it('renders an iframe for PDF, img for images, pre for text and the panel for other (13.3, 13.4)', async () => {
    files.set('a.pdf', new NodeBlob(['%PDF-1.4\n']));
    files.set('b.png', new NodeBlob([PNG]));
    files.set('c.txt', new NodeBlob(['hello text']));
    files.set('d.bin', new NodeBlob([new Uint8Array([1, 2, 3, 4])]));

    const pdf = show(['a.pdf']);
    await waitFor(() => expect(pdf.container.querySelector('iframe')).not.toBeNull());
    pdf.unmount();

    const img = show(['b.png']);
    await waitFor(() => expect(img.container.querySelector('img')).not.toBeNull());
    img.unmount();

    const txt = show(['c.txt']);
    await waitFor(() => expect(txt.container.querySelector('pre')?.textContent).toBe('hello text'));
    txt.unmount();

    const other = show(['d.bin']);
    await screen.findByText(en['ui.preview.noPreview']);
    expect(screen.getByRole('button', { name: en['ui.preview.open'] })).toBeTruthy();
    other.unmount();
  });

  it('revokes the previous URL when paging and all URLs on unmount (13.10, 13.11)', async () => {
    files.set('a.png', new NodeBlob([PNG]));
    files.set('b.png', new NodeBlob([PNG]));
    const view = show(['a.png', 'b.png']);
    await waitFor(() => expect(created).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: en['ui.preview.next'] }));
    await waitFor(() => expect(created).toHaveLength(2));
    expect(revoked).toContain(created[0]);
    await act(async () => {
      view.unmount();
    });
    expect(revoked).toContain(created[1]);
    expect(new Set(revoked)).toEqual(new Set(created));
  });

  it('shows the missing state for a NOT_FOUND read and writes nothing (13.14)', async () => {
    const view = show(['gone.pdf']);
    await screen.findByText(en['ui.preview.missing']);
    expect(screen.getByText(en['ui.preview.safe'])).toBeTruthy();
    expect(created).toHaveLength(0);
    view.unmount();
  });
});
