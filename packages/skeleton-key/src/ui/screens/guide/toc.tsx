// Table of contents. A real `#section` href would replace the route hash, so entries keep the
// route hash as their href and scroll and focus on activation instead.
import type { MouseEvent, ReactNode } from 'react';
import { useI18n } from '../../app/i18n-provider';
import { serializeHash } from '../../app/route';
import { GUIDE_SECTIONS, guideAnchorId } from './model';

export function jumpTo(id: string): void {
  const el = document.getElementById(id);
  if (el === null) return;
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView();
  el.focus({ preventScroll: true });
}

export function Toc(): ReactNode {
  const { t } = useI18n();
  const href = serializeHash({ screen: 'guide' });
  return (
    <nav className="sk-guide-toc" aria-label={t('ui.guide.toc')}>
      <p className="sk-eyebrow sk-guide-toc-title">{t('ui.guide.toc')}</p>
      <ol className="sk-guide-toc-list">
        {GUIDE_SECTIONS.map((section) => (
          <li key={section.id}>
            <a
              className="sk-link sk-guide-toc-link"
              href={href}
              onClick={(e: MouseEvent<HTMLAnchorElement>) => {
                e.preventDefault();
                jumpTo(guideAnchorId(section.id));
              }}
            >
              {t(section.title)}
            </a>
            <span className="sk-muted sk-guide-toc-summary">{t(section.summary)}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
