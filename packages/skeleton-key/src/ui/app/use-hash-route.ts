import { useCallback, useSyncExternalStore } from 'react';
import { parseHash, serializeHash } from './route';
import type { Route } from './route';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
const snapshot = (): string => window.location.hash;
const serverSnapshot = (): string => '';

/** Current route from `location.hash`, plus a `navigate` that writes the serialised hash. */
export function useHashRoute(): { hash: string; route: Route; navigate: (r: Route) => void } {
  const hash = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const navigate = useCallback((r: Route) => {
    window.location.hash = serializeHash(r);
  }, []);
  return { hash, route: parseHash(hash), navigate };
}
