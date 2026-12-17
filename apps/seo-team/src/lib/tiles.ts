import type { Tile } from "@/components/page/MetricPanel";
import type { gaFor, gscFor } from "./data";
import { niceMax } from "./metrics";
import { move, NOT_ENOUGH, num, pct, pos, positionMove } from "./words";

type Gsc = NonNullable<ReturnType<typeof gscFor>>;
type Ga = NonNullable<Awaited<ReturnType<typeof gaFor>>>;

const chart = (s: { now: number[]; before: number[] }, kind: "num" | "pct") => ({ ...s, max: niceMax([...s.now, ...s.before]), kind });

export const clicksTile = (g: Gsc, label = "Google clicks"): Tile => ({
  id: "clicks", label, value: num(g.now.clicks), move: move(g.now.clicks, g.before?.clicks), chart: chart(g.points.clicks, "num"),
});

export const seenTile = (g: Gsc): Tile => ({
  id: "seen", label: "Times seen", value: num(g.now.impressions), move: move(g.now.impressions, g.before?.impressions), chart: chart(g.points.impressions, "num"),
});

export const ctrTile = (g: Gsc): Tile => ({
  id: "ctr", label: "Click rate (CTR)",
  value: g.now.ctr === null ? "Not seen yet" : pct(g.now.ctr),
  move: g.now.ctr === null ? { text: "Nobody saw it in Google", tone: "none" } : g.before ? move(g.now.ctr, g.before.ctr ?? 0, pct) : { text: NOT_ENOUGH, tone: "none" },
  chart: { ...chart(g.points.ctr, "pct"), kind: "pct" },
});

/** Average position is upside down: 1 at the top, and a lower number is better. */
export function positionTile(g: Gsc): Tile {
  const all = [...g.points.position.now, ...g.points.position.before].filter((v): v is number => v !== null);
  const max = Math.max(10, niceMax(all, 2));
  const fill = (a: (number | null)[]) => a.map((v) => v ?? max);
  return {
    id: "position", label: "Average position",
    value: g.now.position === null ? "Not seen yet" : pos(g.now.position),
    move: positionMove(g.now.position, g.before ? g.before.position : undefined),
    chart: all.length ? { now: fill(g.points.position.now), before: fill(g.points.position.before), max, lowerIsBetter: true, kind: "pos" } : null,
  };
}

export const visitorsTile = (a: Ga): Tile => ({
  id: "visitors", label: "Visitors", value: num(a.now.visitors), move: move(a.now.visitors, a.before?.visitors), chart: chart(a.points.visitors, "num"),
});

/** "Not tracked" is not 0: a property with no key events shows the words, and no chart. */
export function leadsTile(a: Ga): Tile {
  if (!a.tracked || a.now.leads === null) return { id: "leads", label: "Calls and forms", value: "Not tracked", move: { text: "Set up calls and forms in Analytics", tone: "none" }, chart: null };
  return { id: "leads", label: "Calls and forms", value: num(a.now.leads), move: move(a.now.leads, a.before?.leads), chart: chart(a.points.leads, "num") };
}
