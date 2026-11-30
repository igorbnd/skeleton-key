// Pure logic of the Settings screen (Req 19.1 to 19.7): colour scheme, lead times, discreet titles and
// the calendar export. React-free. Codes only: no value is ever put into an error.
import { deriveDates, resolveLeadDays, toIcs } from '../../core';
import type { AppConfig, DateEntry, IcsWarning, IsoDate, Vault } from '../../core';
import type { UiErrorCode } from '../errors';

export const COLOR_SCHEMES = ['system', 'light', 'dark'] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** Key of the colour-scheme preference in the Handle_Store. */
export const COLOR_SCHEME_PREF = 'colorScheme';
/** Key of the locale preference in the Handle_Store, used while no vault is open. */
export const LOCALE_PREF = 'locale';

export const MAX_LEAD_DAYS = 3650;

export function parseColorScheme(v: unknown): ColorScheme {
  return COLOR_SCHEMES.includes(v as ColorScheme) ? (v as ColorScheme) : 'system';
}

/** The slice of an element that `applyColorScheme` needs. */
export interface SchemeTarget {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/** `system` removes the attribute, so the `prefers-color-scheme` media query decides. */
export function applyColorScheme(target: SchemeTarget, scheme: ColorScheme): void {
  if (scheme === 'system') target.removeAttribute('data-theme');
  else target.setAttribute('data-theme', scheme);
}

export type LeadDaysResult = { ok: true; value: number } | { ok: false; code: Extract<UiErrorCode, 'INVALID_LEAD_DAYS'> };

/** Accepts only a whole number from 0 to 3650 written with digits. */
export function parseLeadDays(text: string): LeadDaysResult {
  const s = text.trim();
  if (!/^\d{1,5}$/.test(s)) return { ok: false, code: 'INVALID_LEAD_DAYS' };
  const n = Number(s);
  return n >= 0 && n <= MAX_LEAD_DAYS ? { ok: true, value: n } : { ok: false, code: 'INVALID_LEAD_DAYS' };
}

/** Lead time shown for a kind: the stored value, else the kind's default. */
export function leadDaysFor(vault: Vault, config: AppConfig, kindId: string): number {
  return (
    vault.settings.leadDaysByKind?.[kindId] ??
    config.dateKinds.find((k) => k.id === kindId)?.defaultLeadDays ??
    0
  );
}

export function withLeadDays(vault: Vault, kindId: string, days: number): Vault {
  return {
    ...vault,
    settings: { ...vault.settings, leadDaysByKind: { ...vault.settings.leadDaysByKind, [kindId]: days } },
  };
}

/** Discreet titles are on unless the vault says otherwise (Req 19.4). */
export function isDiscreet(vault: Vault): boolean {
  return vault.settings.discreetCalendarTitles !== false;
}

export function withDiscreet(vault: Vault, on: boolean): Vault {
  return { ...vault, settings: { ...vault.settings, discreetCalendarTitles: on } };
}

export function withLocale(vault: Vault, locale: string): Vault {
  return { ...vault, settings: { ...vault.settings, locale } };
}

export type ExportScope = 'all' | 'selected';

/** Not-done dates are the exportable ones: `toIcs` skips done entries too, so they are not offered. */
export function exportableDates(vault: Vault): DateEntry[] {
  return deriveDates(vault).filter((e) => !e.done);
}

export function selectExportEntries(
  vault: Vault,
  scope: ExportScope,
  selectedIds: ReadonlySet<string>,
): DateEntry[] {
  const all = exportableDates(vault);
  return scope === 'all' ? all : all.filter((e) => selectedIds.has(e.id));
}

export interface CalendarInput {
  vault: Vault;
  config: AppConfig;
  scope: ExportScope;
  selectedIds: ReadonlySet<string>;
  today: IsoDate;
  /** Epoch milliseconds from the clock. */
  nowMs: number;
  /** Translated `ui.ics.genericTitle`. */
  genericTitle: string;
}

export interface CalendarOutput {
  text: string;
  warnings: IcsWarning[];
  count: number;
  fileName: string;
}

/** Req 19.5: options come from the vault settings, the config and the clock. */
export function buildCalendar(input: CalendarInput): CalendarOutput {
  const { vault, config } = input;
  const entries = selectExportEntries(vault, input.scope, input.selectedIds);
  const { text, warnings } = toIcs(entries, {
    now: new Date(input.nowMs).toISOString(),
    today: input.today,
    discreet: isDiscreet(vault),
    resolveLeadDays: (e) => resolveLeadDays(e, vault.settings, config.dateKinds),
    uidDomain: `${config.id}.invalid`,
    productId: `-//${config.id}//Skeleton Key//EN`,
    genericTitle: input.genericTitle,
  });
  return { text, warnings, count: entries.length, fileName: `${config.id}-calendar.ics` };
}

/** Req 19.1: where a language choice is kept. */
export type LocaleTarget = 'vault' | 'preferences';

export function localeTarget(hasSession: boolean): LocaleTarget {
  return hasSession ? 'vault' : 'preferences';
}
