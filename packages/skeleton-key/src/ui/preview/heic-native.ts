// One-shot native HEIC capability probe (Req 14.1, 14.2, 14.15). Decodes the bundled sample with a throwaway
// image element. Never throws; any failure means "not native". No request is made: the sample is a blob URL.
import { heicSampleBytes } from './heic-sample';

export interface NativeCheckDeps {
  createImage: () => HTMLImageElement;
  createUrl: (blob: Blob) => string;
  revokeUrl: (url: string) => void;
}

const browserDeps: NativeCheckDeps = {
  createImage: () => new Image(),
  createUrl: (b) => URL.createObjectURL(b),
  revokeUrl: (u) => URL.revokeObjectURL(u),
};

export async function checkNativeHeic(deps: NativeCheckDeps = browserDeps): Promise<boolean> {
  let url: string | null = null;
  try {
    url = deps.createUrl(new Blob([heicSampleBytes()], { type: 'image/heic' }));
    const img = deps.createImage();
    img.src = url;
    await img.decode();
    return img.naturalWidth > 0 && img.naturalHeight > 0;
  } catch {
    return false;
  } finally {
    if (url !== null) deps.revokeUrl(url);
  }
}
