const NAME_RE = /^vault-(\d{8}T\d{6}Z)(?:-(\d{3}))?\.json$/;
const MAX_SUFFIX = 999;

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

/** `YYYYMMDDTHHMMSSZ` in UTC. The time is an argument, so no clock is read. */
export function formatStamp(ms: number): string {
  const d = new Date(ms);
  return (
    pad(d.getUTCFullYear(), 4) +
    pad(d.getUTCMonth() + 1, 2) +
    pad(d.getUTCDate(), 2) +
    'T' +
    pad(d.getUTCHours(), 2) +
    pad(d.getUTCMinutes(), 2) +
    pad(d.getUTCSeconds(), 2) +
    'Z'
  );
}

/** n = 1 gives `vault-<stamp>.json`; n >= 2 gives `vault-<stamp>-<nnn>.json`. */
export function backupName(stamp: string, n: number): string {
  return n <= 1 ? `vault-${stamp}.json` : `vault-${stamp}-${pad(n, 3)}.json`;
}

export function parseBackupName(name: string): { stamp: string; n: number } | null {
  const m = NAME_RE.exec(name);
  if (!m) return null;
  const stamp = m[1] as string;
  const suffix = m[2];
  if (suffix === undefined) return { stamp, n: 1 };
  const n = Number(suffix);
  // `-000` and `-001` are not names this module produces.
  if (n < 2) return null;
  return { stamp, n };
}

const key = (name: string): string => (name.endsWith('.json') ? name.slice(0, -5) : name);

/** Orders by the name without `.json`, which equals chronological order for valid names. */
export function compareBackupNames(a: string, b: string): number {
  const ka = key(a);
  const kb = key(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/**
 * Next free name. The stamp is max(now, newest existing stamp), so a clock that moves
 * backwards never yields a name that sorts before an older one. Within the newest stamp the
 * counter continues after the highest one in use. Returns null when 999 is already taken.
 */
export function nextBackupName(nowMs: number, existing: readonly string[]): string | null {
  let stamp = formatStamp(nowMs);
  const parsed = existing.map(parseBackupName).filter((p): p is { stamp: string; n: number } => p !== null);
  for (const p of parsed) if (p.stamp > stamp) stamp = p.stamp;
  let highest = 0;
  for (const p of parsed) if (p.stamp === stamp && p.n > highest) highest = p.n;
  const n = highest + 1;
  return n > MAX_SUFFIX ? null : backupName(stamp, n);
}
