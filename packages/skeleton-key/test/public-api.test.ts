import { describe, expect, it } from 'vitest';
import * as core from '@skeleton-key/kit/core';
import * as storage from '@skeleton-key/kit/storage';
import * as platform from '@skeleton-key/kit/platform';
import * as news from '@skeleton-key/kit/news';
import * as root from '@skeleton-key/kit';

const documented = [
  'ok', 'err', 'parseVault', 'serializeVault', 'migrate', 'LATEST_SCHEMA_VERSION', 'toRelPath', 'inferCategory',
  'isValidIsoDate', 'addDays', 'diffDays', 'addMonths', 'compareIso', 'deriveDates', 'statusOf', 'resolveLeadDays',
  'sortDates', 'upcoming', 'nextOccurrence', 'reconcile', 'mergeDocuments', 'splitFile', 'documentStatus',
  'filterDocuments', 'classifyFile', 'sanitizeFileName', 'uniqueName', 'toIcs', 'validateAppConfig', 'defineApp',
  'categoriesFor', 'validateAgainstConfig',
];

describe('public API', () => {
  it('exports every documented function from @skeleton-key/kit/core', () => {
    for (const name of documented) expect(typeof (core as Record<string, unknown>)[name], name).not.toBe('undefined');
  });
  it('re-exports the same API from the package root', () => {
    for (const name of documented) expect((root as Record<string, unknown>)[name]).toBe((core as Record<string, unknown>)[name]);
  });
});
describe('storage and platform entry points', () => {
  it('pins the storage runtime exports', () => {
    expect(Object.keys(storage).sort()).toEqual([
      'DEFAULT_MAX_FILES', 'FileInputAdapter', 'FsAccessAdapter', 'MAX_BACKUPS', 'MemoryAdapter', 'SESSION_ERROR_CODES', 'STORAGE_ERROR_CODES', 'createEmptyVault',
      'errorCode', 'mapDomError', 'mapLimit', 'openSession', 'storageErrorKey', 'subtleSha256', 'toHex',
    ]);
  });
  it('pins the platform runtime exports', () => {
    expect(Object.keys(platform).sort()).toEqual([
      'DB_NAME', 'chooseMode', 'createHandleStore', 'createPermissionController', 'detectCapabilities',
      'groupByOrigin', 'observeNetwork', 'permissionReducer', 'persistOnce',
    ]);
  });

  it('pins the news runtime exports and resolves the subpath', () => {
    // Extend this list as news modules are added (normalise, filter, merge, createNewsWorker, ...).
    expect(Object.keys(news).sort()).toEqual(['buildPageUpdatedItem', 'canonicalUrl', 'createNewsWorker', 'fetchWatchedPage', 'filter', 'merge', 'normalise', 'parseNewsSources', 'parseSnapshot', 'resolveNewsCountry', 'runScheduledRefresh', 'serializeSnapshot', 'toCountryCode']);
  });
});
describe('ui entry point', () => {
  it('exports FlagIcon and FlagProvider', async () => {
    const ui = (await import('@skeleton-key/kit/ui')) as Record<string, unknown>;
    expect(typeof ui['FlagIcon']).toBe('function');
    expect(typeof ui['FlagProvider']).toBe('function');
  });
});
