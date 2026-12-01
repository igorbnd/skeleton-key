// HEIC smoke tests (Req 14.2, 14.3, 14.9, 14.10, 27.4). The native probe runs against a stubbed `Image`; the real
// worker client runs against a fake Worker, so the decoder is only "loaded" when the factory is called.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { I18nProvider } from '../src/ui/app/i18n-provider';
import { createHeicWorkerDecoder } from '../src/ui/preview/heic';
import type { HeicRequest, HeicResponse } from '../src/ui/preview/heic';
import { checkNativeHeic } from '../src/ui/preview/heic-native';
import { HeicPreview } from '../src/ui/preview/heic-preview';
import { configureHeicRuntime } from '../src/ui/preview/heic-runtime';
import { fixtureAppConfig } from './arbitraries';

const session = {};
vi.mock('../src/ui/app/session-provider', () => ({ useSession: () => ({ session }) }));

type Reply = 'ok' | 'error';
let workersCreated = 0;
let reply: Reply = 'ok';

class FakeWorker {
  onmessage: ((e: MessageEvent<HeicResponse>) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage(req: HeicRequest): void {
    queueMicrotask(() => {
      const res: HeicResponse =
        reply === 'ok'
          ? { id: req.id, ok: true, blob: new Blob(['jpg'], { type: 'image/jpeg' }), width: 1, height: 1 }
          : { id: req.id, ok: false, code: 'HEIC_DECODE_FAILED' };
      this.onmessage?.({ data: res } as MessageEvent<HeicResponse>);
    });
  }
  terminate(): void {}
}

function stubImage(native: boolean): () => HTMLImageElement {
  return () =>
    ({
      src: '',
      naturalWidth: native ? 16 : 0,
      naturalHeight: native ? 16 : 0,
      decode: () => (native ? Promise.resolve() : Promise.reject(new Error('x'))),
    }) as unknown as HTMLImageElement;
}

function setup(opts: { native: boolean; createWorker: () => Worker }): void {
  configureHeicRuntime({
    checkNative: () =>
      checkNativeHeic({ createImage: stubImage(opts.native), createUrl: () => 'blob:probe', revokeUrl: () => {} }),
    createDecoder: () => createHeicWorkerDecoder(opts.createWorker, 'libheif-stub'),
    revokeUrl: () => {},
  });
}

const okWorker = (): Worker => {
  workersCreated++;
  return new FakeWorker() as unknown as Worker;
};

function show(key: string): ReturnType<typeof render> {
  return render(
    <I18nProvider config={fixtureAppConfig.twoTypes} initialLocale="en">
      <HeicPreview
        blob={new Blob([new Uint8Array([1, 2, 3])])}
        cacheKey={key}
        alt="preview"
        renderFallback={(note) => <p>{note}</p>}
      />
    </I18nProvider>,
  );
}

beforeEach(() => {
  workersCreated = 0;
  reply = 'ok';
  let n = 0;
  URL.createObjectURL = (() => `blob:stub/${++n}`) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
});

afterEach(() => {
  cleanup();
  configureHeicRuntime();
});

describe('HEIC smoke tests', () => {
  it('native support shows the image and never creates the decoder worker (14.2)', async () => {
    setup({ native: true, createWorker: okWorker });
    show('a');
    expect(await screen.findByRole('img')).toBeTruthy();
    expect(workersCreated).toBe(0);
  });

  it('non-native loads the decoder once and reuses it (14.3)', async () => {
    setup({ native: false, createWorker: okWorker });
    const first = show('a');
    expect(await first.findByRole('img')).toBeTruthy();
    first.unmount();
    show('b');
    expect(await screen.findByRole('img')).toBeTruthy();
    expect(workersCreated).toBe(1);
  });

  it('a decoder error shows HEIC_DECODE_FAILED (14.10)', async () => {
    reply = 'error';
    setup({ native: false, createWorker: okWorker });
    show('a');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(en['ui.error.HEIC_DECODE_FAILED']));
  });

  it('a missing Worker shows HEIC_UNSUPPORTED (14.9)', async () => {
    setup({
      native: false,
      createWorker: () => {
        throw new Error('no Worker');
      },
    });
    show('a');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(en['ui.error.HEIC_UNSUPPORTED']));
  });
});
