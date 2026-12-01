import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseNewsSources } from '@skeleton-key/kit/news';
import { openImmiConfig } from './config';
// Requirements 10.2, 10.4, 2.6.
const raw: unknown = JSON.parse(
  readFileSync(new URL('../config/news-sources.json', import.meta.url), 'utf8'),
);

describe('news sources config', () => {
  it('passes parseNewsSources with the GB entry', () => {
    const parsed = parseNewsSources(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const gb = parsed.value['GB'];
    expect(gb?.feeds).toHaveLength(3);
    expect(gb?.allowedHosts).toEqual(['www.gov.uk']);
    expect(gb?.attribution).toBe(
      'Contains public sector information licensed under the Open Government Licence v3.0.',
    );
    expect(gb?.watchedPages).toEqual([
      '/guidance/bringing-your-pet-to-the-uk-from-ukraine',
      '/bring-pet-to-great-britain',
      '/evisa',
    ]);
  });

  it('config.news points at the file', () => {
    expect(openImmiConfig.news).toEqual({
      defaultCountry: 'GB',
      sources: 'config/news-sources.json',
    });
  });
});
