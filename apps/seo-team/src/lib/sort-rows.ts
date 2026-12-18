/** Sorting for Scout's tables. Rows Google never showed have no CTR or spot, so they go last either way. */
export type SortKey = "name" | "clicks" | "seen" | "ctr" | "spot";
export type Sort = { key: SortKey; dir: "asc" | "desc" };
type Row = { name: string; clicks: number; seen: number; position: number };

/** The first click: biggest first for counts, best (lowest) first for the spot, A to Z for names. */
export const firstDir = (key: SortKey): Sort["dir"] => (key === "name" || key === "spot" ? "asc" : "desc");

export function sortRows<T extends Row>(rows: T[], { key, dir }: Sort): T[] {
  const value = (r: T): number | string | null =>
    key === "name" ? r.name.toLowerCase() : key === "clicks" ? r.clicks : key === "seen" ? r.seen
      : !r.seen ? null : key === "ctr" ? r.clicks / r.seen : r.position;
  const sign = dir === "asc" ? 1 : -1;
  return rows.map((r, i) => ({ r, i, v: value(r) })).sort((a, b) => {
    if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
    const c = typeof a.v === "string" ? a.v.localeCompare(b.v as string, undefined, { numeric: true }) : a.v - (b.v as number);
    return c * sign || a.i - b.i; // ties keep Google's order
  }).map((x) => x.r);
}
