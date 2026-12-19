import type { RangeId } from "./periods";
import type { Status } from "./status";

export type Tone = "up" | "down" | "same" | "none";
export type Move = { text: string; tone: Tone };

export const num = (n: number) => n.toLocaleString("en-US");
export const pct = (n: number) => `${n.toFixed(1)}%`;
export const pos = (n: number) => n.toFixed(1);

export const NOT_ENOUGH = "Not enough days to compare yet";

/** "Down from 61", "Up from 60", "Same as before". Higher is better unless said otherwise. */
export function move(now: number, before: number | null | undefined, show: (n: number) => string = num): Move {
  if (before === null || before === undefined) return { text: NOT_ENOUGH, tone: "none" };
  if (show(now) === show(before)) return { text: "Same as before", tone: "same" };
  return now > before ? { text: `Up from ${show(before)}`, tone: "up" } : { text: `Down from ${show(before)}`, tone: "down" };
}

/** The dashboard's short form: "↓ from 156", "↑ from 16", "No change". */
export function shortMove(now: number, before: number | null | undefined): Move {
  if (before === null || before === undefined) return { text: NOT_ENOUGH, tone: "none" };
  if (now === before) return { text: "No change", tone: "same" };
  return now > before ? { text: `↑ from ${num(before)}`, tone: "up" } : { text: `↓ from ${num(before)}`, tone: "down" };
}

/** Average position: a lower number is better. "Better than 9.6", "Worse than 11". */
export function positionMove(now: number | null, before: number | null | undefined): Move {
  if (now === null) return { text: "Not seen yet", tone: "none" };
  if (before === null || before === undefined) return { text: NOT_ENOUGH, tone: "none" };
  if (pos(now) === pos(before)) return { text: "Same as before", tone: "same" };
  const b = Number.isInteger(before) ? String(before) : pos(before);
  return now < before ? { text: `Better than ${b}`, tone: "up" } : { text: `Worse than ${b}`, tone: "down" };
}

export const toneClass: Record<Tone, string> = { up: "text-good", down: "text-bad", same: "text-text-soft", none: "text-text-muted" };

export const STATUS: Record<Status, { label: string; className: string; tone: "bad" | "warn" | "good" | "muted" }> = {
  needs_you: { label: "Needs you", className: "text-bad", tone: "bad" },
  quick_win: { label: "Quick win", className: "text-warn", tone: "warn" },
  all_good: { label: "All good", className: "text-good", tone: "good" },
  setting_up: { label: "Setting up", className: "text-text-muted", tone: "muted" },
};

/** "this week" for sentences about the chosen range. */
export const PERIOD_WORDS: Record<RangeId, string> = { "7d": "this week", "28d": "in the last 28 days", "3m": "in the last 3 months" };
export const RANGE_WORDS: Record<RangeId, string> = { "7d": "last 7 days", "28d": "last 28 days", "3m": "last 3 months" };

/** Up to 3 names, then a count: "27 clients". */
const list = (names: string[]) =>
  names.length > 3 ? `${names.length} clients` : names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Sunny's line on the dashboard, built from the statuses. Never from Claude. */
export function teamSummary(clients: { name: string; status: Status }[]): string {
  if (!clients.length) return "Add your first client and the team starts reading its Google data.";
  const by = (s: Status) => clients.filter((c) => c.status === s).map((c) => c.name);
  const needs = by("needs_you"), wins = by("quick_win"), good = by("all_good"), setup = by("setting_up");
  const first = needs.length ? `${list(needs)} ${needs.length > 1 ? "need" : "needs"} you today.` : "Nobody needs you today.";
  const rest: string[] = [];
  if (wins.length) rest.push(`${list(wins)} ${wins.length > 1 ? "have" : "has"} a quick win`);
  if (good.length) rest.push(`${list(good)} ${good.length > 1 ? "are" : "is"} fine`);
  if (setup.length) rest.push(`${list(setup)} ${setup.length > 1 ? "are" : "is"} still setting up`);
  if (!rest.length) return first;
  const tail = rest.length === 1 ? rest[0] : `${rest.slice(0, -1).join(", ")}, and ${rest.at(-1)}`;
  return `${first} ${tail[0].toUpperCase()}${tail.slice(1)}.`;
}

/** "Google clicks are down from 61 to 42 this week." */
export function changeSentence(what: string, now: number, before: number | null, range: RangeId, plural = true): string {
  const are = plural ? "are" : "is";
  if (before === null) return `${what} ${are} ${num(now)} ${PERIOD_WORDS[range]}. ${NOT_ENOUGH}.`;
  if (now === before) return `${what} ${are} the same as before, ${num(now)} ${PERIOD_WORDS[range]}.`;
  return `${what} ${are} ${now > before ? "up" : "down"} from ${num(before)} to ${num(now)} ${PERIOD_WORDS[range]}.`;
}

/** Pulse's lead: "118 people visited this week, down from 150. Google search brought the most." */
export function visitorsSentence(now: number, before: number | null, topSource: string | null, range: RangeId): string {
  const people = `${num(now)} ${now === 1 ? "person" : "people"} visited ${PERIOD_WORDS[range]}`;
  const change = before === null ? "" : now === before ? ", the same as before" : `, ${now > before ? "up" : "down"} from ${num(before)}`;
  return `${people}${change}.${topSource ? ` ${topSource} brought the most.` : ""}`;
}

/** Scout's lead: "Riverside Auto was seen less this week: 2,140 times, down from 2,480." */
export function seenSentence(name: string, now: number, before: number | null, range: RangeId): string {
  const when = PERIOD_WORDS[range];
  if (before === null) return `${name} was seen ${num(now)} ${now === 1 ? "time" : "times"} in Google ${when}.`;
  if (now === before) return `${name} was seen as often as before ${when}: ${num(now)} times.`;
  return `${name} was seen ${now > before ? "more" : "less"} ${when}: ${num(now)} times, ${now > before ? "up" : "down"} from ${num(before)}.`;
}

/** The range from the address bar. Anything else is 7 days. */
export const parseRange = (v: string | string[] | undefined): RangeId => (v === "28d" || v === "3m" ? v : "7d");
