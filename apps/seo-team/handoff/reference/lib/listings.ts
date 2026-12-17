/** Compares what another website says about a client with the client's own details. */
export const FIELDS = ["name", "phone", "website", "category", "place", "hours", "shortText", "description", "logo"] as const;
export type Field = (typeof FIELDS)[number];
export type Details = Record<Field, string>;
/** "" means that the site left it empty. null means that the site has no such field. Missing means not read yet. */
export type Says = Partial<Record<Field, string | null>>;
export type CellState = "same" | "different" | "old" | "missing" | "not_used" | "unknown";

/** A wrong one of these sends customers to the wrong place, so it is red and comes first. */
const SERIOUS: readonly Field[] = ["name", "phone", "place"];

const digits = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const tidy = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function sameValue(field: Field, mine: string, theirs: string): boolean {
  if (field === "phone") return digits(mine) === digits(theirs);
  if (field === "website") {
    // www and non-www are kept apart on purpose: see "www and non-www" in the build spec
    const clean = (s: string) => tidy(s).replace(/^https?:\/\//, "").replace(/\/$/, "");
    return clean(mine) === clean(theirs);
  }
  return tidy(mine) === tidy(theirs);
}

export function cellState(field: Field, mine: Details, says: Says): CellState {
  const theirs = says[field];
  if (theirs === undefined) return "unknown";
  if (theirs === null) return "not_used";
  if (theirs.trim() === "") return "missing";
  if (sameValue(field, mine[field], theirs)) return "same";
  return SERIOUS.includes(field) ? "old" : "different";
}

/** "6 of 9 match". Fields that a site does not have, or that nobody has read yet, do not count. */
export function score(mine: Details, says: Says) {
  const states = FIELDS.map((f) => cellState(f, mine, says)).filter((s) => s !== "not_used" && s !== "unknown");
  return { same: states.filter((s) => s === "same").length, of: states.length, old: states.filter((s) => s === "old").length };
}

/** A listing counts as a finished step when it is live, was read, and shows no old name, phone or place. */
export const isReady = (status: "todo" | "sent" | "live", mine: Details, says: Says) => {
  const s = score(mine, says);
  return status === "live" && s.of > 0 && s.old === 0;
};

export type Word = { text: string; only: boolean };
/** Splits both texts into words and marks the words that only one side has. */
export function wordDiff(mine: string, theirs: string): [Word[], Word[]] {
  const a = mine.split(/\s+/).filter(Boolean), b = theirs.split(/\s+/).filter(Boolean);
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i]![j] = a[i] === b[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const x = a.map((text) => ({ text, only: true })), y = b.map((text) => ({ text, only: true }));
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) { x[i++]!.only = false; y[j++]!.only = false; }
    else if (best[i + 1]![j]! >= best[i]![j + 1]!) i++;
    else j++;
  }
  return [x, y];
}
