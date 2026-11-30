import { describe, expect, it } from 'vitest';
import * as core from '@skeleton-key/kit/core';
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
