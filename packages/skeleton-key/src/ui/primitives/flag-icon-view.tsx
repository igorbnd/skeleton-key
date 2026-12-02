// Decorative flag: the visible country name stays the accessible name (Req 7.2, 7.11).
import { Flag as FallbackGlyph } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { flagsForCountries } from './flag-icon';
import type { FlagComponent } from './flag-icon';
import './flag-icon.css';

const EMPTY: Readonly<Record<string, FlagComponent>> = Object.freeze({});
const FlagContext = createContext<Readonly<Record<string, FlagComponent>>>(EMPTY);

export interface FlagProviderProps {
  /** Country codes the app declares (its news sources). Only these flags are resolved. */
  codes: readonly string[];
  children: ReactNode;
  /** Receives a code only when the flag set fails to load. The kit itself never logs. */
  onError?: (code: 'FLAG_LOAD_FAILED') => void;
}

/** Supplies the flag map for the codes an app configures. Without it every code shows the fallback. */
export function FlagProvider({ codes, children, onError }: FlagProviderProps): ReactNode {
  const [flags, setFlags] = useState<Readonly<Record<string, FlagComponent>>>(EMPTY);
  const codesKey = codes.join(',');
  // Keep the latest callback without re-running the load when the parent passes a new function.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);
  useEffect(() => {
    if (codesKey === '') {
      setFlags(EMPTY);
      return;
    }
    let live = true;
    flagsForCountries(codesKey.split(',')).then(
      (loaded) => {
        if (live) setFlags(loaded);
      },
      () => {
        // Code only. The country name stays visible as text, so nothing else is needed.
        if (live) {
          setFlags(EMPTY);
          onErrorRef.current?.('FLAG_LOAD_FAILED');
        }
      },
    );
    return () => {
      live = false;
    };
  }, [codesKey]);
  return <FlagContext.Provider value={flags}>{children}</FlagContext.Provider>;
}

export interface FlagIconProps {
  /** ISO 3166-1 alpha-2 code, any case. Unknown, empty or malformed codes render the fallback. */
  code: string;
  size?: 16 | 20;
}

export function FlagIcon({ code, size = 16 }: FlagIconProps): ReactNode {
  const flags = useContext(FlagContext);
  const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const Flag = Object.hasOwn(flags, key) ? flags[key] : undefined;
  return (
    <span className="sk-flag" data-size={size} data-flag={Flag ? key : 'fallback'} aria-hidden="true">
      {Flag ? (
        <Flag aria-hidden="true" focusable="false" />
      ) : (
        <FallbackGlyph size={size === 20 ? 14 : 11} strokeWidth={1.75} aria-hidden="true" />
      )}
    </span>
  );
}
