// Pure Settings logic (Req 19.1 to 19.7).
import { describe, expect, it } from 'vitest';
import type { DateEntry, IsoDate, Vault } from '../src/core';
import { createEmptyVault } from '../src/storage';
import {
  applyColorScheme,
  buildCalendar,
  isDiscreet,
  leadDaysFor,
  localeTarget,
  parseColorScheme,
  parseLeadDays,
  selectExportEntries,
  withDiscreet,
  withLeadDays,
} from '../src/ui/forms/settings';
import { fixtureAppConfig } from './arbitraries';

const config = fixtureAppConfig.twoTypes;
const entry = (id: string, date: string, title: string, extra: Partial<DateEntry> = {}): DateEntry => ({
  id,
  kind: 'expiry',
  date: date as IsoDate,
  title,
  memberIds: ['m1'],
  documentIds: [],
  recurrence: null,
  done: false,
  ...extra,
});
const base = (): Vault => ({
  ...createEmptyVault(config, { now: () => 1_700_000_000_000, nextId: () => 'v1' }),
  members: [{ id: 'm1', type: 'alpha', displayName: 'Secret Name', color: 'amber', fields: {} }],
  dates: [entry('e1', '2030-05-01', 'Secret Title'), entry('e2', '2030-06-01', 'Other'), entry('e3', '2030-07-01', 'Done', { done: true })],
});

describe('lead days', () => {
  it('accepts whole numbers 0..3650', () => {
    expect(parseLeadDays('0')).toEqual({ ok: true, value: 0 });
    expect(parseLeadDays(' 3650 ')).toEqual({ ok: true, value: 3650 });
  });
  it.each(['', '-1', '3651', '1.5', '1e2', 'abc', '99999999'])('refuses %j with INVALID_LEAD_DAYS', (s) => {
    expect(parseLeadDays(s)).toEqual({ ok: false, code: 'INVALID_LEAD_DAYS' });
  });
  it('stores per kind and reads back, defaulting to the kind default', () => {
    const v = base();
    expect(leadDaysFor(v, config, 'expiry')).toBe(30);
    expect(leadDaysFor(withLeadDays(v, 'expiry', 7), config, 'expiry')).toBe(7);
  });
});

describe('discreet and scheme', () => {
  it('is on by default and can be turned off', () => {
    expect(isDiscreet(base())).toBe(true);
    expect(isDiscreet(withDiscreet(base(), false))).toBe(false);
  });
  it('system removes data-theme, light and dark set it', () => {
    const attrs = new Map<string, string>();
    const t = { setAttribute: (k: string, v: string) => void attrs.set(k, v), removeAttribute: (k: string) => void attrs.delete(k) };
    applyColorScheme(t, 'dark');
    expect(attrs.get('data-theme')).toBe('dark');
    applyColorScheme(t, 'system');
    expect(attrs.has('data-theme')).toBe(false);
    expect(parseColorScheme('purple')).toBe('system');
  });
  it('picks the locale store by session', () => {
    expect(localeTarget(true)).toBe('vault');
    expect(localeTarget(false)).toBe('preferences');
  });
});

describe('calendar export', () => {
  const input = (v: Vault, scope: 'all' | 'selected', ids: string[] = []) => ({
    vault: v,
    config,
    scope,
    selectedIds: new Set(ids),
    today: '2030-01-01' as IsoDate,
    nowMs: 1_700_000_000_000,
    genericTitle: 'Generic reminder',
  });
  it('skips done dates and honours the selection', () => {
    expect(selectExportEntries(base(), 'all', new Set()).map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(selectExportEntries(base(), 'selected', new Set(['e2', 'e3'])).map((e) => e.id)).toEqual(['e2']);
  });
  it('discreet output contains no member name or title', () => {
    const out = buildCalendar(input(base(), 'all'));
    expect(out.count).toBe(2);
    expect(out.text).toContain('Generic reminder');
    expect(out.text).not.toContain('Secret');
    expect(out.text.includes('\r\n')).toBe(true);
    expect(out.fileName).toBe('fixture-two-calendar.ics');
  });
  it('uses the stored lead time for the reminder', () => {
    const out = buildCalendar(input(withLeadDays(base(), 'expiry', 7), 'all'));
    expect(out.text).toContain('TRIGGER:-P7D');
  });
  it('shows titles only when discreet is off, and reports warnings', () => {
    const v = withDiscreet(base(), false);
    expect(buildCalendar(input(v, 'all')).text).toContain('Secret Title');
    const bad = { ...v, dates: [entry('r1', '2030-05-01', 'x', { recurrence: { every: 0, unit: 'month' } })] };
    expect(buildCalendar(input(bad, 'all')).warnings.map((w) => w.id)).toEqual(['r1']);
  });
});
