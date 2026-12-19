/**
 * Business tab drafts and the Client Hub move, against a real Postgres (the same test database as collect.test.ts,
 * emptied first). Claude is faked: these tests check what the app does with an answer, not the answer.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5436/seo_team_test";
process.env.DATABASE_URL = URL;

const reachable = await (async () => {
  const postgres = (await import("postgres")).default;
  const admin = postgres(URL.replace(/\/[^/]+$/, "/postgres"), { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    const name = URL.split("/").pop()!;
    const [{ exists }] = await admin`select exists(select 1 from pg_database where datname = ${name})`;
    if (!exists) await admin.unsafe(`create database "${name}"`);
    return true;
  } catch { return false; } finally { await admin.end(); }
})();

describe.skipIf(!reachable)("Business tab, against Postgres", async () => {
  const { db, sql } = await import("@/db");
  const { adGroups, aiCalls, businessAnswers, clients, jobs, settings } = await import("@/db/schema");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const { eq } = await import("drizzle-orm");
  const { DraftFailed, runBusinessDraft } = await import("./business");
  const { moveFromHub } = await import("./hub-move");
  let clientId = "";
  process.env.CLAUDE_CODE_OAUTH_TOKEN ??= "test";

  const fake = (answer: unknown) => (async () => answer) as never;
  const job = async (payload: object) => (await db.insert(jobs).values({ kind: "business_draft", payload }).returning())[0]!;

  beforeAll(async () => {
    await sql.unsafe("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await db.insert(settings).values({ passwordHash: "x" });
    [{ id: clientId }] = await db.insert(clients).values({ name: "Riverside Auto", website: "riverside.example", gscProperty: "sc-domain:riverside.example" }).returning({ id: clients.id });
    await db.insert(businessAnswers).values({ clientId, answers: {
      productDescription: ["Car repair"], segments: ["Families — trust", "Drivers — speed"],
      messagingProblem: ["Typed by the owner"], messagingKeyMessage: ["", ""],
    } });
  }, 30_000);
  afterAll(async () => { await sql.end(); });

  it("fills only empty lines on step 3 and never overwrites what is typed", async () => {
    const j = await job({ clientId, kind: "messages" });
    await runBusinessDraft(db, j.id, { clientId, kind: "messages" }, fake({ groups: [
      { who: "Families", problem: "From Claude", solution: "Fix 1", key_message: "Message one" },
      { who: "Drivers", problem: "Slow shops", solution: "Fix 2", key_message: "Message two" },
      { who: "Extra", problem: "No third group", solution: "x", key_message: "x" },
    ] }));
    const [a] = await db.select().from(businessAnswers).where(eq(businessAnswers.clientId, clientId));
    expect(a!.answers.messagingProblem).toEqual(["Typed by the owner", "Slow shops"]);
    expect(a!.answers.messagingKeyMessage).toEqual(["Message one", "Message two"]);
    const [call] = await db.select().from(aiCalls).where(eq(aiCalls.clientId, clientId));
    expect(call!.outcome).toBe("saved");
  });

  it("keeps group drafts for the page and saves nothing until kept", async () => {
    const before = (await db.select().from(businessAnswers))[0]!.answers;
    const j = await job({ clientId, kind: "segments" });
    await runBusinessDraft(db, j.id, { clientId, kind: "segments" }, fake({ groups: [{ who: "A", why: "a" }, { who: "B", why: "b" }, { who: "C", why: "c" }] }));
    expect((await db.select().from(businessAnswers))[0]!.answers).toEqual(before);
    const [after] = await db.select().from(jobs).where(eq(jobs.id, j.id));
    expect((after!.payload as { result: { groups: unknown[] } }).result.groups).toHaveLength(3);
  });

  it("an answer that fails the schema saves nothing", async () => {
    const before = (await db.select().from(businessAnswers))[0]!.answers;
    const j = await job({ clientId, kind: "taglines" });
    await expect(runBusinessDraft(db, j.id, { clientId, kind: "taglines" }, fake({ taglines: ["only one"] }))).rejects.toBeInstanceOf(DraftFailed);
    expect((await db.select().from(businessAnswers))[0]!.answers).toEqual(before);
    const [row] = await db.select().from(jobs).where(eq(jobs.id, j.id));
    expect((row!.payload as { result?: unknown }).result).toBeUndefined();
  });

  it("fills empty ad lines up to the card limits and cuts long lines at a word", async () => {
    const [g] = await db.insert(adGroups).values({ clientId, name: "Brakes", niche: "Auto repair", keywords: [{ text: "brake repair", avgMonthlySearches: null, maxCpc: null }],
      adText: { headlines: ["Mine stays", ""], descriptions: [], callouts: [] } }).returning();
    const j = await job({ clientId, kind: "ad", groupId: g!.id });
    await runBusinessDraft(db, j.id, { clientId, kind: "ad", groupId: g!.id }, fake({
      headlines: ["Brake Repair Today", "Mine stays", "Fast Brakes", "Honest Prices", "Westside Shop", "Free Brake Check", "Open Saturday"],
      descriptions: ["d1", "d2", "d3", "d4"], callouts: ["Same Day", "Free Check", "Rides Home", "Fair Price"],
    }));
    const [after] = await db.select().from(adGroups).where(eq(adGroups.id, g!.id));
    expect(after!.adText.headlines.slice(0, 3)).toEqual(["Mine stays", "Brake Repair Today", "Fast Brakes"]);
    expect(after!.adText.headlines).toHaveLength(7);
    expect(after!.adText.descriptions).toHaveLength(4);
  });

  it("refuses the competitor check while web search is off", async () => {
    const j = await job({ clientId, kind: "verify" });
    await expect(runBusinessDraft(db, j.id, { clientId, kind: "verify" }, fake({ results: [] }))).rejects.toThrow(/web search/);
  });

  it("moving from Client Hub twice gives the same rows", async () => {
    const rows = [{ projectId: "7d1f6f2e-0000-4000-8000-000000000001", website: "https://www.riverside.example", businessInfo: { productDescription: ["Car repair from the Hub"], segments: ["Fleets: one bill"] },
      adCampaigns: [{ id: "0b6d6a5e-58b2-4a8e-9f3e-1b2c3d4e5f60", name: "Oil", niche: "", keywords: [{ text: "oil change", avgMonthlySearches: "70", maxCpc: "n/a" }], adText: {} }] },
      { projectId: "7d1f6f2e-0000-4000-8000-000000000002", website: "https://unknown.example", businessInfo: { goal: ["x"] }, adCampaigns: [] }];
    const first = await moveFromHub(db, rows);
    const snap = async () => JSON.stringify([(await db.select({ c: businessAnswers.clientId, a: businessAnswers.answers }).from(businessAnswers)), await db.select({ id: adGroups.id, name: adGroups.name, k: adGroups.keywords, t: adGroups.adText, p: adGroups.position }).from(adGroups).orderBy(adGroups.id)]);
    const a = await snap();
    await moveFromHub(db, rows);
    expect(await snap()).toBe(a);
    expect(first.map((r) => r.result)).toEqual(["2 answers, 1 keyword groups", "no matching client"]);
    const oil = (await db.select().from(adGroups)).find((g) => g.name === "Oil")!;
    expect(oil.keywords).toEqual([{ text: "oil change", avgMonthlySearches: 70, maxCpc: null }]);
  });
});
