import type { IconName } from "@/components/Icon";

/**
 * The 5 main client tabs and their sub-tabs (design spec 7). Each sub-tab is its own address: /clients/{id}/{view}.
 * The Log is not a tab: it opens from the Activity button. New features become sub-tabs, never new main tabs.
 */
export const GROUPS = [
  { id: "overview", label: "Overview", icon: "sunny", subs: [{ view: "overview", label: "Overview" }] },
  { id: "traffic", label: "Traffic", icon: "pulse", subs: [{ view: "searches", label: "Searches" }, { view: "visitors", label: "Visitors" }] },
  { id: "visibility", label: "Visibility", icon: "atlas", subs: [{ view: "google", label: "Google" }, { view: "local", label: "Local" }, { view: "ai", label: "AI answers" }, { view: "backlinks", label: "Backlinks" }] },
  { id: "website", label: "Website", icon: "web", subs: [{ view: "pages", label: "Pages" }, { view: "problems", label: "Problems" }, { view: "writing", label: "Writing" }] },
  { id: "business", label: "Business", icon: "biz", subs: [{ view: "business", label: "Business" }] },
] as const satisfies readonly { id: string; label: string; icon: IconName; subs: readonly { view: string; label: string }[] }[];

export type GroupId = (typeof GROUPS)[number]["id"];
export type View = (typeof GROUPS)[number]["subs"][number]["view"] | "activity";

/** Old addresses (one page per agent, and the tabs before sub-tabs), so saved links still open the right view. */
export const OLD_SLUG: Record<string, View> = {
  sunny: "overview", scout: "searches", pulse: "visitors", atlas: "google", penny: "writing", fixer: "problems",
  rankings: "google", website: "problems", log: "activity",
};

/** Views that show numbers over a period get the range control in the top bar. */
export const RANGED = new Set<string>(["overview", "searches", "visitors"]);

export const groupOf = (view: string) => GROUPS.find((g) => g.subs.some((s) => s.view === view)) ?? null;

/** Breadcrumb after "Clients / {client}". The sub-tab shows only when its tab has more than one. */
export function crumbs(view: string): string[] {
  if (view === "settings") return ["Settings"];
  const g = groupOf(view);
  if (!g) return ["Activity"];
  return g.subs.length > 1 ? [g.label, g.subs.find((s) => s.view === view)!.label] : [g.label];
}

/** Where a main tab goes: the sub-tab you used last in it, else its first one. */
export function openGroup(id: GroupId, last: Partial<Record<string, string>>): View {
  const g = GROUPS.find((x) => x.id === id)!;
  const remembered = last[id];
  return remembered && g.subs.some((s) => s.view === remembered) ? (remembered as View) : g.subs[0].view;
}

/** The view from a path like "/clients/abc/searches", or null. "settings" is the client's settings page. */
export function tabFromPath(path: string): string | null {
  const [, section, , slug] = path.split("/");
  if (section !== "clients") return null;
  return slug ? (OLD_SLUG[slug] ?? slug) : "overview";
}
