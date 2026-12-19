import { describe, expect, it } from "vitest";
import { areaLabels, describeFixer, describeGoogleFailures, groupRepeats } from "../lib/log-words";

describe("log words", () => {
  it("turns switched-off Google APIs into steps, never the raw message", () => {
    const e = describeGoogleFailures("Google Business Profile", [
      { service: "businessprofileperformance.googleapis.com", reason: "SERVICE_DISABLED", project: "102334616068" },
      { service: "mybusinessplaceactions.googleapis.com", reason: "SERVICE_DISABLED" },
      { service: "mybusinessverifications.googleapis.com", reason: "SERVICE_DISABLED" },
    ])!;
    expect(e.title).toBe("Google Business Profile: 3 Google features are switched off");
    expect(e.sub).toBe("Views and calls, booking and order links and whether the profile is verified could not be read. Everything else was read.");
    expect(e.steps).toEqual(["Business Profile Performance API", "My Business Place Actions API", "My Business Verifications API"]);
    expect(e.stepsHead).toContain("102334616068");
    expect(JSON.stringify([e.title, e.sub, e.steps])).not.toMatch(/googleapis|SERVICE_DISABLED|has not been used/);
  });
  it("explains an expired sign-in", () => {
    expect(describeGoogleFailures("Google numbers", [{ service: "searchconsole.googleapis.com", reason: "invalid_grant" }])!.title).toBe("Google sign-in expired");
  });
  it("says all good when Fixer finds nothing, and names what it found otherwise", () => {
    expect(describeFixer({ pages: 30, hidden: 0, broken: 0, copies: 0, titleIssues: 0 }).title).toBe("Fixer checked 30 pages. All good.");
    expect(describeFixer({ pages: 200, hidden: 1, broken: 0, copies: 1, titleIssues: 100 }).title).toBe("Fixer checked 200 pages and found 1 hidden page, 1 copied page and 100 title problems");
  });
  it("uses the owner's words for areas and drops unknown ones", () => {
    expect(areaLabels(["content", "schema", "other"], true)).toEqual(["Content", "Business details in the code", "Affects SEO"]);
  });
  it("groups repeats but never team notes", () => {
    const g = groupRepeats([{ kind: "ok", title: "A" }, { kind: "ok", title: "A" }, { kind: "note", title: "N" }, { kind: "note", title: "N" }]);
    expect(g.map((r) => [r.title, r.times])).toEqual([["A", 2], ["N", undefined], ["N", undefined]]);
  });
});
