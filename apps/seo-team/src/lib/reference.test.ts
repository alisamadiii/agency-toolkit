import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apiSchema, askClaude } from "./ask-claude";
import { unknownNumbers } from "./check-numbers";
import { averagePosition, periods, toPoints } from "./periods";
import { averageRank, countTones, gridPoints, rankLabel } from "./rank-grid";
import { stepSpring } from "./spring";
import { clientStatus, isWholeDomain } from "./status";

describe("periods", () => {
  it("compares two whole weeks that touch but do not overlap", () => {
    expect(periods("7d", "2026-12-14")).toEqual({ now: { start: "2026-12-08", end: "2026-12-14" }, before: { start: "2026-12-01", end: "2026-12-07" } });
  });
  it("uses 13 whole weeks for 3 months", () => {
    const p = periods("3m", "2026-12-14");
    expect(p.now.start).toBe("2026-09-15");
    expect(p.before).toEqual({ start: "2026-06-16", end: "2026-09-14" });
    expect(toPoints(new Map([["2026-09-15", 4], ["2026-09-21", 3], ["2026-12-14", 9]]), p.now.start, "3m")).toEqual([7, ...Array(11).fill(0), 9]);
  });
  it("weights position by impressions", () => {
    expect(averagePosition([{ impressions: 90, position: 10 }, { impressions: 10, position: 50 }])).toBe(14);
    expect(averagePosition([])).toBeNull();
  });
});

describe("client status", () => {
  const base = { hasData: true, clicksNow: 60, clicksBefore: 61, open: [] as never[] };
  it("needs a big drop in both percent and clicks", () => {
    expect(clientStatus({ ...base, clicksNow: 42 })).toBe("needs_you");
    expect(clientStatus({ ...base, clicksNow: 2, clicksBefore: 6 })).toBe("all_good");
    expect(clientStatus({ ...base, clicksNow: 900, clicksBefore: 1000 })).toBe("all_good");
    expect(clientStatus({ ...base, clicksNow: 0, clicksBefore: 0 })).toBe("all_good");
  });
  it("follows open suggestions", () => {
    expect(clientStatus({ ...base, open: ["quick_win"] })).toBe("quick_win");
    expect(clientStatus({ ...base, open: ["quick_win", "fix_now"] })).toBe("needs_you");
    expect(clientStatus({ ...base, hasData: false })).toBe("setting_up");
  });
  it("knows a one-address property", () => {
    expect(isWholeDomain("sc-domain:example.com")).toBe(true);
    expect(isWholeDomain("https://example.com/")).toBe(false);
  });
});

describe("rank grid", () => {
  it("makes 25 points, north up, 2 miles apart", () => {
    const g = gridPoints(30.3322, -81.6557);
    expect(g).toHaveLength(25);
    expect(g[12]).toMatchObject({ x: 0, y: 0, lat: 30.3322, lng: -81.6557 });
    expect(g[7].lat).toBeGreaterThan(g[12].lat); // one step north
    const km = (a: typeof g[0], b: typeof g[0]) => Math.hypot((a.lat - b.lat) * 111.32, (a.lng - b.lng) * 111.32 * Math.cos((30.3322 * Math.PI) / 180));
    expect(km(g[12], g[13])).toBeCloseTo(3.219, 1);
    expect(km(g[12], g[7])).toBeCloseTo(3.219, 1);
  });
  it("labels and counts", () => {
    expect([1, 20, 21].map(rankLabel)).toEqual(["1", "20", "20+"]);
    expect(countTones([1, 3, 4, 10, 11, 21])).toEqual({ top: 2, middle: 2, low: 2 });
    expect(averageRank([1, 2, 2])).toBe(1.7);
  });
});

describe("chart spring", () => {
  it("settles without overshooting and keeps its speed when the goal changes", () => {
    const s = { x: [0], v: [0] };
    for (let i = 0; i < 6; i++) stepSpring(s, [1], 1 / 60);
    const speed = s.v[0];
    expect(speed).toBeGreaterThan(0);
    stepSpring(s, [0.2], 1 / 60);
    expect(s.v[0]).not.toBe(0);
    const t = { x: [0], v: [0] };
    let frames = 0, top = 0;
    while (!stepSpring(t, [1], 1 / 60) && frames < 200) { frames++; top = Math.max(top, t.x[0]); }
    expect(top).toBeLessThanOrEqual(1.001);
    expect(frames).toBeLessThan(60);
  });
});

describe("made-up numbers", () => {
  const data = { page: "/oil-change", impressions: 410, clicks: 9, total: 12480 };
  it("passes real ones and catches the rest", () => {
    expect(unknownNumbers("Seen 410 times, 9 clicks, 12,480 in all", data)).toEqual([]);
    expect(unknownNumbers("Could bring 35% more", data)).toEqual(["35"]);
  });
});

