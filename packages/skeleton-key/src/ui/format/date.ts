import type { IsoDate } from '../../core';
import type { Catalogue, LocaleCode } from '../../i18n/types';

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Formats a calendar date from its numeric parts in UTC, so the host offset never shifts the day (Req 3.1, 3.3). */
export function formatIsoDate(date: IsoDate, locale: LocaleCode): string {
  const m = ISO.exec(date);
  if (!m) return date;
  const y = Number(m[1]);
  const d = new Date(0);
  d.setUTCFullYear(y, Number(m[2]) - 1, Number(m[3]));
  d.setUTCHours(0, 0, 0, 0);
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  } catch {
    fmt = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  }
  return fmt.format(d);
}

/** Relative day count: negative is past, positive or zero is "in n days" (Req 3.3). */
export function formatRelativeDays(n: number, _locale: LocaleCode, tPlural: Catalogue['tPlural']): string {
  const days = Number.isFinite(n) ? Math.trunc(n) : 0;
  const key = days >= 0 ? 'ui.relative.days.in' : 'ui.relative.days.ago';
  return tPlural(key, days, { n: Math.abs(days) });
}
