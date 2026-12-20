/** The 5 main client tabs and their sub-tabs. The Log is opened from the Activity button, not a tab. */
export const GROUPS = [
  { id: "overview", label: "Overview", icon: "sunny", subs: [{ view: "overview", label: "Overview" }] },
  { id: "traffic", label: "Traffic", icon: "pulse", subs: [{ view: "searches", label: "Searches" }, { view: "visitors", label: "Visitors" }] },
  { id: "visibility", label: "Visibility", icon: "atlas", subs: [{ view: "google", label: "Google" }, { view: "local", label: "Local" }, { view: "ai", label: "AI answers" }, { view: "backlinks", label: "Backlinks" }] },
  { id: "website", label: "Website", icon: "web", subs: [{ view: "pages", label: "Pages" }, { view: "problems", label: "Problems" }, { view: "writing", label: "Writing" }] },
  { id: "business", label: "Business", icon: "biz", subs: [{ view: "business", label: "Business" }] },
] as const;
export type View = (typeof GROUPS)[number]["subs"][number]["view"] | "activity";

export const groupOf = (view: View) => GROUPS.find((g) => g.subs.some((s) => s.view === view)) ?? null;

/** Breadcrumb after "Clients / {client}". */
export function crumbs(view: View): string[] {
  const g = groupOf(view);
  if (!g) return ["Activity"];
  return g.subs.length > 1 ? [g.label, g.subs.find((s) => s.view === view)!.label] : [g.label];
}

/** Where a main tab goes: the sub-tab you used last in it, else its first one. */
export function openGroup(id: (typeof GROUPS)[number]["id"], last: Partial<Record<string, View>>): View {
  const g = GROUPS.find((x) => x.id === id)!;
  const remembered = last[id];
  return remembered && g.subs.some((s) => s.view === remembered) ? remembered : g.subs[0].view;
}
