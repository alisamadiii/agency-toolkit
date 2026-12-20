/** Visibility > AI answers (design spec 7c, build spec 7d): reading AI answers, and the free "Ready for AI" checks. */

export type Engine = "google_ai" | "chatgpt";
export type Result = "linked" | "mentioned" | "no";
/** One AI answer, reduced to what we check: its words, the links it shows and the businesses it names. */
export type Answer = { text: string; urls: string[]; brands: string[] };
export type Site = { domain: string; names: string[] };

const host = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
const onSite = (u: string, domain: string) => { const h = host(u); return !!h && (h === domain || h.endsWith(`.${domain}`)); };
const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const squash = (s: string) => plain(s).replace(/ /g, "");

/** Whole words that, run together, spell the domain's name: "bunnys donut shop" or "bunnysdonutshop", not "bunnys donut shopping". */
function runTogether(text: string, stem: string): boolean {
  const w = text.trim().split(" ");
  for (let i = 0; i < w.length; i++) {
    let joined = "";
    for (let j = i; j < Math.min(w.length, i + 6) && joined.length < stem.length; j++) joined += w[j];
    if (joined === stem) return true;
  }
  return false;
}

/** Strings anywhere in a DataForSEO item: AI Overview text comes in nested elements, links in "references" and "links". */
function walk(node: unknown, out: { text: string[]; urls: string[] }) {
  if (Array.isArray(node)) { node.forEach((n) => walk(n, out)); return; }
  if (!node || typeof node !== "object") return;
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === "string") {
      if (k === "url") out.urls.push(v);
      else if (k === "text" || k === "markdown" || k === "title") out.text.push(v);
    } else walk(v, out);
  }
}

/** The AI Overview on a Google results page, or null when Google showed none for this search. */
export function fromAiOverview(items: unknown[] | null | undefined): Answer | null {
  const ai = (items ?? []).find((i) => (i as { type?: string })?.type === "ai_overview");
  if (!ai) return null;
  const out = { text: [] as string[], urls: [] as string[] };
  walk(ai, out);
  if (!out.text.length && !out.urls.length) return null;
  return { text: out.text.join("\n"), urls: [...new Set(out.urls)], brands: [] };
}

type GptResult = { markdown?: string | null; sources?: { url?: string }[] | null; search_results?: { url?: string }[] | null; brand_entities?: { title?: string }[] | null };
/** ChatGPT's answer from the LLM scraper: its text, the sources it links and the businesses it names. */
export function fromChatGpt(r: GptResult | null | undefined): Answer | null {
  if (!r?.markdown) return null;
  const urls = [...(r.sources ?? [])].map((s) => s.url).filter((u): u is string => !!u);
  const brands = (r.brand_entities ?? []).map((b) => b.title?.trim()).filter((b): b is string => !!b);
  return { text: r.markdown, urls: [...new Set(urls)], brands: [...new Set(brands)] };
}

/**
 * Linked: the answer links to the site. Mentioned: it names the business (by any of its names, or the domain's
 * words run together, like "bunnysdonutshop"). Competitors: other businesses it names, at most 5.
 */
export function classify(a: Answer, site: Site): { result: Result; cited: string[]; competitors: string[] } {
  const domain = site.domain.toLowerCase().replace(/^www\./, "");
  const cited = [...new Set(a.urls.filter((u) => onSite(u, domain)).map((u) => { const x = new URL(u); return (x.pathname.replace(/\/+$/, "") || "/"); }))];
  const text = ` ${plain(a.text)} `;
  const names = site.names.map(plain).filter((n) => n.length >= 3);
  const stem = domain.split(".")[0] ?? "";
  const named = names.some((n) => text.includes(` ${n} `)) || (stem.length >= 6 && runTogether(text, stem));
  const isUs = (b: string) => names.some((n) => plain(b).includes(n) || n.includes(plain(b))) || (stem.length >= 6 && squash(b).includes(stem));
  const competitors = a.brands.filter((b) => !isUs(b)).slice(0, 5);
  return { result: cited.length ? "linked" : named || a.brands.some(isUs) ? "mentioned" : "no", cited, competitors };
}

export type CheckRow = { questionId: number; question: string; engine: Engine; result: Result; citedUrls: string[]; competitors: string[] };

/** The number row: questions where the business shows (linked or mentioned) on any engine, pages AI links to, and the competitor named most. */
export function aiSummary(rows: CheckRow[]) {
  const asked = new Set(rows.map((r) => r.questionId));
  const shown = new Set(rows.filter((r) => r.result !== "no").map((r) => r.questionId));
  const pages = [...new Set(rows.flatMap((r) => r.citedUrls))].sort();
  const named = new Map<string, Set<number>>();
  for (const r of rows) for (const c of r.competitors) {
    const key = c.trim();
    if (!named.has(key)) named.set(key, new Set());
    named.get(key)!.add(r.questionId);
  }
  const top = [...named].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0];
  return { questions: asked.size, mentioned: shown.size, pages, topCompetitor: top ? { name: top[0], questions: top[1].size } : null };
}

