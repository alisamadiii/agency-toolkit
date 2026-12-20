import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv } from "ajv";
import { and, desc, eq, gt } from "drizzle-orm";
import type { Db } from "@/db";
import { aiChecks, aiQuestions, businessAnswers, clientDetails, clients, gscRows } from "@/db/schema";
import { classify, fromAiOverview, fromChatGpt, type Answer, type Engine } from "@/lib/ai-answers";
import { domainOf } from "@/lib/sites";
import { askLogged, markOutcome } from "./ai-log";
import type { DataForSeo } from "./dataforseo";
import { log } from "./log";

type Client = typeof clients.$inferSelect;
export const MAX_QUESTIONS = 20;
const US = 2840; // DataForSEO location code. The questions name the city, so the country is enough.

const ajv = new Ajv({ allErrors: true });
let checkQuestions: ReturnType<typeof ajv.compile> | null = null;

/**
 * Claude proposes 15 to 20 questions people ask AI, from the Business answers, the city and the searches that bring
 * visitors. They wait for the owner's approval in the client's settings; only approved ones are checked.
 */
export async function proposeQuestions(db: Db, clientId: string) {
  const [c] = await db.select({ name: clients.name, website: clients.website, detailsName: clientDetails.name, place: clientDetails.place, category: clientDetails.category })
    .from(clients).leftJoin(clientDetails, eq(clientDetails.clientId, clients.id)).where(eq(clients.id, clientId));
  if (!c) throw new Error("The client is gone");
  const [[b], searches] = await Promise.all([
    db.select({ answers: businessAnswers.answers }).from(businessAnswers).where(eq(businessAnswers.clientId, clientId)),
    db.select({ key: gscRows.key }).from(gscRows).where(and(eq(gscRows.clientId, clientId), eq(gscRows.kind, "query"), eq(gscRows.range, "3m"), gt(gscRows.clicks, 0)))
      .orderBy(desc(gscRows.clicks)).limit(15),
  ]);
  const a = (b?.answers ?? {}) as Record<string, unknown>;
  const data = {
    business: c.detailsName || c.name, city: c.place, category: c.category, website: domainOf(c.website),
    what_they_sell: a.productDescription ?? null, features: a.features ?? null, audience_groups: a.segments ?? null,
    searches_that_bring_visitors: searches.map((s) => s.key),
  };
  const schemaFile = join(process.cwd(), "schemas/ai-questions.json");
  const { answer, id } = await askLogged<{ questions: string[] }>(db, { clientId, task: "ai_questions" }, {
    systemFile: join(process.cwd(), "prompts/ai-questions.md"), schemaFile, data, timeoutMs: 120_000,
  });
  checkQuestions ??= ajv.compile(JSON.parse(readFileSync(schemaFile, "utf8")));
  if (!checkQuestions(answer)) { await markOutcome(db, id, "dropped", "It did not match the answer format"); throw new Error("It did not match the answer format"); }
  const own = [c.name, c.detailsName].filter((x): x is string => !!x).map((x) => x.toLowerCase());
  const fresh = answer.questions.map((q) => q.trim()).filter((q) => q.length >= 5 && !own.some((n) => q.toLowerCase().includes(n)));
  const added = fresh.length ? await db.insert(aiQuestions).values(fresh.map((question) => ({ clientId, question }))).onConflictDoNothing().returning({ id: aiQuestions.id }) : [];
  await markOutcome(db, id, "saved");
  return added.length;
}

/** The two answers for one question: Google's AI Overview and ChatGPT's. Null when that engine gave no answer to read. */
async function ask(db: Db, dfs: DataForSeo, clientId: string, question: string): Promise<Record<Engine, Answer | null>> {
  const [g, gpt] = await Promise.allSettled([
    dfs.post<{ items?: unknown[] }>(db, "serp/google/organic/live/advanced", { keyword: question, location_code: US, language_code: "en", device: "mobile", load_async_ai_overview: true }, { clientId, task: "google_ai" }),
    dfs.post<Parameters<typeof fromChatGpt>[0]>(db, "ai_optimization/chat_gpt/llm_scraper/live/advanced", { keyword: question, location_code: US, language_code: "en" }, { clientId, task: "chatgpt" }),
  ]);
  if (g.status === "rejected" && gpt.status === "rejected") throw g.reason;
  return { google_ai: g.status === "fulfilled" ? fromAiOverview(g.value?.items) : null, chatgpt: gpt.status === "fulfilled" ? fromChatGpt(gpt.value) : null };
}

/**
 * Monday's AI check for one client: each approved question asked on both engines. A question that fails is skipped;
 * an engine that gave no answer (no AI Overview for that search) counts as "No".
 */
export async function checkAiAnswers(db: Db, dfs: DataForSeo, client: Client, day: string, onProgress?: (done: number, all: number) => void) {
  const domain = domainOf(client.website);
  if (!domain) return 0;
  const [details] = await db.select({ name: clientDetails.name }).from(clientDetails).where(eq(clientDetails.clientId, client.id));
  const names = [client.name, client.name.split(" - ")[0]!, details?.name].filter((x): x is string => !!x);
  const qs = await db.select().from(aiQuestions).where(and(eq(aiQuestions.clientId, client.id), eq(aiQuestions.approved, true))).orderBy(aiQuestions.id).limit(MAX_QUESTIONS);
  if (!qs.length) throw new Error("AI check: no approved questions");
  let checked = 0, lastError = "";
  for (const [i, q] of qs.entries()) {
    onProgress?.(i, qs.length);
    try {
      const answers = await ask(db, dfs, client.id, q.question);
      for (const engine of ["google_ai", "chatgpt"] as const) {
        const a = answers[engine];
        const r = a ? classify(a, { domain, names }) : { result: "no" as const, cited: [], competitors: [] };
        const row = { questionId: q.id, engine, checkedOn: day, result: r.result, citedUrls: r.cited, competitors: r.competitors };
        await db.insert(aiChecks).values(row).onConflictDoUpdate({ target: [aiChecks.questionId, aiChecks.engine, aiChecks.checkedOn], set: row });
      }
      checked++;
    } catch (e) {
      lastError = (e as Error).message;
      log("warn", `${client.name}: AI check skipped a question: ${lastError}`);
    }
  }
  // Some questions failing is normal (one slow answer); all of them failing is a setup or balance problem.
  if (!checked) throw new Error(`AI check: every question failed (${lastError.slice(0, 200)})`);
  return checked;
}
