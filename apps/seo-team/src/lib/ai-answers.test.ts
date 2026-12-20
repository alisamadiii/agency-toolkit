import { describe, expect, it } from "vitest";
import { agentAllowed, aiSummary, classify, fromAiOverview, fromChatGpt, hasQuestionsBlock, readyList } from "./ai-answers";

const site = { domain: "bunnysdonutshop.com", names: ["Bunny's Donut Shop", "Lil bunny Donuts"] };

describe("reading AI answers", () => {
  it("collects AI Overview text and links from nested elements", () => {
    const a = fromAiOverview([{ type: "organic", url: "https://x.com" }, { type: "ai_overview", items: [{ type: "ai_overview_element", text: "Try Bunny's Donut Shop.", references: [{ url: "https://bunnysdonutshop.com/menu" }] }] }]);
    expect(a).toEqual({ text: "Try Bunny's Donut Shop.", urls: ["https://bunnysdonutshop.com/menu"], brands: [] });
    expect(fromAiOverview([{ type: "ai_overview", items: null, references: null }])).toBeNull();
    expect(fromAiOverview([{ type: "organic" }])).toBeNull();
  });
  it("reads ChatGPT's text, sources and named businesses", () => {
    expect(fromChatGpt({ markdown: "Go to **Krispy Kreme**", sources: [{ url: "https://a.com/" }], brand_entities: [{ title: "Krispy Kreme" }] }))
      .toEqual({ text: "Go to **Krispy Kreme**", urls: ["https://a.com/"], brands: ["Krispy Kreme"] });
    expect(fromChatGpt({ markdown: null })).toBeNull();
  });
});

describe("classify", () => {
  it("is linked when the answer links to the site, with the page paths", () => {
    const r = classify({ text: "", urls: ["https://www.bunnysdonutshop.com/menu/", "https://yelp.com/x"], brands: [] }, site);
    expect(r).toEqual({ result: "linked", cited: ["/menu"], competitors: [] });
  });
  it("is mentioned by name, apostrophes and case aside, or by the domain run together", () => {
    expect(classify({ text: "BUNNYS DONUT SHOP has great glazed.", urls: [], brands: [] }, site).result).toBe("mentioned");
    expect(classify({ text: "See bunnysdonutshop for kolaches", urls: [], brands: [] }, site).result).toBe("mentioned");
    expect(classify({ text: "Bunny's Donut Shopping is a mall", urls: [], brands: [] }, site).result).toBe("no");
  });
  it("names competitors but never the business itself", () => {
    const r = classify({ text: "Try Krispy Kreme or Bunny's", urls: [], brands: ["Krispy Kreme", "Bunny's Donut Shop", "Dunkin'"] }, site);
    expect(r.competitors).toEqual(["Krispy Kreme", "Dunkin'"]);
    expect(r.result).toBe("mentioned");
  });
});

describe("summary", () => {
  it("counts questions shown on any engine and the competitor named in the most questions", () => {
    const s = aiSummary([
      { questionId: 1, question: "a", engine: "google_ai", result: "linked", citedUrls: ["/menu"], competitors: ["Dunkin"] },
      { questionId: 1, question: "a", engine: "chatgpt", result: "no", citedUrls: [], competitors: ["Dunkin", "Krispy Kreme"] },
      { questionId: 2, question: "b", engine: "chatgpt", result: "no", citedUrls: [], competitors: ["Krispy Kreme"] },
      { questionId: 3, question: "c", engine: "chatgpt", result: "mentioned", citedUrls: [], competitors: ["Krispy Kreme"] },
    ]);
    expect(s).toEqual({ questions: 3, mentioned: 2, pages: ["/menu"], topCompetitor: { name: "Krispy Kreme", questions: 3 } });
  });
});

describe("ready for AI", () => {
  it("reads robots.txt per crawler: its own group wins over *", () => {
    const txt = "User-agent: *\nDisallow: /admin\n\nUser-agent: GPTBot\nDisallow: /\n";
    expect(agentAllowed(txt, "GPTBot")).toBe(false);
    expect(agentAllowed(txt, "Google-Extended")).toBe(true);
    expect(agentAllowed("User-agent: *\nDisallow: /\nAllow: /\n", "GPTBot")).toBe(true);
    expect(agentAllowed("", "GPTBot")).toBe(true);
  });
  it("finds a questions block from FAQ code or asking headings", () => {
    expect(hasQuestionsBlock('<script type="application/ld+json">{"@type": "FAQPage"}</script>')).toBe(true);
    expect(hasQuestionsBlock("<h2>Do you cater?</h2><h3>How early do you open?</h3>")).toBe(true);
    expect(hasQuestionsBlock("<h2>Do you cater?</h2><h2>Menu</h2>")).toBe(false);
  });
  it("lists the five checks with who can fix each", () => {
    const l = readyList({ localBusiness: true, gptBot: false, googleExtended: true, llmsTxt: false, pages: 10, withQuestions: 2, nap: true });
    expect(l.map((x) => [x.id, x.done, x.ask])).toEqual([["schema", true, null], ["crawlers", false, "Fixer"], ["llms", false, "Fixer"], ["answers", false, "Penny"], ["nap", true, null]]);
    expect(l[1]!.line).toBe("robots.txt blocks ChatGPT (GPTBot).");
  });
});
