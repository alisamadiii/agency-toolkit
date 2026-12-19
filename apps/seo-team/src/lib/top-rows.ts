/**
 * Search Console sends rows sorted by clicks, so keeping its first N loses searches with no clicks but many
 * views ("donut menu": 0 clicks, 1,012 seen). Keep the top N by clicks and the top N by times seen,
 * most clicks first, then most seen.
 */
export const TOP_ROWS = 1000;

export function keepTop<T extends { clicks: number; impressions: number }>(rows: T[], n = TOP_ROWS): T[] {
  const byClicks = [...rows].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  const bySeen = [...rows].sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
  const keep = new Set([...byClicks.slice(0, n), ...bySeen.slice(0, n)]);
  return byClicks.filter((r) => keep.has(r));
}
