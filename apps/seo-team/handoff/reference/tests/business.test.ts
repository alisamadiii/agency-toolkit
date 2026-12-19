import { describe, expect, it } from "vitest";
import { calloutChips, fillPrompt, groupSummary, lineTone, splitPaste, splitSegment, stepStates, type AdGroup } from "../lib/business";

const g = (over: Partial<AdGroup> = {}): AdGroup => ({ id: "1", name: "Donuts near me", niche: "", keywords: [], adText: { headlines: [], descriptions: [], callouts: [] }, ...over });

describe("business tab", () => {
  it("starts with step 1 up next and blocks steps that need others", () => {
    const s = stepStates({}, [], "Oakleaf");
    expect(s.next).toBe(0);
    expect(s.steps.map((x) => x.kind)).toEqual(["todo", "todo", "blocked", "blocked", "todo", "todo", "blocked"]);
  });
  it("counts messaging per group and the purpose answers", () => {
    const s = stepStates({ productDescription: ["Car repair"], features: ["Free brake check"], segments: ["A — x", "B — y"],
      messagingProblem: ["p"], messagingSolution: ["s"], messagingKeyMessage: ["m"], purpose: ["a", "b"] }, [], "Riverside");
    expect(s.steps[2]).toEqual({ kind: "progress", note: "1 of 2 groups" });
    expect(s.steps[4]).toEqual({ kind: "progress", note: "2 of 5 answered" });
    expect(s.next).toBe(2);
  });
  it("needs 3 headlines and 2 descriptions in one group for step 7", () => {
    const kw = [{ text: "donuts near me", avgMonthlySearches: 2900, maxCpc: 1.12 }];
    expect(stepStates({}, [g({ keywords: kw, adText: { headlines: ["a", "b", "c"], descriptions: ["d"], callouts: [] } })], "P").steps[6].kind).toBe("progress");
    expect(stepStates({}, [g({ keywords: kw, adText: { headlines: ["a", "b", "c"], descriptions: ["d", "e"], callouts: [] } })], "P").steps[6].kind).toBe("done");
  });
  it("fills tokens in the three formats and keeps missing ones", () => {
    const r = fillPrompt("[A]|[B]|[C]|[D]", [
      { token: "A", values: ["one", "two"], label: "What they sell", step: 1 },
      { token: "B", values: ["x", "", "y"], format: "lines", label: "Features", step: 1 },
      { token: "C", values: ["x", "y"], format: "numbered", label: "Groups", step: 2 },
      { token: "D", values: [" "], label: "Niche", step: 6 }]);
    expect(r.text).toBe("one|x\ny|1. x\n2. y|[D]");
    expect(r.missing).toEqual([{ label: "Niche", step: 6 }]);
  });
  it("cleans pasted AI lines", () => {
    expect(splitPaste('1. **Fresh Donuts**\n- "Open at 5 AM"\n\n• Walk In\nfour', 3)).toEqual(["Fresh Donuts", "Open at 5 AM", "Walk In"]);
  });
  it("splits stored segments", () => {
    expect(splitSegment("Rideshare drivers — Same-day work")).toEqual({ who: "Rideshare drivers", why: "Same-day work" });
  });
  it("summarises a group without guessing unknown numbers", () => {
    expect(groupSummary(g({ keywords: [{ text: "a", avgMonthlySearches: 2900, maxCpc: 1.12 }, { text: "b", avgMonthlySearches: null, maxCpc: null }] })))
      .toBe("2 keywords · 2,900 searches a month · $1.12 average click");
    expect(groupSummary(g({ keywords: [{ text: "a", avgMonthlySearches: null, maxCpc: null }] }))).toBe("1 keyword");
  });
  it("colours the letter counter and builds callout chips", () => {
    expect([lineTone("x".repeat(26), 30), lineTone("x".repeat(27), 30), lineTone("x".repeat(31), 30)]).toEqual(["muted", "warn", "bad"]);
    expect(calloutChips(["made fresh at 5 AM", "Office delivery", "A feature that is far too long here"], ["Made Fresh At 5 AM"])).toEqual(["Office Delivery"]);
  });
});
