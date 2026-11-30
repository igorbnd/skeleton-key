/** Clamp a pager index into [0, fileCount - 1]; 0 when there are no files. */
export function clampPagerIndex(index: number, fileCount: number): number {
  const i = Number.isFinite(index) ? Math.trunc(index) : 0;
  return Math.min(Math.max(0, i), Math.max(0, fileCount - 1));
}
