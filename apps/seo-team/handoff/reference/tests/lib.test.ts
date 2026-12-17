import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { askClaude } from "../lib/ask-claude";
import { unknownNumbers } from "../lib/check-numbers";
import { averagePosition, periods, toPoints } from "../lib/periods";
import { averageRank, countTones, gridPoints, rankLabel } from "../lib/rank-grid";
import { stepSpring } from "../lib/spring";
import { clientStatus, isWholeDomain } from "../lib/status";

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
  const fake = (name: string, js: string) => { const f = join(dir, name); writeFileSync(f, `#!${process.execPath}\n${js}`); chmodSync(f, 0o755); return f; };
  writeFileSync(join(dir, "s.json"), '{"type":"object"}');
  const ask = { systemFile: "/x.md", schemaFile: join(dir, "s.json"), data: { hello: 1 } };
  process.env.CLAUDE_CODE_OAUTH_TOKEN = "test-token";
  process.env.GOOGLE_REFRESH_TOKEN = "secret";

  it("sends the data, hides other secrets and never uses bare mode", async () => {
    const bin = fake("ok", `let i="";process.stdin.on("data",d=>i+=d).on("end",()=>console.log(JSON.stringify({structured_output:{got:JSON.parse(i),args:process.argv.slice(2),env:Object.keys(process.env)}})))`);
    const r = await askClaude<{ got: unknown; args: string[]; env: string[] }>({ ...ask, bin });
    expect(r.got).toEqual({ hello: 1 });
    expect(r.env).not.toContain("GOOGLE_REFRESH_TOKEN");
    expect(r.args).not.toContain("--bare");
    expect(r.args[r.args.indexOf("--tools") + 1]).toBe("");
  });
  it("fails loudly on a bad login or an empty answer", async () => {
    await expect(askClaude({ ...ask, bin: fake("bad", `console.log("Invalid token");process.exit(1)`) })).rejects.toThrow("Invalid token");
    await expect(askClaude({ ...ask, bin: fake("none", `console.log(JSON.stringify({result:"I cannot"}))`) })).rejects.toThrow("no usable answer");
  });
});
