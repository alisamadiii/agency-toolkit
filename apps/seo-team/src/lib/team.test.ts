import { describe, expect, it } from "vitest";
import { atlasSentence, byLine, bySuggestionOrder, draftsSentence, fixerChecks, fixerSentence, pennySentence, resultPath, spotMove } from "./team";

describe("suggestions", () => {
  it("says who found and who wrote it", () => {
    expect(byLine("scout", "penny")).toBe("Found by Scout, written by Penny");
    expect(byLine("fixer", "fixer", "Riverside Auto")).toBe("Riverside Auto. Found by Fixer");
    expect(byLine("atlas", null)).toBe("Found by Atlas");
  });
  it("puts the most urgent first", () => {
    const at = (p: string, t: number) => ({ priority: p, createdAt: new Date(t) });
    expect([at("quick_win", 1), at("when_you_have_time", 0), at("fix_now", 5), at("quick_win", 0)].sort(bySuggestionOrder).map((x) => `${x.priority}${x.createdAt.getTime()}`))
      .toEqual(["fix_now5", "quick_win0", "quick_win1", "when_you_have_time0"]);
  });
});

describe("Fixer", () => {
  const c = { hiddenPages: [{}], brokenLinks: [], phoneLoadSeconds: 5.1, sitemapOk: true };
  it("keeps a sign beside every color", () => {
    const t = fixerChecks(c);
    expect(t.hidden.value).toBe("✕ 1 page");
    expect(t.broken.value).toBe("✓ None");
    expect(t.speed.value).toBe("! 5.1 sec");
    expect(t.sitemap.value).toBe("✓ Working");
    expect(fixerChecks(null).hidden.value).toBe("Not checked yet");
  });
  it("writes the lead from the checks", () => {
    expect(fixerSentence(c)).toBe("One page is hidden from Google, and the home page loads slowly.");
    expect(fixerSentence({ ...c, hiddenPages: [], phoneLoadSeconds: 1.2 })).toBe("Every page Google should see is working.");
    expect(fixerSentence({ ...c, phoneLoadSeconds: null, copies: [{ url: "https://shop.x.com/" }] })).toBe("An old copy of the site is still live at shop.x.com, and one page is hidden from Google.");
  });
});

describe("Atlas", () => {
  it("calls under 0.3 no change, and a lower spot better", () => {
    expect(spotMove(7.9, 3.8)).toEqual({ text: "↓ 4.1 worse", className: "text-red" });
    expect(spotMove(4.4, 5.0)).toEqual({ text: "↑ 0.6 better", className: "text-green" });
    expect(spotMove(2.7, 2.8).text).toBe("No change");
  });
  it("builds the lead in code", () => {
    const ranks = [3, 3, ...Array(23).fill(8)];
    expect(atlasSentence("Riverside Auto", "brake repair near me", ranks)).toBe('Riverside Auto is in the top 3 on Google Maps at 2 of 25 spots for "brake repair near me".');
  });
});

describe("drafts and Penny", () => {
  it("counts in words", () => {
    expect(draftsSentence(3)).toBe("3 drafts are ready to read. Nothing is live yet.");
    expect(draftsSentence(1)).toBe("1 draft is ready to read. Nothing is live yet.");
    expect(pennySentence(1, true)).toBe("One draft and a new blog idea are ready for you to read.");
  });
  it("shows an address the way Google does", () => {
    expect(resultPath("https://www.riversideauto.example/oil-change")).toBe("riversideauto.example › oil-change");
  });
});
