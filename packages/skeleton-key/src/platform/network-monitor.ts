// Network monitor: observes resource timing entries and groups them by origin.
// Reads only the URL origin and `initiatorType`. Never logs, never stores.

/** The only two fields of PerformanceResourceTiming that are read. */
export interface ResourceEntryLike {
  name: string;
  initiatorType: string;
}

export interface OriginGroup {
  origin: string;
  count: number;
  sameOrigin: boolean;
  initiatorTypes: Record<string, number>;
}

interface ObserverLike {
  observe(options: { type: string; buffered: boolean }): void;
  disconnect(): void;
}
type ObserverCtor = new (
  cb: (list: { getEntries(): PerformanceEntry[] }) => void,
) => ObserverLike;

function project(entries: readonly PerformanceEntry[]): ResourceEntryLike[] {
  return entries.map((e) => ({
    name: e.name,
    initiatorType: (e as PerformanceResourceTiming).initiatorType ?? '',
  }));
}

/**
 * Observes resource entries (including those already buffered).
 * Returns null when PerformanceObserver or the 'resource' entry type is unsupported.
 */
export function observeNetwork(
  onEntries: (entries: ResourceEntryLike[]) => void,
): { stop(): void } | null {
  const Ctor = (globalThis as { PerformanceObserver?: ObserverCtor & { supportedEntryTypes?: readonly string[] } })
    .PerformanceObserver;
  if (typeof Ctor !== 'function') return null;
  const supported = (Ctor as { supportedEntryTypes?: readonly string[] }).supportedEntryTypes;
  if (supported !== undefined && !supported.includes('resource')) return null;
  try {
    const observer = new Ctor((list) => onEntries(project(list.getEntries())));
    observer.observe({ type: 'resource', buffered: true });
    return { stop: () => observer.disconnect() };
  } catch {
    return null;
  }
}

/** Groups entries by URL origin. Entries with an unparsable name are skipped. */
export function groupByOrigin(
  entries: readonly ResourceEntryLike[],
  pageOrigin: string,
): OriginGroup[] {
  const groups = new Map<string, OriginGroup>();
  for (const entry of entries) {
    let origin: string;
    try {
      origin = new URL(entry.name).origin;
    } catch {
      continue;
    }
    let group = groups.get(origin);
    if (!group) {
      group = { origin, count: 0, sameOrigin: origin === pageOrigin, initiatorTypes: {} };
      groups.set(origin, group);
    }
    group.count += 1;
    group.initiatorTypes[entry.initiatorType] = (group.initiatorTypes[entry.initiatorType] ?? 0) + 1;
  }
  return [...groups.values()];
}
