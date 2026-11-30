// Pure sizing maths for HEIC previews (Req 14.5, ui-P58). No worker or decoder here.

export const HEIC_MAX_SIDE = 2560;

/**
 * Scales (width, height) so the longer side is at most `maxSide`.
 * Never enlarges. Each dimension is at least 1.
 */
export function downscale(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
