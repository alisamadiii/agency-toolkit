import { describe, expect, it } from "vitest";
import { describeAiCall, describeCollect, describeJob, describeProfile, describeSiteCheck, parseGoogleFailures } from "./log-rows";

/** The real text the worker stored for a partly read Business Profile (December 18). */
const PARTLY = "Partly read. verification: Google Business Profile is not switched on for this Google Cloud project: My Business Verifications API has not been used in project 102334616068 before or it is disabled. performance: Google Business Profile is not switched on for this Google Cloud project: Business Profile Performance API has not been used in project 102334616068 before";

const visible = (r: { title: string; sub: string | null; details: object }) => JSON.stringify([r.title, r.sub, r.details]);

describe("log rows", () => {
  it("reads which parts of the profile were switched off, and the project", () => {
    expect(parseGoogleFailures(PARTLY.replace("Partly read. ", ""))).toEqual([
      { service: "mybusinessverifications.googleapis.com", reason: "SERVICE_DISABLED", project: "102334616068" },
      { service: "businessprofileperformance.googleapis.com", reason: "SERVICE_DISABLED", project: "102334616068" },
    ]);
  });
  it("turns a partly read profile into steps and a Google Cloud link, with Google's words only in raw", () => {
    const r = describeProfile(true, PARTLY);
    expect(r.kind).toBe("warn");
    expect(r.title).toBe("Google Business Profile: 2 Google features are switched off");
    expect(r.details.steps).toEqual(["My Business Verifications API", "Business Profile Performance API"]);
    expect(r.details.link?.url).toContain("project=102334616068");
    expect(visible(r)).not.toMatch(/googleapis|has not been used|SERVICE_DISABLED|\{"error/);
    expect(JSON.stringify(r.raw)).toContain("has not been used");
  });
  it("says a good read in one line", () => {
    expect(describeProfile(true, null)).toMatchObject({ kind: "ok", title: "Read the Google Business Profile" });
    expect(describeCollect(true, null)).toMatchObject({ kind: "ok", title: "Read the Google numbers" });
  });
  it("explains a failed Google read without its message", () => {
    const r = describeCollect(false, "Google 500: Internal error encountered. at fetch (node:internal)");
    expect(r.title).toBe("Google numbers: Google did not answer");
    expect(visible(r)).not.toMatch(/Internal error|node:|500/);
    expect(describeCollect(false, "Google sign-in failed: invalid_grant").title).toBe("Google sign-in expired");
  });
  it("counts what Fixer found", () => {
    expect(describeSiteCheck({ pagesChecked: 30, hiddenPages: [], brokenLinks: [], copies: [], pageIssues: [] }).title).toBe("Fixer checked 30 pages. All good.");
    expect(describeSiteCheck({ pagesChecked: 12, hiddenPages: [{}], brokenLinks: [], copies: [], pageIssues: [{}, {}] }).kind).toBe("warn");
  });
  it("makes a saved change review a team note with the owner's words for its areas", () => {
    const r = describeAiCall({ task: "changes", subject: "2026-12-17", outcome: "saved", reason: null, ms: 8200,
      output: { summary: "The home title now says Best Donuts.", seo_relevant: true, areas: ["title", "other"], watch: "Check the kolache searches." } })!;
    expect(r).toMatchObject({ kind: "note", agent: "sunny", title: "Website change on Dec 17" });
    expect(r.details).toMatchObject({ summary: "The home title now says Best Donuts.", tags: ["Page titles", "Affects SEO"], check: "Check the kolache searches." });
  });
  it("hides Claude's error and keeps the numbers' news plain", () => {
    const r = describeAiCall({ task: "changes", subject: "2026-12-17", outcome: "failed", reason: "Claude stopped with code 1: {\"type\":\"error\"}", ms: 100, output: null })!;
    expect(r.kind).toBe("warn");
    expect(visible(r)).not.toMatch(/code 1|type/);
    expect(describeAiCall({ task: "changes", subject: null, outcome: "pending", reason: null, ms: null, output: null })).toBeNull();
    expect(describeAiCall({ task: "check", subject: null, outcome: "saved", reason: null, ms: null, output: null })).toBeNull();
  });
  it("words client jobs and skips the rest", () => {
    expect(describeJob("submit_sitemap", "done", null)?.title).toBe("Sent the sitemap to Google");
    expect(describeJob("sync_changes", "failed", "GitHub 502: Bad gateway")?.sub).not.toMatch(/502/);
    expect(describeJob("run_now", "done", null)).toBeNull();
    expect(describeJob("submit_sitemap", "running", null)).toBeNull();
  });
});
