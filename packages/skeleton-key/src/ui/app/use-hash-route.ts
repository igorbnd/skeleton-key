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
export function useHashRoute(): {
  hash: string;
  route: Route;
  navigate: (r: Route) => void;
  /** Same as `navigate` but replaces the history entry, for per-keystroke updates. */
  replace: (r: Route) => void;
} {
  const hash = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const navigate = useCallback((r: Route) => {
    window.location.hash = serializeHash(r);
  }, []);
  const replace = useCallback((r: Route) => {
    window.history.replaceState(null, '', serializeHash(r));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, []);
  return { hash, route: parseHash(hash), navigate, replace };
}
