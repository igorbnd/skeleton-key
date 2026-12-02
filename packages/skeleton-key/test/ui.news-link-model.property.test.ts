import { describe, expect, it } from 'vitest';
import { newsBackTarget } from '../src/ui/screens/news/news-link-model';

describe('news-link-model', () => {
  it('newsBackTarget: dashboard with a session, welcome without', () => {
    expect(newsBackTarget(true)).toEqual({ screen: 'dashboard' });
    expect(newsBackTarget(false)).toEqual({ screen: 'welcome' });
  });
});
