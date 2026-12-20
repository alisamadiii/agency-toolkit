import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { aiChecks, aiQuestions, backlinkChecks, clients } from "@/db/schema";
import { checkAiAnswers } from "./ai-answers";
import { checkBacklinks } from "./backlinks";
import { dataForSeoFromEnv, type DataForSeo } from "./dataforseo";
import { setConnection } from "./discover";
import { eachLimited } from "./morning";
import { log } from "./log";

let dfs: DataForSeo | null | undefined;
export const dataForSeo = () => (dfs === undefined ? (dfs = dataForSeoFromEnv()) : dfs);

/** 1 = Monday … 7 = Sunday, for a "YYYY-MM-DD" day. */
export const isoWeekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() || 7;

/** What Settings shows for DataForSEO. The balance call is free. */
export async function dataForSeoCheck(db: Db) {
  const d = dataForSeo();
  if (!d) return setConnection(db, "dataforseo", false, "Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD on the worker");
  try {
    const balance = await d.balance();
    if (d.sandbox) return setConnection(db, "dataforseo", true, "Sandbox: sample data, no cost. For testing only");
    if (balance !== null && balance <= 0) return setConnection(db, "dataforseo", false, `Balance is $${balance.toFixed(2)}. Add funds in DataForSEO`);
    await setConnection(db, "dataforseo", true, `AI answers and Backlinks, weekly${balance !== null ? ` · balance $${balance.toFixed(2)}` : ""}`);
  } catch (e) {
    await setConnection(db, "dataforseo", false, (e as Error).message.slice(0, 160));
  }
}

/**
 * The weekly paid checks, on the owner's local-rankings day: AI answers and Backlinks for every client, 2 at a time.
 * A client already checked today is skipped, so a restart never pays twice. One client's failure never stops the others.
 */
export async function weeklyChecks(db: Db, day: string) {
  const d = dataForSeo();
  if (!d) return;
  const list = await db.select().from(clients).where(sql`${clients.archivedAt} is null`);
  await eachLimited(list, 2, async (c) => {
    try {
      const [done] = await db.select({ x: aiChecks.questionId }).from(aiChecks).innerJoin(aiQuestions, eq(aiQuestions.id, aiChecks.questionId))
        .where(and(eq(aiQuestions.clientId, c.id), eq(aiChecks.checkedOn, day))).limit(1);
      const [any] = await db.select({ x: aiQuestions.id }).from(aiQuestions).where(and(eq(aiQuestions.clientId, c.id), eq(aiQuestions.approved, true))).limit(1);
      if (!done && any) log("info", `${c.name}: AI check asked ${await checkAiAnswers(db, d, c, day)} questions`);
    } catch (e) { log("error", `${c.name}: AI check failed: ${(e as Error).message}`); }
    try {
      const [done] = await db.select({ x: backlinkChecks.clientId }).from(backlinkChecks).where(and(eq(backlinkChecks.clientId, c.id), eq(backlinkChecks.checkedOn, day))).limit(1);
      if (!done) { const r = await checkBacklinks(db, d, c, day); if (r) log("info", `${c.name}: backlinks: ${r.sites} sites, ${r.links} links, ${r.changes} changes`); }
    } catch (e) { log("error", `${c.name}: backlink check failed: ${(e as Error).message}`); }
  });
}
