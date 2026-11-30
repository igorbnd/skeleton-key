import {
  deriveDates,
  documentStatus,
  resolveLeadDays,
  statusOf,
  upcoming,
  type AppConfig,
  type DateEntry,
  type IsoDate,
  type Status,
  type Vault,
} from '../../../core';

export type StatusCounts = Record<Status, number>;

export interface DashboardModel {
  counts: StatusCounts;
  /** At most 5 not-done dates, ascending by (date, id). */
  next: DateEntry[];
  missingExpiryCount: number;
  missingFilesCount: number;
  perMember: { memberId: string; counts: StatusCounts }[];
}

const NEXT_LIMIT = 5;

const emptyCounts = (): StatusCounts => ({ overdue: 0, 'due-soon': 0, upcoming: 0, done: 0 });

/** Pure: everything derives from the vault, the config and the `today` parameter. */
export function buildDashboardModel(vault: Vault, config: AppConfig, today: IsoDate): DashboardModel {
  const derived = deriveDates(vault);
  const counts = emptyCounts();
  const byMember = new Map<string, StatusCounts>();
  for (const m of vault.members) byMember.set(m.id, emptyCounts());

  const open: DateEntry[] = [];
  for (const entry of derived) {
    const status = statusOf(entry, today, resolveLeadDays(entry, vault.settings, config.dateKinds));
    counts[status] += 1;
    if (status !== 'done') open.push(entry);
    // A date naming a member twice still counts once for that member.
    for (const id of new Set(entry.memberIds)) {
      const bucket = byMember.get(id);
      if (bucket) bucket[status] += 1;
    }
  }

  return {
    counts,
    next: upcoming(open, today, NEXT_LIMIT),
    missingExpiryCount: vault.documents.filter((d) => !d.expiresOn).length,
    missingFilesCount: vault.documents.filter((d) => {
      const s = documentStatus(d);
      return s === 'missing' || s === 'partly-missing';
    }).length,
    perMember: vault.members.map((m) => ({ memberId: m.id, counts: byMember.get(m.id) ?? emptyCounts() })),
  };
}
