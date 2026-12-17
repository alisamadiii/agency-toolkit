import { daysBetween, shiftDay, shortDay } from "./dates";
import { RANGES, type RangeId } from "./periods";
import { num } from "./words";

/** Ported from the Portfolio hub's markerImpact: compare whole days on each side of a change, never the change day itself. */
export const MIN_IMPACT_DAYS = 3;

export type Commit = { sha: string; day: string; title: string; url: string };
export type ChangeDay = { day: string; n: number; commits: Commit[] };

/** One entry per day with commits, numbered oldest first. */
export function changeDays(commits: Commit[]): ChangeDay[] {
  const byDay = new Map<string, Commit[]>();
  for (const c of commits) byDay.set(c.day, [...(byDay.get(c.day) ?? []), c]);
  return [...byDay.keys()].sort().map((day, i) => ({ day, n: i + 1, commits: byDay.get(day)! }));
}

export type Impact =
  | { status: "pending"; readyOn: string | null }
  | { status: "ready"; before: number; after: number; days: number; pct: number | null; partialWeek: boolean; overlaps: boolean };

/**
 * The same number of days on each side: 14 if both sides have them, else 7, else what both have.
 * Fewer than 3 days on either side is "pending". `firstDay` and `lastDay` bound the data we hold.
 */
export function changeImpact(values: Map<string, number>, day: string, firstDay: string, lastDay: string, otherDays: string[]): Impact {
  const before = daysBetween(firstDay, day);
  const after = daysBetween(day, lastDay);
  const available = Math.min(before, after);
  const n = available >= 14 ? 14 : available >= 7 ? 7 : available;
  if (n < MIN_IMPACT_DAYS) return { status: "pending", readyOn: before >= MIN_IMPACT_DAYS ? shiftDay(day, MIN_IMPACT_DAYS + 1) : null };
  let sumBefore = 0, sumAfter = 0;
  for (let i = 1; i <= n; i++) {
    sumBefore += values.get(shiftDay(day, -i)) ?? 0;
    sumAfter += values.get(shiftDay(day, i)) ?? 0;
  }
  return {
    status: "ready", before: sumBefore, after: sumAfter, days: n,
    pct: sumBefore ? Math.round(((sumAfter - sumBefore) / sumBefore) * 100) : null,
    partialWeek: n < 7,
    overlaps: otherDays.some((o) => o !== day && Math.abs(daysBetween(day, o)) <= n),
  };
}

export type Verdict = { text: string; className: string };

/**
 * Plain rules, never Claude: "Better" needs at least 5 more and at least 10% more, so tiny sites do not
 * swing on one click. "Worse" the same way down. Anything else is "About the same".
 */
export function verdict(i: Impact): Verdict {
  if (i.status === "pending") return { text: i.readyOn ? `Too early to tell. Ready ${shortDay(i.readyOn)}` : "Not enough days before this change to compare", className: "text-text-muted" };
  const d = i.after - i.before;
  const big = Math.abs(d) >= 5 && (i.before === 0 || Math.abs(d) / i.before >= 0.1);
  if (big && d > 0) return { text: "↑ Better", className: "text-green" };
  if (big && d < 0) return { text: "↓ Worse", className: "text-red" };
  return { text: "About the same", className: "text-text-soft" };
}

/** "Clicks 42 → 61, 14 days each side" */
export function impactLine(label: string, i: Impact) {
  if (i.status === "pending") return null;
  return `${label} ${num(i.before)} → ${num(i.after)}, ${i.days} days each side${i.overlaps ? ". Another change in the same days" : ""}`;
}

/** Where each change day sits on the chart. In "3 months" the points are weeks, so a day goes to its week. */
export function markerSlots(range: RangeId, start: string, days: ChangeDay[]) {
  const { days: span, bucket } = RANGES[range];
  const slots = new Map<number, ChangeDay[]>();
  for (const d of days) {
    const offset = daysBetween(start, d.day);
    if (offset < 0 || offset >= span) continue;
    const i = Math.floor(offset / bucket);
    slots.set(i, [...(slots.get(i) ?? []), d]);
  }
  return [...slots].map(([index, list]) => ({ index, days: list })).sort((a, b) => a.index - b.index);
}

/** Lock files, pictures and build output tell Claude nothing about the website and waste its reading. */
export const skipInReview = (path: string) =>
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$/.test(path) ||
  /\.(png|jpe?g|gif|webp|avif|ico|svg|woff2?|ttf|otf|mp4|webm|pdf|zip)$/i.test(path) ||
  /(^|\/)(dist|build|\.next|node_modules)\//.test(path);
