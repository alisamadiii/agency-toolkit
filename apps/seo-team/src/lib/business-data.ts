import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { adGroups, businessAnswers, clientDetails, jobs, settings } from "@/db/schema";
import { stepStates, type AdGroup, type Answers } from "./business";
import { draftProblem, type DraftKind } from "./business-info";

export type DraftJob = { id: number; kind: DraftKind; groupId: string | null; status: "waiting" | "running" | "done" | "failed"; result: unknown; at: string; problem: string | null; stage: 0 | 1 | 2 };

/** Everything the Business tab needs for one client. */
export async function businessFor(clientId: string) {
  const [[row], groups, [details], drafts, [s]] = await Promise.all([
    db.select().from(businessAnswers).where(eq(businessAnswers.clientId, clientId)),
    db.select().from(adGroups).where(eq(adGroups.clientId, clientId)).orderBy(asc(adGroups.position), asc(adGroups.createdAt)),
    db.select().from(clientDetails).where(eq(clientDetails.clientId, clientId)),
    db.select().from(jobs).where(and(eq(jobs.kind, "business_draft"), sql`${jobs.payload}->>'clientId' = ${clientId}`, sql`${jobs.createdAt} > now() - interval '7 days'`))
      .orderBy(desc(jobs.id)).limit(40),
    db.select({ web: settings.businessWebCheck }).from(settings).limit(1),
  ]);
  // The newest run of each button (and keyword group).
  const latest = new Map<string, DraftJob>();
  for (const j of drafts) {
    const p = j.payload as { kind: DraftKind; groupId?: string; result?: unknown };
    const key = `${p.kind}:${p.groupId ?? ""}`;
    if (!latest.has(key)) latest.set(key, { id: j.id, kind: p.kind, groupId: p.groupId ?? null, status: j.status as DraftJob["status"], result: p.result ?? null, at: j.createdAt.toISOString(), problem: j.status === "failed" ? draftProblem(j.error) : null, stage: (j.stage ?? 0) as 0 | 1 | 2 });
  }
  return {
    answers: (row?.answers ?? {}) as Answers,
    version: row?.updatedAt.toISOString() ?? "",
    groups: groups.map((g) => ({ id: g.id, name: g.name, niche: g.niche, keywords: g.keywords, adText: g.adText })) as AdGroup[],
    details: details ? { name: details.name, phone: details.phone, place: details.place, hours: details.hours } : null,
    drafts: [...latest.values()],
    webCheck: !!s?.web,
  };
}
export type BusinessData = Awaited<ReturnType<typeof businessFor>>;

/** "Business 4/7" on the dashboard: steps done for each client, computed from the answers (never stored). */
export async function businessProgress(list: { id: string; name: string }[]) {
  if (!list.length) return new Map<string, number>();
  const ids = list.map((c) => c.id);
  const [answers, groups, details] = await Promise.all([
    db.select().from(businessAnswers).where(inArray(businessAnswers.clientId, ids)),
    db.select().from(adGroups).where(inArray(adGroups.clientId, ids)),
    db.select({ clientId: clientDetails.clientId, name: clientDetails.name }).from(clientDetails).where(inArray(clientDetails.clientId, ids)),
  ]);
  return new Map(list.map((c) => [c.id, stepStates(
    (answers.find((a) => a.clientId === c.id)?.answers ?? {}) as Answers,
    groups.filter((g) => g.clientId === c.id) as unknown as AdGroup[],
    details.find((d) => d.clientId === c.id)?.name || c.name,
  ).done]));
}
