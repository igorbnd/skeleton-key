import { addDays } from '../dates';
import type { IsoDate } from '../dates';
import { nextOccurrence } from '../recurrence';
import type { DateEntry } from '../schema';

export interface IcsOptions {
  /** UTC timestamp with time, supplied by the caller, used for DTSTAMP. */
  now: string;
  today: IsoDate;
  discreet: boolean;
  resolveLeadDays: (entry: DateEntry) => number;
  uidDomain: string;
  productId: string;
  /** The only text written for SUMMARY and DESCRIPTION in discreet mode. */
  genericTitle: string;
}

export interface IcsWarning {
  id: string;
  code: 'INVALID_RECURRENCE' | 'INVALID_DATE';
}

const encoder = new TextEncoder();

/** Escape backslash first so later escapes are not doubled. */
export function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Fold a logical line to physical lines of at most 75 octets, on code point boundaries. */
export function foldLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let used = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (used + n > 75) {
      out.push(current);
      current = ' ';
      used = 1;
    }
    current += ch;
    used += n;
  }
  out.push(current);
  return out;
}

const compactDate = (d: string): string => d.replace(/-/g, '');

function stamp(now: string): string {
  const compact = now.replace(/[-:]/g, '').replace(/\.\d+/, '');
  return compact.endsWith('Z') ? compact : `${compact}Z`;
}

// eslint-disable-next-line no-control-regex
const safeUid = (s: string): string => s.replace(/[\u0000-\u001f\u007f]/g, '_');

/** Build an RFC 5545 calendar of all-day events with a reminder each. Recurring entries export one occurrence. */
export function toIcs(
  entries: readonly DateEntry[],
  options: IcsOptions,
): { text: string; warnings: IcsWarning[] } {
  const warnings: IcsWarning[] = [];
  const lines: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${options.productId}`];
  const dtstamp = stamp(options.now);

  for (const entry of entries) {
    if (entry.done) continue;
    let eventDate: IsoDate = entry.date;
    if (entry.recurrence) {
      const next = nextOccurrence(entry.date, entry.recurrence, options.today);
      if (!next.ok) {
        warnings.push({ id: entry.id, code: next.error.code });
        continue;
      }
      eventDate = next.value;
    }
    const end = addDays(eventDate, 1);
    if (!end.ok) {
      warnings.push({ id: entry.id, code: 'INVALID_DATE' });
      continue;
    }
    const lead = options.resolveLeadDays(entry);
    const days = Number.isSafeInteger(lead) && lead > 0 ? lead : 0;
    const text = escapeText(options.discreet ? options.genericTitle : entry.title);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${safeUid(entry.id)}@${safeUid(options.uidDomain)}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${compactDate(eventDate)}`,
      `DTEND;VALUE=DATE:${compactDate(end.value)}`,
      `SUMMARY:${text}`,
      `DESCRIPTION:${text}`,
      'BEGIN:VALARM',
      days === 0 ? 'TRIGGER:PT0S' : `TRIGGER:-P${days}D`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${text}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return { text: lines.flatMap(foldLine).map((l) => `${l}\r\n`).join(''), warnings };
}
