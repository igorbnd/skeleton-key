// HEIC rendering (Req 14.1 to 14.4, 14.6, 14.9, 14.10). Native browsers show the file itself through a blob URL;
// others decode in a worker (loaded on first use) to a JPEG blob. Blob URLs are owned by the session cache, which
// revokes them on eviction and on session change; this component never creates one it does not hand to the cache.
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../app/i18n-provider';
import { useSession } from '../app/session-provider';
import { HeicError } from './heic';
import type { HeicErrorCode } from './heic';
import { heicRuntime } from './heic-runtime';

export interface HeicPreviewProps {
  blob: Blob;
  /** Identifies this file version for the cache (path, size, modified time). Never logged. */
  cacheKey: string;
  alt: string;
  /** The generic details panel with "Open / save a copy", given the translated note to show. */
  renderFallback: (note: string) => ReactNode;
}

type State =
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error'; code: HeicErrorCode };

export function HeicPreview({ blob, cacheKey, alt, renderFallback }: HeicPreviewProps): ReactNode {
  const { t } = useI18n();
  const { session } = useSession();
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    const rt = heicRuntime(session);
    void (async () => {
      const hit = rt.cache.get(cacheKey);
      if (hit !== undefined) {
        setState({ status: 'ready', url: hit.blobUrl });
        return;
      }
      try {
        const native = await rt.native();
        if (cancelled) return;
        let url: string;
        if (native) {
          url = URL.createObjectURL(new Blob([blob], { type: 'image/heic' }));
        } else {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const decoded = await rt.decoder().decode(bytes);
          url = URL.createObjectURL(decoded.blob);
        }
        const existing = rt.cache.get(cacheKey);
        if (existing !== undefined) {
          URL.revokeObjectURL(url);
          url = existing.blobUrl;
        } else {
          rt.cache.put(cacheKey, { blobUrl: url });
        }
        if (!cancelled) setState({ status: 'ready', url });
      } catch (e) {
        const code: HeicErrorCode = e instanceof HeicError ? e.code : 'HEIC_DECODE_FAILED';
        if (code === 'HEIC_DECODE_FAILED') rt.dropDecoder();
        if (!cancelled) setState({ status: 'error', code });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, cacheKey, session]);

  if (state.status === 'loading') {
    return (
      <p className="sk-preview-note" role="status">
        <Loader2 size={20} className="sk-spin" aria-hidden="true" />
        {t('ui.preview.heicDecoding')}
      </p>
    );
  }
  if (state.status === 'error') {
    return <div role="alert">{renderFallback(t(`ui.error.${state.code}`))}</div>;
  }
  return (
    <img
      className="sk-preview-image"
      src={state.url}
      alt={alt}
      onError={() => setState({ status: 'error', code: 'HEIC_DECODE_FAILED' })}
    />
  );
}
