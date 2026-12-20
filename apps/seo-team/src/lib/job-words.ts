import { draftProblem } from "./business-info";

/**
 * A failed AI-answers, Backlinks or questions job, in plain words for the owner. A setup problem names the fix;
 * DataForSEO's and Claude's own error text never reaches the page (it stays in the worker log).
 */
export function jobProblem(error: string | null): string {
  const e = error ?? "";
  if (/not set up on the worker|DATAFORSEO_LOGIN/i.test(e)) return "DataForSEO is not set up. Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to the worker.";
  if (/DataForSEO (task )?(40200|402)\b|payment|balance|insufficient funds/i.test(e)) return "The DataForSEO balance is empty. Add funds in DataForSEO, then try again.";
  if (/DataForSEO (task )?(40100|40101|401|403)\b|unauthori[sz]ed|authentication failed/i.test(e)) return "DataForSEO did not accept the login. Check DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD on the worker.";
  if (/DataForSEO (task )?40204\b|access denied|subscription/i.test(e)) return "The DataForSEO plan does not include this. Backlinks needs its own subscription in DataForSEO.";
  if (/DataForSEO (task )?(40202|429)\b|rate limit|too many requests/i.test(e)) return "DataForSEO asked us to slow down. Try again in a few minutes.";
  if (/timeout|timed out|aborted/i.test(e)) return "DataForSEO took too long to answer. Try again.";
  if (/worker stopped/i.test(e)) return "The worker restarted while this ran. Nothing was lost. Try again.";
  if (/no approved questions/i.test(e)) return "No questions are switched on. Choose them in the client's settings.";
  if (/every question failed/i.test(e)) return "None of the questions could be checked. Try again in a few minutes.";
  if (/Claude|ANTHROPIC|did not match|usable answer/i.test(e)) return draftProblem(e).replace("Nothing was saved.", "No questions were added.");
  return "Something went wrong on the way. Nothing changed. Try again.";
}
