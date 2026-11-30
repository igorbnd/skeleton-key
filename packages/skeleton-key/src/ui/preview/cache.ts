// Map-based LRU of preview blob URLs (Req 14.6-14.8, ui-P44).
// Single owner: `revoke` is called only from eviction in `put`, a same-key
// replacement with a different URL, and `clear`.

export const PREVIEW_CACHE_CAPACITY = 20;

export interface PreviewCache {
  get(key: string): { blobUrl: string } | undefined;
  put(key: string, entry: { blobUrl: string }): void;
  clear(): void;
}

export function createPreviewCache(max: number, revoke: (url: string) => void): PreviewCache {
  const map = new Map<string, { blobUrl: string }>();
  return {
    get(key) {
      const hit = map.get(key);
      if (hit === undefined) return undefined;
      map.delete(key);
      map.set(key, hit);
      return hit;
    },
    put(key, entry) {
      const old = map.get(key);
      if (old !== undefined) {
        map.delete(key);
        if (old.blobUrl !== entry.blobUrl) revoke(old.blobUrl);
      }
      map.set(key, entry);
      while (map.size > max) {
        const first = map.entries().next();
        if (first.done) break;
        map.delete(first.value[0]);
        revoke(first.value[1].blobUrl);
      }
    },
    clear() {
      const entries = [...map.values()];
      map.clear();
      for (const e of entries) revoke(e.blobUrl);
    },
  };
}
