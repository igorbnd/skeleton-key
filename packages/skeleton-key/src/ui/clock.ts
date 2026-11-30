import type { IsoDate } from '../core';

export interface Clock {
  today(): IsoDate;
  now(): number;
}

interface ClockEnv {
  Date: typeof Date;
}

const pad = (n: number, w: number): string => String(n).padStart(w, '0');

/** The only place in `src/ui` that reads the system clock (Req 3.4, 3.6). */
export function createClock(env: ClockEnv = { Date }): Clock {
  const now = (): number => env.Date.now();
  const today = (): IsoDate => {
    const d = new env.Date(now());
    return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}` as IsoDate;
  };
  return { today, now };
}
