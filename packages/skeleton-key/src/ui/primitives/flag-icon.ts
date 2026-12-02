import type { ComponentType, SVGAttributes } from 'react';
import * as flagModule from 'country-flag-icons/react/3x2';

export type FlagComponent = ComponentType<SVGAttributes<SVGElement>>;

// One narrow cast: the namespace is a plain object of named flag components.
const ALL_FLAGS = flagModule as unknown as Readonly<Record<string, FlagComponent | undefined>>;

const CODE_PATTERN = /^[A-Z]{2}$/;

/**
 * Resolves the flag components for the given country codes. Codes are trimmed and
 * upper-cased; anything that is not two letters A-Z or is not in the flag package is
 * left out. The result holds each recognised code once. The kit holds no country list.
 */
export function flagsForCountries(
  codes: readonly string[],
): Readonly<Record<string, FlagComponent>> {
  const out: Record<string, FlagComponent> = {};
  for (const raw of codes) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().toUpperCase();
    if (!CODE_PATTERN.test(key) || Object.hasOwn(out, key)) continue;
    if (!Object.hasOwn(ALL_FLAGS, key)) continue;
    const flag = ALL_FLAGS[key];
    if (flag !== undefined) out[key] = flag;
  }
  return out;
}
