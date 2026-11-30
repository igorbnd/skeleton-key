import {
  compareIso,
  deriveDates,
  resolveLeadDays,
  sortDates,
  statusOf,
  type AppConfig,
  type DateEntry,
  type IsoDate,
  type Status,
  type Vault,
} from '../../../core';

/** Exactly two periods, in this fixed order. A date equal to today belongs to the later one. */
export type TimelinePeriod = 'past' | 'today-and-later';

export interface TimelineDateItem {
  entry: DateEntry;
  status: Status;
}

export interface TimelineGroup {
  period: TimelinePeriod;
  items: TimelineDateItem[];
}

export interface TimelineOptions {
  memberId?: string;
  showDone: boolean;
}

/**
 * Derived dates, optionally filtered by member and done state, sorted by (date, id),
 * split into a `past` group and a `today-and-later` group (always both, past first).
 */
export function buildTimelineModel(
  vault: Vault,
  config: AppConfig,
  today: IsoDate,
  opts: TimelineOptions,
): TimelineGroup[] {
  const { memberId, showDone } = opts;
  let entries = deriveDates(vault);
  if (memberId !== undefined) {
    entries = entries.filter((e) => e.memberIds.includes(memberId));
  }
  if (!showDone) {
    entries = entries.filter((e) => !e.done);
  }
  const past: TimelineDateItem[] = [];
  const later: TimelineDateItem[] = [];
  for (const entry of sortDates(entries)) {
    const status = statusOf(entry, today, resolveLeadDays(entry, vault.settings, config.dateKinds));
    (compareIso(entry.date, today) < 0 ? past : later).push({ entry, status });
  }
  return [
    { period: 'past', items: past },
    { period: 'today-and-later', items: later },
  ];
}