/** robots.txt: may this crawler read the home page? Its own group wins over "*"; no rule means yes. */
export function agentAllowed(robotsTxt: string, agent: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null, lastAgent = false;
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1]!.toLowerCase(), value = m[2]!.trim();
    if (key === "user-agent") {
      if (!cur || !lastAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(value.toLowerCase());
      lastAgent = true;
    } else {
      lastAgent = false;
      if (cur && (key === "allow" || key === "disallow") && value) cur.rules.push({ allow: key === "allow", path: value });
    }
  }
  const own = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const rules = (own.length ? own : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  // The longest matching rule wins, as Google reads it. Only "/" matters here: the home page.
  const hits = rules.filter((r) => r.path === "/" || r.path === "/*" || r.path === "*").sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return hits.length ? hits[0]!.allow : true;
}

/** A questions block: FAQ details in the code, or at least two headings that ask something. */
export function hasQuestionsBlock(html: string): boolean {
  if (/"@type"\s*:\s*"FAQPage"/i.test(html) || /itemtype\s*=\s*["']https?:\/\/schema\.org\/FAQPage/i.test(html)) return true;
  const asks = (html.match(/<h[2-4][^>]*>[\s\S]*?<\/h[2-4]>/gi) ?? []).filter((h) => /\?\s*$/.test(h.replace(/<[^>]+>/g, "").trim()));
  return asks.length >= 2;
}

/** What Fixer found for "Ready for AI". Free: read from the site itself every morning. */
export type AiReady = {
  localBusiness: boolean; gptBot: boolean; googleExtended: boolean; llmsTxt: boolean;
  pages: number; withQuestions: number; nap: boolean | null;
};
/** What the morning check stores. "nap" is worked out on the page from the Local SEO details. */
export type StoredAiReady = Omit<AiReady, "nap">;
export type ReadyItem = { id: string; title: string; done: boolean; line: string; ask: "Fixer" | "Penny" | null };

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** The "Ready for AI" card, in the design's order. */
export function readyList(r: AiReady): ReadyItem[] {
  const crawlers = r.gptBot && r.googleExtended;
  const answersDone = r.pages > 0 && r.withQuestions * 2 >= r.pages;
  return [
    { id: "schema", title: "Business details in the code", done: r.localBusiness, ask: r.localBusiness ? null : "Fixer",
      line: r.localBusiness ? "The home page tells AI the name, address and hours." : "The home page has no LocalBusiness details for AI to read." },
    { id: "crawlers", title: "AI crawlers allowed", done: crawlers, ask: crawlers ? null : "Fixer",
      line: crawlers ? "robots.txt lets ChatGPT and Google's AI read the site." : `robots.txt blocks ${[!r.gptBot && "ChatGPT (GPTBot)", !r.googleExtended && "Google's AI (Google-Extended)"].filter(Boolean).join(" and ")}.` },
    { id: "llms", title: "llms.txt", done: r.llmsTxt, ask: r.llmsTxt ? null : "Fixer",
      line: r.llmsTxt ? "A short guide to the site for AI is in place." : "No /llms.txt. A short guide helps AI read the site." },
    { id: "answers", title: "Direct answers on service pages", done: answersDone, ask: answersDone ? null : "Penny",
      line: r.pages === 0 ? "No pages read yet." : `${r.withQuestions} of ${plural(r.pages, "page")} answer common questions.` },
    { id: "nap", title: "Same name, phone and address everywhere", done: r.nap === true, ask: null,
      line: r.nap === null ? "Add the business details in Local SEO to check this." : r.nap ? "The site matches the Business Profile." : "The site footer does not match the Business Profile." },
  ];
}

/** The one plain "Next step" under the questions: the first thing not ready, else a page for a question AI never names them on. */
export function nextStep(ready: ReadyItem[], rows: CheckRow[]): string | null {
  const open = ready.find((r) => !r.done && r.ask);
  if (open?.id === "answers") return "Add a short questions-and-answers block to the main service pages. Pages that answer the question directly get linked more often.";
  if (open?.id === "crawlers") return "Let ChatGPT and Google's AI read the site in robots.txt. While they are blocked, they cannot link to it.";
  if (open?.id === "schema") return "Add the business details (name, address, hours) to the home page code, so AI can read them.";
  const missed = rows.filter((r) => r.result === "no");
  const both = [...new Set(missed.map((r) => r.questionId))].find((id) => missed.filter((r) => r.questionId === id).length === 2);
  const q = rows.find((r) => r.questionId === both)?.question;
  if (q) return `Neither AI names the business for "${q}". A page that answers that question plainly is the best way in.`;
  if (open?.id === "llms") return "Add a short /llms.txt that says what the business does and where. It takes ten minutes.";
  return null;
}
