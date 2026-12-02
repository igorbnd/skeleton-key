// News screen (news-page Req 3, 10.3): content, order, back link, one h1, every item shown.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { freshIndexedDb, installNewsFake, item, newsBody } from './support/news-ui';

const config = fixtureAppConfig.twoTypes;
beforeEach(() => {
  resetSuggestedCountryForTest();
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('News screen', () => {
  it('without a session: one h1, back link to welcome, banner, list, attribution, note, every item', async () => {
    installNewsFake({ news: () => newsBody(Array.from({ length: 12 }, (_, i) => item(i + 1))) });
    const { container } = mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await screen.findByText('Headline 1');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.news.title']);
    expect(screen.getByRole('link', { name: new RegExp(en['ui.news.back.welcome']) }).getAttribute('href')).toBe('#/welcome');
    expect(container.querySelectorAll('.sk-news-item')).toHaveLength(12);
    const section = container.querySelector('section.sk-news-panel') as HTMLElement;
    expect(section.getAttribute('aria-label')).toBe(en['ui.news.title']);
    expect(section.querySelector('h2')).toBeNull();
    const order = [
      section.querySelector('.sk-news-banner, [data-slot="country-banner"]') ?? section.firstElementChild,
      section.querySelector('ul.sk-news-list'),
      section.querySelectorAll('.sk-news-foot')[0],
      section.querySelectorAll('.sk-news-foot')[1],
    ] as Element[];
    for (let i = 0; i + 1 < order.length; i++) {
      expect(order[i]!.compareDocumentPosition(order[i + 1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(section.querySelectorAll('.sk-news-foot')[1]?.textContent).toBe(en['ui.news.notAdvice']);
  });

  it('with a session: back link goes to the dashboard', async () => {
    installNewsFake();
    mountApp({ config, env: freshIndexedDb().env });
    fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    window.location.hash = '#/news';
    await screen.findByRole('link', { name: new RegExp(en['ui.news.back.dashboard']) });
    expect(screen.getByRole('link', { name: new RegExp(en['ui.news.back.dashboard']) }).getAttribute('href')).toBe('#/dashboard');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.news.title']);
  });
});
