import { describe, expect, it } from "vitest";
import { jobProblem } from "./job-words";

describe("jobProblem", () => {
  it("names the fix for setup problems", () => {
    expect(jobProblem("DataForSEO is not set up on the worker")).toContain("Add DATAFORSEO_LOGIN");
    expect(jobProblem("DataForSEO 40200: Payment Required.")).toContain("balance is empty");
    expect(jobProblem("DataForSEO 40100: You are not authorized")).toContain("did not accept the login");
    expect(jobProblem("DataForSEO task 40204: Access denied. Visit Plans and Subscriptions")).toContain("own subscription");
    expect(jobProblem("Claude API 401 authentication_error: x")).toContain("ANTHROPIC_API_KEY");
  });
  it("never shows the service's own text", () => {
    const w = jobProblem("DataForSEO 50000: Internal Error. secret-ish detail");
    expect(w).not.toContain("50000");
    expect(w).not.toContain("secret");
    expect(jobProblem(null)).toBe("Something went wrong on the way. Nothing changed. Try again.");
  });
  it("words the worker's own stops", () => {
    expect(jobProblem("The worker stopped while this job ran")).toContain("restarted");
    expect(jobProblem("AI check: every question failed (DataForSEO 50000)")).toContain("None of the questions");
  });
});
