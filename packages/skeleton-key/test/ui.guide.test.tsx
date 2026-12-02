// Guide screen tests (jsdom). The page is static: no session, no network.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import fc from 'fast-check';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../src/core';
import { I18nProvider } from '../src/ui/app/i18n-provider';
import { Guide } from '../src/ui/screens/guide/guide';
import { GUIDE_SECTIONS, guideAnchorId } from '../src/ui/screens/guide/model';
import { appConfigVariant, fixtureAppConfig, numRuns } from './arbitraries';

const runs = Math.min(numRuns, 50);
const back = { screen: 'welcome' } as const;
const withLocales = (c: AppConfig): AppConfig => ({ ...c, locales: { en: {}, uk: {}, ...c.locales } });

function page(config: AppConfig, locale: 'en' | 'uk' = 'en', backTo: Parameters<typeof Guide>[0]['backTo'] = back): ReactNode {
  const c = withLocales(config);
  return (
    <I18nProvider config={c} initialLocale={locale}>
      <Guide config={c} backTo={backTo} />
    </I18nProvider>
  );
}

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn(() => Promise.reject(new Error('NETWORK_FORBIDDEN')));
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('Guide', () => {
  it('ui-P71 guide: renders for any valid config', () => {
    // Feature: folder-guide, Property 6: the guide renders for any valid config
    fc.assert(
      fc.property(appConfigVariant, fc.constantFrom<'en' | 'uk'>('en', 'uk'), (config, locale) => {
        const { container, unmount } = render(page(config, locale));
        for (const s of GUIDE_SECTIONS) expect(container.querySelectorAll(`#${guideAnchorId(s.id)}`)).toHaveLength(1);
        expect(container.querySelectorAll('nav.sk-guide-toc a')).toHaveLength(GUIDE_SECTIONS.length);
        const text = container.textContent ?? '';
        expect(text.includes('ui.guide.structure.noTemplate')).toBe(false);
        expect(text).not.toMatch(/\bui\.guide\.[A-Za-z.]+/);
        const other = { ...config, news: config.news === null ? { defaultCountry: 'GB', sources: 's.json' } : null };
        const html = container.innerHTML;
        unmount();
        const second = render(page(other, locale));
        expect(second.container.innerHTML).toBe(html);
        second.unmount();
        expect(fetchSpy).not.toHaveBeenCalled();
      }),
      { numRuns: runs },
    );
  });

  it('shows the empty-state sentences for no templates and no categories', () => {
    const empty: AppConfig = { ...fixtureAppConfig.twoTypes, categories: [], folderTemplates: [] };
    render(page(empty));
    expect(screen.getByText('This app has no recommended folder layout. Any layout works.')).toBeTruthy();
    expect(screen.getByText('This app defines no categories, so every file is uncategorised.')).toBeTruthy();
  });

  it('ui-P69 guide: TOC targets exist once; activating one keeps the hash and focuses the heading', () => {
    // Feature: folder-guide, Property 4: anchors unique and TOC targets exist (DOM half)
    window.location.hash = '#/guide';
    const { container } = render(page(fixtureAppConfig.twoTypes));
    const links = container.querySelectorAll<HTMLAnchorElement>('nav.sk-guide-toc a');
    expect(links).toHaveLength(GUIDE_SECTIONS.length);
    links.forEach((link, i) => {
      const id = guideAnchorId((GUIDE_SECTIONS[i] as (typeof GUIDE_SECTIONS)[number]).id);
      expect(container.querySelectorAll(`#${id}`)).toHaveLength(1);
      fireEvent.click(link);
      expect(window.location.hash).toBe('#/guide');
      expect(document.activeElement?.id).toBe(id);
    });
  });

  it('ui-P70 guide: no hard-coded app names or data folders', () => {
    // Feature: folder-guide, Property 5: no hard-coded app names or data folders
    fc.assert(
      fc.property(appConfigVariant, fc.constantFrom<'en' | 'uk'>('en', 'uk'), (config, locale) => {
        const { container, unmount } = render(page(config, locale));
        const text = container.textContent ?? '';
        const folders = text.match(/(?<![\w.])_[A-Za-z0-9-]+(?=\/)/g) ?? [];
        for (const f of folders) expect(f).toBe(config.dataDir);
        expect(text).toContain(config.dataDir);
        for (const name of ['open' + 'immi', 'glove' + 'box']) {
          if (!`${config.id} ${config.name} ${config.dataDir}`.toLowerCase().includes(name)) expect(text.toLowerCase()).not.toContain(name);
        }
        unmount();
      }),
      { numRuns: runs },
    );
  });

  it('ui-P74 guide: repository link renders only when set', () => {
    // Feature: folder-guide, Property 10: the repository link renders only when set, and safely
    fc.assert(
      fc.property(appConfigVariant, (base) => {
        const { repositoryUrl: _unused, ...rest } = base;
        void _unused;
        const unset = rest as AppConfig;
        const a = render(page(unset));
        expect(a.container.querySelectorAll('a[href^="http"]')).toHaveLength(templateLinks(unset));
        expect(a.container.textContent).not.toContain('Source repository');
        const unsetHtml = a.container.innerHTML;
        a.unmount();
        const url = base.repositoryUrl ?? 'https://repo.example.test/x';
        const b = render(page({ ...unset, repositoryUrl: url }));
        const anchors = [...b.container.querySelectorAll<HTMLAnchorElement>('a[href]')].filter((el) => el.getAttribute('href') === url);
        expect(anchors).toHaveLength(1);
        const [anchor] = anchors as [HTMLAnchorElement];
        expect(anchor.rel).toContain('noopener');
        expect(anchor.rel).toContain('noreferrer');
        expect(anchor.hasAttribute('target')).toBe(false);
        expect(b.container.textContent).toContain(new URL(url).host);
        expect(b.container.innerHTML.replace(anchor.closest('p')?.outerHTML ?? '', '')).toBe(unsetHtml.replace(/<p class="sk-guide-repo">.*?<\/p>/, ''));
        b.unmount();
        expect(fetchSpy).not.toHaveBeenCalled();
      }),
      { numRuns: runs },
    );
  });

  it('renders uk plural forms', () => {
    render(page(fixtureAppConfig.twoTypes, 'uk'));
    expect(screen.getAllByText(/5000 файлів/).length).toBeGreaterThan(0);
  });

  it('shows the back link target it is given', () => {
    render(page(fixtureAppConfig.twoTypes, 'en', { screen: 'dashboard' }));
    expect(screen.getByRole('link', { name: /Back to the dashboard/ }).getAttribute('href')).toBe('#/dashboard');
  });
});

function templateLinks(config: AppConfig): number {
  return config.folderTemplates.filter((t) => t.officialLink !== undefined).length;
}
