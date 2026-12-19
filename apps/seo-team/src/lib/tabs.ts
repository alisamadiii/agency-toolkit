import type { IconName } from "@/components/Icon";

/** The client tabs (design spec 2), in order. The agent says who did the work; the tab says what the page is. */
export const TABS = [
  { slug: "overview", label: "Overview", icon: "sunny", agent: "Sunny" },
  { slug: "searches", label: "Searches", icon: "scout", agent: "Scout" },
  { slug: "visitors", label: "Visitors", icon: "pulse", agent: "Pulse" },
  { slug: "rankings", label: "Rankings", icon: "atlas", agent: "Atlas" },
  { slug: "local", label: "Local SEO", icon: "local", agent: null },
  { slug: "writing", label: "Writing", icon: "penny", agent: "Penny" },
  { slug: "website", label: "Website", icon: "fixer", agent: "Fixer" },
  { slug: "log", label: "Log", icon: "log", agent: null },
  { slug: "business", label: "Business", icon: "biz", agent: null },
] as const satisfies readonly { slug: string; label: string; icon: IconName; agent: string | null }[];

export type TabSlug = (typeof TABS)[number]["slug"];

/** The old one-page-per-agent addresses, so saved links still open the right tab. */
export const OLD_SLUG: Record<string, TabSlug> = { sunny: "overview", scout: "searches", pulse: "visitors", atlas: "rankings", penny: "writing", fixer: "website" };

/** Tabs that show numbers over a period get the range control in the top bar. */
export const RANGED = new Set<string>(["overview", "searches", "visitors"]);

/** The tab slug from a path like "/clients/abc/searches", or null. "settings" is the client's settings page. */
export function tabFromPath(path: string): string | null {
  const [, section, , slug] = path.split("/");
  if (section !== "clients") return null;
  return slug ? (OLD_SLUG[slug] ?? slug) : "overview";
}

export const tabLabel = (slug: string | null) => (slug === "settings" ? "Settings" : TABS.find((t) => t.slug === slug)?.label ?? "Overview");