describe("askClaude", () => {
  const dir = mkdtempSync(join(tmpdir(), "fake-"));
  writeFileSync(join(dir, "s.json"), '{"type":"object"}');
  writeFileSync(join(dir, "p.md"), "Be plain.");
  const ask = { systemFile: join(dir, "p.md"), schemaFile: join(dir, "s.json"), data: { hello: 1 } };
  process.env.ANTHROPIC_API_KEY = "test-key";
  type Sent = { headers: Record<string, string>; body: { system: string; tools?: unknown; stream?: boolean; output_config: unknown; messages: { content: string }[] } };
  const fake = (status: number, reply: unknown, sent: Sent[] = []) =>
    (async (_url: string, init: RequestInit) => {
      sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(reply), { status });
    }) as unknown as typeof fetch;

  it("sends the data and the system text, asks for the schema, and gives Claude no tools", async () => {
    const sent: Sent[] = [];
    const r = await askClaude<{ ok: boolean }>({ ...ask, fetchImpl: fake(200, { content: [{ type: "text", text: '{"ok":true}' }], stop_reason: "end_turn" }, sent) });
    expect(r).toEqual({ ok: true });
    const { headers, body } = sent[0]!;
    expect(headers["x-api-key"]).toBe("test-key");
    expect(body.system).toBe("Be plain.");
    expect(body.messages[0]!.content).toContain('{"hello":1}');
    expect(body.messages[0]!.content).not.toContain("test-key");
    expect(body.tools).toBeUndefined();
    expect(body.output_config).toEqual({ format: { type: "json_schema", schema: { type: "object", additionalProperties: false } } });
  });
  it("turns size limits into words and closes every object, for the API's structured output", () => {
    const s = apiSchema({ type: "object", properties: { list: { type: "array", minItems: 1, maxItems: 3, items: { type: "string", maxLength: 30 } } }, required: ["list"] });
    expect(s).toEqual({ type: "object", additionalProperties: false, required: ["list"], properties: {
      list: { type: "array", minItems: 1, description: "Use at most 3 items.", items: { type: "string", description: "Use at most 30 characters." } },
    } });
  });
  it("fails loudly on a bad key, a limit or an empty answer, and never shows the key", async () => {
    const bad = askClaude({ ...ask, fetchImpl: fake(401, { error: { type: "authentication_error", message: "invalid x-api-key test-key" } }) });
    await expect(bad).rejects.toThrow("Claude API 401 authentication_error");
    await expect(askClaude({ ...ask, fetchImpl: fake(401, { error: { message: "test-key" } }) })).rejects.not.toThrow("test-key");
    await expect(askClaude({ ...ask, fetchImpl: fake(429, { error: { type: "rate_limit_error", message: "slow down" } }) })).rejects.toThrow("rate limit");
    await expect(askClaude({ ...ask, fetchImpl: fake(400, { error: { type: "invalid_request_error", message: "Your credit balance is too low" } }) })).rejects.toThrow("quota");
    await expect(askClaude({ ...ask, fetchImpl: fake(200, { content: [{ type: "text", text: "I cannot" }], stop_reason: "refusal" }) })).rejects.toThrow("no usable answer");
    await expect(askClaude({ ...ask, web: true, fetchImpl: fake(200, {}) })).rejects.toThrow("not available");
  });
  it("streams when the page wants stages: 1 when sent, 2 at the first words, never back", async () => {
    const sse = (events: unknown[]) => events.map((e) => `event: x\ndata: ${JSON.stringify(e)}\n\n`).join("");
    const body = sse([{ type: "message_start" }, { type: "content_block_delta", delta: { type: "text_delta", text: '{"ok":' } },
      { type: "content_block_delta", delta: { type: "text_delta", text: "true}" } }, { type: "message_delta", delta: { stop_reason: "end_turn" } }]);
    const sent: Sent[] = [];
    const streamFetch = (async (_url: string, init: RequestInit) => {
      sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      // Split in the middle of a line, as the network does.
      return new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); c.enqueue(e.encode(body.slice(0, 50))); c.enqueue(e.encode(body.slice(50))); c.close(); } }), { status: 200 });
    }) as unknown as typeof fetch;
    const stages: number[] = [];
    const r = await askClaude<{ ok: boolean }>({ ...ask, fetchImpl: streamFetch, onStage: (n) => stages.push(n) });
    expect(r).toEqual({ ok: true });
    expect(stages).toEqual([1, 2]);
    expect(sent[0]!.body.stream).toBe(true);
    const failing = (async () => new Response(sse([{ type: "error", error: { type: "overloaded_error", message: "busy" } }]), { status: 200 })) as unknown as typeof fetch;
    await expect(askClaude({ ...ask, fetchImpl: failing, onStage: () => {} })).rejects.toThrow("overloaded_error");
  });
});
