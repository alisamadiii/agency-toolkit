/** Pages tab: what Fixer reads from each page, and the plain checks shown for it. */
export type PageTags = { path: string; title: string; description: string; robots: string; canonical: string | null; url: string; ogImage: { width: number; height: number } | null };
export type Tone = "ok" | "warn" | "bad";
export type Check = { label: string; value: string; tone: Tone };

const len = (s: string) => [...s.trim()].length;

/** Hidden = noindex, or the main address (canonical) points to another page. */
export function isHidden(p: PageTags): boolean {
  if (/(^|,|\s)noindex/i.test(p.robots)) return true;
  if (!p.canonical) return false;
  const norm = (u: string) => u.replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
  return norm(p.canonical) !== norm(p.url);
}

export function titleCheck(t: string): Check {
  const n = len(t);
  if (!n) return { label: "Title", value: "Missing", tone: "warn" };
  if (n < 30) return { label: "Title", value: `${n} of 60 letters, too short`, tone: "warn" };
  if (n > 60) return { label: "Title", value: `${n} of 60 letters, too long`, tone: "warn" };
  return { label: "Title", value: `${n} of 60 letters`, tone: "ok" };
}

export function descriptionCheck(d: string): Check {
  const n = len(d);
  if (!n) return { label: "Description", value: "Missing", tone: "warn" };
  return { label: "Description", value: `${n} of 155 letters${n > 155 ? ", too long" : ""}`, tone: n > 155 ? "warn" : "ok" };
}

export function pageChecks(p: PageTags): { checks: Check[]; state: "good" | "work" | "hidden"; short: { title: string; description: string; share: string } } {
  const t = titleCheck(p.title), d = descriptionCheck(p.description), hidden = isHidden(p);
  const img = p.ogImage, imgOk = !!img && img.width >= 1200 && img.height >= 600;
  const checks: Check[] = [t, d,
    { label: "Shown on Google", value: hidden ? (/noindex/i.test(p.robots) ? "No, it says noindex" : "No, it points to another page") : "Yes", tone: hidden ? "bad" : "ok" },
    { label: "Share image", value: img ? `${img.width} × ${img.height}${imgOk ? "" : ", too small"}` : "Missing", tone: imgOk ? "ok" : "warn" },
    { label: "Main address", value: !p.canonical ? "Not set" : hidden && !/noindex/i.test(p.robots) ? "Points to another page" : "Points to itself", tone: !p.canonical ? "warn" : "ok" }];
  const shortTitle = !len(p.title) ? "Missing" : t.tone === "ok" ? "Good" : len(p.title) < 30 ? "Too short" : `${len(p.title)} letters`;
  const short = { title: hidden ? "Hidden" : shortTitle, description: d.tone === "ok" ? "Good" : len(p.description) ? "Too long" : "Missing", share: imgOk ? "Good" : img ? "Too small" : "No image" };
  const state = hidden ? "hidden" : checks.some((c) => c.tone !== "ok") ? "work" : "good";
  return { checks, state, short };
}

/** Pages that are linked on the site but not in the sitemap. */
export const missingFromSitemap = (linked: string[], sitemap: string[]) => {
  const s = new Set(sitemap.map((x) => x.replace(/\/+$/, "") || "/"));
  return [...new Set(linked.map((x) => x.replace(/\/+$/, "") || "/"))].filter((x) => !s.has(x)).sort();
};

/** Google cuts titles near 60 letters; the preview does the same. */
export const cut = (t: string, max: number) => (len(t) > max ? [...t].slice(0, max - 1).join("").trimEnd() + "…" : t);
