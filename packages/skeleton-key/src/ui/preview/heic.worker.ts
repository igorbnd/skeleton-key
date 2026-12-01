// HEIC decode worker (Req 14.3, 14.4, 14.13, 14.14). Loads the unmodified libheif bundle from the page's own
// origin on the first request, decodes in WebAssembly, downscales to at most `maxSide`, and answers with a
// JPEG blob. It makes no network request of its own (the .wasm is inside the bundle) and logs nothing.
import { downscale } from './heic';
import type { HeicRequest, HeicResponse } from './heic';

interface Frame {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}
interface HeifImage {
  get_width(): number;
  get_height(): number;
  display(target: Frame, done: (result: Frame | null) => void): void;
}
interface Libheif {
  HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[] };
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<HeicRequest>) => void) | null;
  postMessage(message: HeicResponse): void;
};

let loaded: Promise<Libheif> | null = null;

function load(url: string): Promise<Libheif> {
  loaded ??= (async () => {
    // Dynamic import of a same-origin URL. Not a JavaScript eval; WebAssembly compiles under 'wasm-unsafe-eval'.
    const mod = (await import(/* @vite-ignore */ url)) as { default: () => Libheif | Promise<Libheif> };
    return await mod.default();
  })();
  return loaded;
}

async function decode(req: HeicRequest): Promise<HeicResponse> {
  const lib = await load(req.libheifUrl);
  const images = new lib.HeifDecoder().decode(new Uint8Array(req.bytes));
  const image = images[0];
  if (image === undefined) return { id: req.id, ok: false, code: 'HEIC_DECODE_FAILED' };
  const width = image.get_width();
  const height = image.get_height();
  const target: Frame = { data: new Uint8ClampedArray(width * height * 4), width, height };
  const shown = await new Promise<Frame | null>((resolve) => image.display(target, resolve));
  if (shown === null) return { id: req.id, ok: false, code: 'HEIC_DECODE_FAILED' };
  const full = new OffscreenCanvas(width, height);
  const fullCtx = full.getContext('2d');
  if (fullCtx === null) return { id: req.id, ok: false, code: 'HEIC_DECODE_FAILED' };
  fullCtx.putImageData(new ImageData(shown.data, width, height), 0, 0);
  const size = downscale(width, height, req.maxSide);
  const out = new OffscreenCanvas(size.width, size.height);
  const outCtx = out.getContext('2d');
  if (outCtx === null) return { id: req.id, ok: false, code: 'HEIC_DECODE_FAILED' };
  // JPEG has no alpha: paint a white page first so transparent areas do not turn black.
  outCtx.fillStyle = '#fff';
  outCtx.fillRect(0, 0, size.width, size.height);
  outCtx.drawImage(full, 0, 0, size.width, size.height);
  const blob = await out.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return { id: req.id, ok: true, blob, width: size.width, height: size.height };
}

scope.onmessage = (e) => {
  const req = e.data;
  decode(req).then(
    (res) => scope.postMessage(res),
    () => scope.postMessage({ id: req.id, ok: false, code: 'HEIC_DECODE_FAILED' }),
  );
};
