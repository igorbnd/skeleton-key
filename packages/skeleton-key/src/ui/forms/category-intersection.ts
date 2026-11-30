import { categoriesFor, type AppConfig, type CategoryDef } from '../../core';

/** Categories offered for every one of the given member types, in config order (Req 11.2, 15.6). Empty selection offers all. */
export function categoriesForSelection(config: AppConfig, memberTypes: readonly string[]): CategoryDef[] {
  if (memberTypes.length === 0) return [...config.categories];
  const sets = memberTypes.map((t) => new Set(categoriesFor(config, t).map((c) => c.id)));
  return config.categories.filter((c) => sets.every((s) => s.has(c.id)));
}
