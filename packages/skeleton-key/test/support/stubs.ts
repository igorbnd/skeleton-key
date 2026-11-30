import { defineApp, type AppConfig } from '../../src/core/config';
import type { Hasher } from '../../src/storage/hash';

/**
 * Deterministic 64-hex-character digest. NOT SHA-256: eight seeded FNV-1a style
 * lanes plus the length, so equal bytes give equal output and different bytes
 * practically never collide in tests.
 */
export const stubHasher: Hasher = async (bytes: Uint8Array): Promise<string> => {
  let out = '';
  for (let lane = 0; lane < 8; lane++) {
    let h = (0x811c9dc5 ^ Math.imul(lane + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h = Math.imul(h ^ (bytes[i] ?? 0), 0x01000193) >>> 0;
    }
    h = Math.imul(h ^ bytes.length, 0x01000193) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out;
};

export interface FixedClock {
  /** Epoch milliseconds. Pass this as `now`. */
  now: () => number;
  set(ms: number): void;
  /** Move by `ms`; negative values move the clock backwards. */
  advance(ms: number): void;
}

/** A settable clock that never reads the real time and may move backwards. */
export function fixedClock(startMs = 1_700_000_000_000): FixedClock {
  let t = startMs;
  return {
    now: () => t,
    set(ms) {
      t = ms;
    },
    advance(ms) {
      t += ms;
    },
  };
}

/** Deterministic ids: `<prefix>-1`, `<prefix>-2`, … */
export function counterIds(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/** A domain-free, valid config with `dataDir: '_testdata'`. */
export const testConfig: AppConfig = defineApp({
  id: 'testapp',
  name: 'Test App',
  locales: { en: { 'member.item': 'Item' }, uk: {} },
  memberTypes: [{ id: 'item', label: 'member.item', plural: 'member.items', icon: 'box', fields: [] }],
  categories: [
    { id: 'alpha', label: 'c.alpha', folderAliases: ['01 Alpha', 'Alpha'], uploadFolder: '01 Alpha', icon: 'file' },
    { id: 'beta', label: 'c.beta', folderAliases: ['02 Beta'], icon: 'folder' },
  ],
  dateKinds: [{ id: 'expiry', label: 'd.expiry', defaultLeadDays: 30 }],
  documentFields: [],
  dataDir: '_testdata',
  news: null,
  folderTemplates: [{ id: 'basic', label: 't.basic', folders: ['01 Alpha', '02 Beta'] }],
  theme: {},
  demoVault: 'demo-vault/manifest.json',
});
