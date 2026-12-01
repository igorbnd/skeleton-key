import type { NewsItem } from './types';

const fold = (text: string): string => text.normalize('NFC').toLowerCase();

/**
 * Keeps an item iff (include is empty/absent or some include term matches)
 * and no exclude term matches. Terms are compared as substrings of the
 * NFC case-folded `title + ' ' + summary`. Single pass, input order preserved.
 */
export function filter(
  items: readonly NewsItem[],
  rules: { include?: string[]; exclude?: string[] },
): NewsItem[] {
  const include = (rules.include ?? []).map(fold);
  const exclude = (rules.exclude ?? []).map(fold);
  return items.filter((item) => {
    const haystack = fold(`${item.title} ${item.summary}`);
    if (exclude.some((term) => haystack.includes(term))) return false;
    return include.length === 0 || include.some((term) => haystack.includes(term));
  });
}
