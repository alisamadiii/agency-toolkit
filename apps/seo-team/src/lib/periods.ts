export type RangeId = "7d" | "28d" | "3m";
export const RANGES: Record<RangeId, { days: number; bucket: 1 | 7; label: string }> = {
  "7d": { days: 7, bucket: 1, label: "7 days" },
  "28d": { days: 28, bucket: 1, label: "28 days" },
  "3m": { days: 91, bucket: 7, label: "3 months" }, // 13 whole weeks, drawn as 13 points
};

const shift = (day: string, by: number) => {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};

/** lastDay is the newest day Google has finished counting, never today. Both ends are included. */
export function periods(range: RangeId, lastDay: string) {
  const { days } = RANGES[range];
  return {
    now: { start: shift(lastDay, 1 - days), end: lastDay },
    before: { start: shift(lastDay, 1 - 2 * days), end: shift(lastDay, -days) },
  };
}

/** Adds days into chart points. Missing days count as 0, so the line has no gaps. */
export function toPoints(byDay: Map<string, number>, start: string, range: RangeId): number[] {
  const { days, bucket } = RANGES[range];
  const out: number[] = [];
  for (let i = 0; i < days; i += bucket) {
    let sum = 0;
    for (let j = 0; j < bucket; j++) sum += byDay.get(shift(start, i + j)) ?? 0;
    out.push(sum);
  }
  return out;
}

/** Position must be weighted by impressions. Averaging daily averages gives a wrong number. */
export function averagePosition(rows: { impressions: number; position: number }[]): number | null {
  const seen = rows.reduce((t, r) => t + r.impressions, 0);
  if (!seen) return null;
  return +(rows.reduce((t, r) => t + r.position * r.impressions, 0) / seen).toFixed(1);
}
