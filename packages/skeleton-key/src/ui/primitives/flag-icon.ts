import type { ComponentType, SVGAttributes } from 'react';

export type FlagComponent = ComponentType<SVGAttributes<SVGElement>>;

export type FlagNamespace = Readonly<Record<string, FlagComponent | undefined>>;
const CODE_PATTERN = /^[A-Z]{2}$/;

let namespacePromise: Promise<FlagNamespace> | null = null;
function loadNamespace(): Promise<FlagNamespace> {
  // One narrow cast: the namespace is a plain object of named flag components.
  namespacePromise ??= import('country-flag-icons/react/3x2').then((m) => m as unknown as FlagNamespace);
  // A failed load must not be cached, so a later call can retry.
  namespacePromise.catch(() => {
    namespacePromise = null;
  });
  return namespacePromise;
}

/**
 * Pure projection: picks the flag components for the given country codes out of an
 * already-loaded namespace. Codes are trimmed and upper-cased; anything that is not two
 * letters A-Z or is not in the namespace is left out. Each recognised code appears once.
 * The kit holds no country list.
 */
export function projectFlags(
  namespace: FlagNamespace,
  codes: readonly string[],
): Readonly<Record<string, FlagComponent>> {
  const out: Record<string, FlagComponent> = {};
  for (const raw of codes) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().toUpperCase();
    if (!CODE_PATTERN.test(key) || Object.hasOwn(out, key)) continue;
    if (!Object.hasOwn(namespace, key)) continue;
    const flag = namespace[key];
    if (flag !== undefined) out[key] = flag;
  }
  return out;
}

/**
 * Loads the flag package on demand through one dynamic import and projects the codes.
 * Resolves to `{}` without any import when `codes` is empty. Rejects if the import fails.
 */
export async function flagsForCountries(
  codes: readonly string[],
): Promise<Readonly<Record<string, FlagComponent>>> {
  if (codes.length === 0) return {};
  return projectFlags(await loadNamespace(), codes);
}
