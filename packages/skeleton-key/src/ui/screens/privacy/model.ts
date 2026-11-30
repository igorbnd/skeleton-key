// Privacy panel model: pure summary of origin groups. Claims about other sites come only from this result.
import type { OriginGroup } from '../../../platform/network-monitor';
export interface PrivacySummary {
  /** Requests whose origin differs from the page origin. */
  otherCount: number;
  same: OriginGroup | null;
  others: OriginGroup[];
}
export function summarizeGroups(groups: readonly OriginGroup[]): PrivacySummary {
  const others = groups.filter((g) => !g.sameOrigin).sort((a, b) => a.origin.localeCompare(b.origin));
  const same = groups.find((g) => g.sameOrigin) ?? null;
  return { otherCount: others.reduce((n, g) => n + g.count, 0), same, others };
}
/** Initiator types sorted by name, with an empty type kept as ''. */
export function initiatorList(group: OriginGroup): { type: string; count: number }[] {
  return Object.entries(group.initiatorTypes)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => a.type.localeCompare(b.type));
}
