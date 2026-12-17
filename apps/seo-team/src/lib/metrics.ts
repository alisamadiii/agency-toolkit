import { shiftDay, shortDay } from "./dates";
import { averagePosition, periods, RANGES, toPoints, type RangeId } from "./periods";

export type GscDay = { day: string; clicks: number; impressions: number; position: number };
export type GaDay = { day: string; visitors: number; leads: number | null };
export type Series = { now: number[]; before: number[] };
export type Totals = { clicks: number; impressions: number; ctr: number | null; position: number | null };

/** One label per chart point: "Dec 8", or "Week of Sep 15" for 3 months. */
export function pointLabels(range: RangeId, start: string): string[] {
  const { days, bucket } = RANGES[range];
  const out: string[] = [];
  for (let i = 0; i < days; i += bucket) out.push(bucket === 7 ? `Week of ${shortDay(shiftDay(start, i))}` : shortDay(shiftDay(start, i)));
  return out;
}

const inside = (day: string, p: { start: string; end: string }) => day >= p.start && day <= p.end;

/** A comparison needs data that reaches back to the start of the period before. */
export const canCompare = (firstDay: string | null, range: RangeId, lastDay: string) =>
  firstDay !== null && firstDay <= periods(range, lastDay).before.start;

function totals(rows: GscDay[]): Totals {
  const clicks = rows.reduce((t, r) => t + r.clicks, 0);
  const impressions = rows.reduce((t, r) => t + r.impressions, 0);
  return { clicks, impressions, ctr: impressions ? (clicks / impressions) * 100 : null, position: averagePosition(rows) };
}

/** Per point, weighted like the totals. A point with no impressions keeps the last known position so the line has no hole. */
function bucketed(rows: GscDay[], start: string, range: RangeId) {
  const { days, bucket } = RANGES[range];
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const ctr: number[] = [], position: (number | null)[] = [];
  for (let i = 0; i < days; i += bucket) {
    const inBucket: GscDay[] = [];
    for (let j = 0; j < bucket; j++) { const r = byDay.get(shiftDay(start, i + j)); if (r) inBucket.push(r); }
    const t = totals(inBucket);
    ctr.push(t.ctr ?? 0);
    position.push(t.position);
  }
  const firstKnown = position.find((p) => p !== null) ?? null;
  let last = firstKnown;
  const filled = position.map((p) => (p === null ? last : (last = p)));
  return { ctr, position: filled as (number | null)[] };
}

/** Everything Scout and Sunny need from the daily Search Console rows for one range. */
export function gscView(rows: GscDay[], range: RangeId, lastDay: string) {
  const p = periods(range, lastDay);
  const nowRows = rows.filter((r) => inside(r.day, p.now));
  const beforeRows = rows.filter((r) => inside(r.day, p.before));
  const firstDay = rows.length ? rows.reduce((m, r) => (r.day < m ? r.day : m), rows[0].day) : null;
  const compare = canCompare(firstDay, range, lastDay);
  const series = (pick: (r: GscDay) => number, start: string) => toPoints(new Map(rows.map((r) => [r.day, pick(r)])), start, range);
  const bNow = bucketed(rows, p.now.start, range), bBefore = bucketed(rows, p.before.start, range);
  return {
    periods: p,
    compare,
    now: totals(nowRows),
    before: compare ? totals(beforeRows) : null,
    labels: pointLabels(range, p.now.start),
    points: {
      clicks: { now: series((r) => r.clicks, p.now.start), before: series((r) => r.clicks, p.before.start) },
      impressions: { now: series((r) => r.impressions, p.now.start), before: series((r) => r.impressions, p.before.start) },
      ctr: { now: bNow.ctr, before: bBefore.ctr },
      position: { now: bNow.position, before: bBefore.position },
    },
  };
}

/** Daily visitors and calls and forms as chart points. Totals come from Google, never from these. */
export function gaPoints(rows: GaDay[], range: RangeId, lastDay: string) {
  const p = periods(range, lastDay);
  const series = (pick: (r: GaDay) => number, start: string) => toPoints(new Map(rows.map((r) => [r.day, pick(r)])), start, range);
  return {
    labels: pointLabels(range, p.now.start),
    visitors: { now: series((r) => r.visitors, p.now.start), before: series((r) => r.visitors, p.before.start) },
    leads: { now: series((r) => r.leads ?? 0, p.now.start), before: series((r) => r.leads ?? 0, p.before.start) },
  };
}

const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
/** The top of the chart: the next round number at or above the highest point. */
export function niceMax(values: number[], floor = 1) {
  const top = Math.max(floor, ...values.filter(Number.isFinite));
  const mag = 10 ** Math.floor(Math.log10(top));
  return STEPS.map((s) => s * mag).find((s) => s >= top - 1e-9)!;
}
