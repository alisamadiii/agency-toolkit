import { describe, expect, it } from "vitest";
import { cleanAnswers, cleanGroup, cutToWord, draftProblem, draftStage, fromHub, promptFor, toNumber } from "./business-info";

describe("business save rules", () => {
  it("trims, keeps inner blanks, drops trailing blanks, empty lists and old keys", () => {
    expect(cleanAnswers({ messagingProblem: [" a ", "", "c", "", ""], taglines: ["", " "], website: ["x"], features: "not a list" }))
      .toEqual({ messagingProblem: ["a", "", "c"] });
  });
  it("caps lists at 50 values of 2000 letters, and keys at 64", () => {
    const a = cleanAnswers({ features: Array(60).fill("x".repeat(2100)), ["k".repeat(65)]: ["y"] });
    expect(a.features).toHaveLength(50);
    expect(a.features![0]).toHaveLength(2000);
    expect(Object.keys(a)).toEqual(["features"]);
  });
  it("reads Keyword Planner text as numbers, and anything else as unknown", () => {
    expect([toNumber("50"), toNumber("2.77"), toNumber("1,300"), toNumber("$1.20"), toNumber("10K-100K"), toNumber(""), toNumber("—")]).toEqual([50, 2.77, 1300, 1.2, null, null, null]);
  });
  it("drops keywords without text", () => {
    expect(cleanGroup({ name: " Brakes ", keywords: [{ text: "brake repair", avgMonthlySearches: "90", maxCpc: "abc" }, { text: " " }] }))
      .toMatchObject({ name: "Brakes", keywords: [{ text: "brake repair", avgMonthlySearches: 90, maxCpc: null }] });
  });
});

describe("moving from Client Hub", () => {
  const info = { productDescription: ["Car repair"], segments: ["Families: they need trust", "Fleets — one bill", ""], businessPhone: ["555"] };
  const camps = [{ id: "0b6d6a5e-58b2-4a8e-9f3e-1b2c3d4e5f60", name: "Brakes", niche: "Auto", keywords: [{ text: "brake repair", avgMonthlySearches: "50", maxCpc: "2.77" }, { text: "x", avgMonthlySearches: "lots", maxCpc: "" }], adText: { headlines: ["A", ""], descriptions: [], callouts: [] } }];
  it("maps segments and numbers the same way every time", () => {
    const a = fromHub(info, camps), b = fromHub(info, camps);
    expect(a).toEqual(b);
    expect(a.answers).toEqual({ productDescription: ["Car repair"], segments: ["Families — they need trust", "Fleets — one bill"] });
    expect(a.groups[0]).toMatchObject({ id: camps[0]!.id, position: 0, keywords: [{ text: "brake repair", avgMonthlySearches: 50, maxCpc: 2.77 }, { text: "x", avgMonthlySearches: null, maxCpc: null }], adText: { headlines: ["A"] } });
  });
  it("copes with nothing saved", () => {
    expect(fromHub(null, null)).toEqual({ answers: {}, groups: [] });
  });
});

describe("drafts", () => {
  it("cuts an over-long line at a word", () => {
    expect(cutToWord("Same day brake repair in Jacksonville", 30)).toBe("Same day brake repair in");
    expect(cutToWord("Short", 30)).toBe("Short");
  });
  it("fills the tagline prompt and lists what is missing", () => {
    const p = promptFor("taglines", { productDescription: ["donuts"] }, "Palm Donuts");
    expect(p.text).toContain("called Palm Donuts, that sells donuts to [AUDIENCE SEGMENTS]");
    expect(p.missing).toEqual([{ label: "Audience groups", step: 2 }]);
  });
});

describe("draftProblem", () => {
  it("names the fix for setup problems and never shows the raw error", () => {
    expect(draftProblem("ANTHROPIC_API_KEY is missing")).toContain("Add ANTHROPIC_API_KEY");
    expect(draftProblem("Claude API 401 authentication_error: invalid x-api-key")).toContain("not connected");
    expect(draftProblem("Claude API 429 rate limit: slow down")).toContain("limit is reached");
    expect(draftProblem("It did not match the answer format")).toBe("The answer did not fit. Nothing was saved.");
    const other = draftProblem("Claude API 529 overloaded_error: Overloaded");
    expect(other).not.toContain("529");
  });
});

describe("draftStage", () => {
  it("moves through three steps and never fills the bar by itself", () => {
    expect(draftStage(0)).toEqual({ stage: 0, percent: 0 });
    expect(draftStage(6000).stage).toBe(1);
    expect(draftStage(15000).stage).toBe(2);
    expect(draftStage(600000).percent).toBe(92);
    expect(draftStage(-50).percent).toBe(0);
    expect(draftStage(8000).percent).toBeGreaterThan(draftStage(4000).percent);
  });
});
