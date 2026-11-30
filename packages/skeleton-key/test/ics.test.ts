import { describe, expect, it } from 'vitest';
import { toIcs } from '../src/core/ics';
import type { IcsOptions } from '../src/core/ics';
import type { DateEntry, IsoDate } from '../src/core/schema';

const opts: IcsOptions = {
  now: '2026-11-30T10:00:00Z',
  today: '2026-11-30' as IsoDate,
  discreet: false,
  resolveLeadDays: (e) => e.leadDays ?? 14,
  uidDomain: 'example.invalid',
  productId: '-//Example//Kit//EN',
  genericTitle: 'Reminder',
};
const entry = (over: Partial<DateEntry> = {}): DateEntry => ({
  id: 'e1',
  kind: 'k',
  date: '2026-12-12' as IsoDate,
  title: 'Renewal, soon',
  memberIds: [],
  documentIds: [],
  recurrence: null,
  done: false,
  ...over,
});

describe('toIcs', () => {
  it('writes one all-day event with an alarm', () => {
    const { text, warnings } = toIcs([entry()], opts);
    expect(warnings).toEqual([]);
    expect(text).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Example//Kit//EN',
        'BEGIN:VEVENT',
        'UID:e1@example.invalid',
        'DTSTAMP:20261130T100000Z',
        'DTSTART;VALUE=DATE:20261212',
        'DTEND;VALUE=DATE:20261213',
        'SUMMARY:Renewal\\, soon',
        'DESCRIPTION:Renewal\\, soon',
        'BEGIN:VALARM',
        'TRIGGER:-P14D',
        'ACTION:DISPLAY',
        'DESCRIPTION:Renewal\\, soon',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    );
  });
  it('uses PT0S when the lead time is zero', () => {
    expect(toIcs([entry({ leadDays: 0 })], opts).text).toContain('TRIGGER:PT0S\r\n');
  });
  it('skips done entries', () => {
    expect(toIcs([entry({ done: true })], opts).text).not.toContain('BEGIN:VEVENT');
  });
  it('writes the next occurrence of a recurring entry and no RRULE', () => {
    const { text } = toIcs([entry({ date: '2025-01-31' as IsoDate, recurrence: { every: 1, unit: 'year' } })], opts);
    expect(text).toContain('DTSTART;VALUE=DATE:20270131');
    expect(text).not.toContain('RRULE');
  });
  it('warns and skips a recurring entry with an invalid rule', () => {
    const bad = entry({ recurrence: { every: 0, unit: 'month' } });
    const r = toIcs([bad, entry({ id: 'ok' })], opts);
    expect(r.warnings).toEqual([{ id: 'e1', code: 'INVALID_RECURRENCE' }]);
    expect(r.text).toContain('UID:ok@example.invalid');
    expect(r.text).not.toContain('UID:e1@');
  });
  it('uses the generic title only in discreet mode', () => {
    const { text } = toIcs([entry({ title: 'Secret Name' })], { ...opts, discreet: true });
    expect(text).not.toContain('Secret');
    expect(text).toContain('SUMMARY:Reminder');
  });
});
