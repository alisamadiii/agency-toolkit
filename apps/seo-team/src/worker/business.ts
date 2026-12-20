import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv } from "ajv";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { adGroups, businessAnswers, clientDetails, clients, jobs, settings } from "@/db/schema";
import type { askClaude } from "@/lib/ask-claude";
import type { AdGroup, Answers } from "@/lib/business";
import { AD_LIM, cutToWord, DRAFTS, promptFor, segmentsOf, type AdPart, type DraftKind } from "@/lib/business-info";
import { askLogged, markOutcome } from "./ai-log";

export type BusinessPayload = { clientId: string; kind: DraftKind; groupId?: string; result?: unknown };

/** The answer did not match its schema, or the job cannot run. The page says "Claude could not write this one". */
export class DraftFailed extends Error {}

const ajv = new Ajv({ allErrors: true });
const checks = new Map<string, ReturnType<typeof ajv.compile>>();
function checkerFor(kind: DraftKind) {
  if (!checks.has(kind)) checks.set(kind, ajv.compile(JSON.parse(readFileSync(join(process.cwd(), "schemas", DRAFTS[kind].schema), "utf8"))));
  return checks.get(kind)!;
}

type Segments = { groups: { who: string; why: string }[] };
type Messages = { groups: { who: string; problem: string; solution: string; key_message: string }[] };
type Taglines = { taglines: string[] };
type Ad = { headlines: string[]; descriptions: string[]; callouts: string[] };

/**
 * One Business tab button: build the prompt from saved answers, ask Claude (no tools, except the competitor check
 * when the owner allowed web search), check the answer against its schema, and keep it for the page.
 * Steps 3 and 7 fill only empty fields; steps 2 and 4 wait for the owner to keep cards. Nothing is overwritten.
 */
export async function runBusinessDraft(db: Db, jobId: number, p: BusinessPayload, ask?: typeof askClaude) {
  const [c] = await db.select({ id: clients.id, name: clients.name, detailsName: clientDetails.name }).from(clients)
    .leftJoin(clientDetails, eq(clientDetails.clientId, clients.id)).where(eq(clients.id, p.clientId));
  if (!c) throw new DraftFailed("The client is gone");
  if (p.kind === "verify") {
    const [s] = await db.select({ web: settings.businessWebCheck }).from(settings).limit(1);
    if (!s?.web) throw new DraftFailed("The competitor check needs web search, which is off");
  }
  const [row] = await db.select().from(businessAnswers).where(eq(businessAnswers.clientId, c.id));
  const answers: Answers = row?.answers ?? {};
  const [group] = p.groupId ? await db.select().from(adGroups).where(and(eq(adGroups.id, p.groupId), eq(adGroups.clientId, c.id))) : [];
  const name = c.detailsName || c.name;
  const { text } = promptFor(p.kind, answers, name, group as AdGroup | undefined);

  const { answer, id } = await askLogged<unknown>(db, { clientId: c.id, task: "business", subject: p.kind }, {
    systemFile: join(process.cwd(), "prompts/business.md"), schemaFile: join(process.cwd(), "schemas", DRAFTS[p.kind].schema),
    data: { task: text, business: name }, timeoutMs: 180_000, web: p.kind === "verify",
    // The page's status line follows these. Best effort: a missed stage never stops the draft.
    onStage: (stage) => { db.update(jobs).set({ stage }).where(and(eq(jobs.id, jobId), sql`coalesce(${jobs.stage}, 0) < ${stage}`)).catch(() => {}); },
  }, ask);
  if (!checkerFor(p.kind)(answer)) {
    await markOutcome(db, id, "dropped", "It did not match the answer format");
    throw new DraftFailed("It did not match the answer format");
  }

  let result: unknown = answer;
  if (p.kind === "segments") result = { groups: (answer as Segments).groups.map((g) => ({ who: g.who.trim(), why: g.why.trim() })) };
  if (p.kind === "taglines") result = { taglines: (answer as Taglines).taglines.map((t) => t.trim()) };
  if (p.kind === "messages") result = await fillMessages(db, c.id, answers, answer as Messages);
  if (p.kind === "ad") {
    if (!group) throw new DraftFailed("The keyword group is gone");
    result = await fillAd(db, group.id, group.adText, answer as Ad);
  }
  await db.update(jobs).set({ payload: { ...p, result } }).where(eq(jobs.id, jobId));
  await markOutcome(db, id, "saved");
}

/** Step 3: problem, fix and key message for each group, matched by order, only where the field is empty. */
async function fillMessages(db: Db, clientId: string, a: Answers, m: Messages) {
  const n = segmentsOf(a).length;
  const cols = { messagingProblem: "problem", messagingSolution: "solution", messagingKeyMessage: "key_message" } as const;
  const next: Answers = { ...a };
  let filled = 0;
  for (const [key, field] of Object.entries(cols)) {
    const list = [...(a[key] ?? [])];
    for (let i = 0; i < n; i++) {
      const v = m.groups[i]?.[field]?.trim();
      if (v && !list[i]?.trim()) { while (list.length < i) list.push(""); list[i] = v; filled++; }
    }
    next[key] = list;
  }
  await db.insert(businessAnswers).values({ clientId, answers: next }).onConflictDoUpdate({ target: businessAnswers.clientId, set: { answers: next, updatedAt: new Date() } });
  return { filled };
}

/** Step 7: empty lines first, then new ones, up to each card's limit. Lines over the letter limit are cut at a word. */
async function fillAd(db: Db, groupId: string, current: AdGroup["adText"], ad: Ad) {
  const next = { ...current };
  let filled = 0;
  for (const part of Object.keys(AD_LIM) as AdPart[]) {
    const { max, chars } = AD_LIM[part];
    const list = [...(current[part] ?? [])];
    const have = new Set(list.map((x) => x.trim().toLowerCase()));
    for (const raw of ad[part]) {
      const line = cutToWord(raw, chars);
      if (!line || have.has(line.toLowerCase())) continue;
      const empty = list.findIndex((x) => !x.trim());
      if (empty >= 0) list[empty] = line; else if (list.length < max) list.push(line); else break;
      have.add(line.toLowerCase());
      filled++;
    }
    next[part] = list;
  }
  await db.update(adGroups).set({ adText: next }).where(eq(adGroups.id, groupId));
  return { filled };
}

