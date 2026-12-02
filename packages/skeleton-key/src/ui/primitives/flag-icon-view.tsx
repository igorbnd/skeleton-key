// Decorative flag: the visible country name stays the accessible name (Req 7.2, 7.11).
import { Flag as FallbackGlyph } from 'lucide-react';
import { createContext, useContext, useEffect, useState } from 'react';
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
}

/** Supplies the flag map for the codes an app configures. Without it every code shows the fallback. */
export function FlagProvider({ codes, children }: FlagProviderProps): ReactNode {
  const [flags, setFlags] = useState<Readonly<Record<string, FlagComponent>>>(EMPTY);
  const codesKey = codes.join(',');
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
        console.error('FLAG_LOAD_FAILED');
        if (live) setFlags(EMPTY);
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
