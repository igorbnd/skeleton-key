// Live regions (Req 22.8): role="status" for successes, role="alert" for errors.
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type AnnounceKind = 'status' | 'alert';
export type Announce = (message: string, kind?: AnnounceKind) => void;

const Ctx = createContext<Announce | null>(null);

/** Returns `announce(message, kind)`. `message` is already translated text. */
export function useAnnounce(): Announce {
  const v = useContext(Ctx);
  if (v === null) throw new Error('LIVE_REGION_MISSING');
  return v;
}

export function LiveRegionProvider({ children }: { children: ReactNode }): ReactNode {
  const [status, setStatus] = useState('');
  const [alert, setAlert] = useState('');
  const announce = useCallback<Announce>((message, kind = 'status') => {
    // Clearing first makes a repeated identical message announce again.
    if (kind === 'alert') {
      setAlert('');
      queueMicrotask(() => setAlert(message));
    } else {
      setStatus('');
      queueMicrotask(() => setStatus(message));
    }
  }, []);
  const value = useMemo(() => announce, [announce]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="sk-visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {status}
      </div>
      <div className="sk-visually-hidden" role="alert" aria-atomic="true">
        {alert}
      </div>
    </Ctx.Provider>
  );
}
