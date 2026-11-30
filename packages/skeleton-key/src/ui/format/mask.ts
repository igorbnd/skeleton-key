const BULLET = '•';
const KEEP = 2;

/** Masks a document number: keeps the last two code points, replaces the rest with `•`. */
export function maskNumber(value: string): string {
  const points = Array.from(value);
  const keepFrom = Math.max(0, points.length - KEEP);
  return points.map((p, i) => (points.length > KEEP && i >= keepFrom ? p : BULLET)).join('');
}
