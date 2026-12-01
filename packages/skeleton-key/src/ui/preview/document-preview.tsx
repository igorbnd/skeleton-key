// Document preview (Req 13). Blob URLs are created only in this file: one per displayed PDF or
// image, revoked when the page changes, the preview closes, or the session changes or closes
// (Req 13.10, 13.11). Nothing is written to disk, IndexedDB, Cache API or storage, no request is
// made, and nothing is logged (Req 13.12 to 13.14, 23.1).
import { ChevronLeft, ChevronRight, FileText, Loader2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { Document } from '../../core';
import type { MessageKey } from '../../i18n';
import { errorMessageKey } from '../app/error-message';
import { useI18n } from '../app/i18n-provider';
import { useSession } from '../app/session-provider';
import { HeicPreview } from './heic-preview';
import { baseName, loadPreview } from './load';
import { clampPagerIndex } from './pager';
import './preview.css';

type Loaded =
  | { status: 'loading' }
  | { status: 'error'; code: MessageKey; missing: boolean }
  | {
      status: 'ready';
      kind: 'pdf' | 'image' | 'text' | 'heic' | 'other';
      url: string | null;
      text: string;
      truncated: boolean;
      size: number;
      mime: string;
      blob: Blob;
    };

export interface DocumentPreviewProps {
  doc: Document;
}

export function DocumentPreview({ doc }: DocumentPreviewProps): ReactNode {
  const { t, locale } = useI18n();
  const { session } = useSession();
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Loaded>({ status: 'loading' });
  const blobRef = useRef<Blob | null>(null);
  const count = doc.files.length;
  const at = clampPagerIndex(index, count);
  const file = doc.files[at];
  const path = file?.path;

  useEffect(() => {
    if (session === null || path === undefined) return;
    let cancelled = false;
    let url: string | null = null;
    setState({ status: 'loading' });
    void (async () => {
      const res = await session.readFile(path);
      if (cancelled) return;
      if (!res.ok) {
        setState({ status: 'error', code: errorMessageKey(res.error), missing: res.error === 'NOT_FOUND' });
        return;
      }
      try {
        const blob = res.value;
        const loaded = await loadPreview(blob, baseName(path));
        if (cancelled) return;
        blobRef.current = blob;
        if (loaded.kind === 'pdf') {
          url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        } else if (loaded.kind === 'image') {
          url = URL.createObjectURL(blob);
        }
        setState({
          status: 'ready',
          kind: loaded.kind,
          url,
          text: loaded.text ?? '',
          truncated: loaded.truncated === true,
          size: blob.size,
          mime: blob.type,
          blob,
        });
      } catch {
        if (!cancelled) setState({ status: 'error', code: 'ui.preview.failed', missing: false });
      }
    })();
    return () => {
      cancelled = true;
      blobRef.current = null;
      if (url !== null) URL.revokeObjectURL(url);
    };
  }, [session, path, attempt]);

  // Keep the pager in range if the file count changes (Req 13.9).
  useEffect(() => {
    setIndex((i) => clampPagerIndex(i, count));
  }, [count]);

  const go = useCallback(
    (delta: number) => setIndex((i) => clampPagerIndex(i + delta, count)),
    [count],
  );
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    }
  };

  const saveCopy = (): void => {
    const blob = blobRef.current;
    if (blob === null || path === undefined) return;
    const href = URL.createObjectURL(blob);
    const a = createAnchor(href, baseName(path));
    a.click();
    URL.revokeObjectURL(href);
  };

  if (count === 0 || file === undefined) return null;

  const n = at + 1;
  return (
    <section className="sk-preview" aria-label={t('ui.detail.preview.slot')} data-preview={doc.id}>
      <h3 className="sk-subheading">{t('ui.detail.preview.slot')}</h3>
      {count > 1 ? (
        <div className="sk-preview-pager" role="toolbar" aria-label={t('ui.preview.pager')} onKeyDown={onKeyDown}>
          <button type="button" className="sk-button" onClick={() => go(-1)} disabled={at === 0} aria-label={t('ui.preview.prev')}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span aria-live="polite" className="sk-preview-count">
            {t('ui.preview.pageOf', { n, total: count })}
          </span>
          <button type="button" className="sk-button" onClick={() => go(1)} disabled={at === count - 1} aria-label={t('ui.preview.next')}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div className="sk-preview-stage">
        {state.status === 'loading' ? (
          <p className="sk-preview-note" role="status">
            <Loader2 size={20} className="sk-spin" aria-hidden="true" />
            {t('ui.preview.loading')}
          </p>
        ) : state.status === 'error' ? (
          <div className="sk-preview-note" role="alert">
            <TriangleAlert size={20} aria-hidden="true" />
            <p>{t(state.missing ? 'ui.preview.missing' : state.code)}</p>
            <p className="sk-preview-safe">{t('ui.preview.safe')}</p>
            <button type="button" className="sk-button" onClick={() => setAttempt((a) => a + 1)}>
              {t('ui.session.action.tryAgain')}
            </button>
          </div>
        ) : state.kind === 'pdf' && state.url !== null ? (
          <iframe className="sk-preview-frame" src={state.url} title={t('ui.preview.pdfTitle', { n })} />
        ) : state.kind === 'image' && state.url !== null ? (
          <img className="sk-preview-image" src={state.url} alt={t('ui.preview.imageAlt', { n })} />
        ) : state.kind === 'text' ? (
          <>
            {/* Scrollable region: focusable so keyboard users can scroll it. */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <pre className="sk-preview-text" tabIndex={0}>
              {state.text}
            </pre>
            {state.truncated ? <p className="sk-preview-safe">{t('ui.preview.truncated')}</p> : null}
          </>
        ) : state.kind === 'heic' ? (
          <HeicPreview
            blob={state.blob}
            cacheKey={`${file.path}|${file.fingerprint.size}|${file.fingerprint.lastModified}`}
            alt={t('ui.preview.imageAlt', { n })}
            renderFallback={(note) => (
              <OtherPanel
                name={baseName(file.path)}
                size={state.size}
                mime={state.mime}
                locale={locale}
                note={note}
                onSave={saveCopy}
              />
            )}
          />
        ) : (
          <OtherPanel
            name={baseName(file.path)}
            size={state.size}
            mime={state.mime}
            locale={locale}
            note={t('ui.preview.noPreview')}
            onSave={saveCopy}
          />
        )}
      </div>
    </section>
  );
}

function createAnchor(href: string, name: string): HTMLAnchorElement {
  const a = globalThis.document.createElement('a');
  a.href = href;
  a.download = name;
  a.rel = 'noopener';
  return a;
}

interface OtherPanelProps {
  name: string;
  size: number;
  mime: string;
  locale: string;
  note: string;
  onSave: () => void;
}

function OtherPanel({ name, size, mime, locale, note, onSave }: OtherPanelProps): ReactNode {
  const { t } = useI18n();
  // Small files show bytes so they never read as "0 kB".
  const kb =
    size < 1024
      ? new Intl.NumberFormat(locale, { style: 'unit', unit: 'byte' }).format(size)
      : new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 }).format(size / 1024);
  return (
    <div className="sk-preview-note">
      <FileText size={20} aria-hidden="true" />
      <p>{note}</p>
      <dl className="sk-preview-details">
        <dt>{t('ui.preview.detail.name')}</dt>
        <dd>{name}</dd>
        <dt>{t('ui.preview.detail.size')}</dt>
        <dd>{kb}</dd>
        {mime !== '' ? (
          <>
            <dt>{t('ui.preview.detail.type')}</dt>
            <dd>{mime}</dd>
          </>
        ) : null}
      </dl>
      <button type="button" className="sk-button" onClick={onSave}>
        {t('ui.preview.open')}
      </button>
    </div>
  );
}
