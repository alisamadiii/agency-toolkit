import type { Db } from "@/db";
import { paidCalls } from "@/db/schema";

/**
 * DataForSEO, for AI answers and Backlinks (build spec 7d). Worker only: the login lives in the worker's variables.
 * DATAFORSEO_BASE points at the sandbox locally (free, sample data); production leaves it unset.
 */
export type DataForSeo = {
  base: string;
  sandbox: boolean;
  /** One task, live. Returns its first result and logs what it cost. */
  post<T>(db: Db, path: string, task: Record<string, unknown>, where: { clientId: string | null; task: string }): Promise<T>;
  balance(): Promise<number | null>;
};

const LIVE = "https://api.dataforseo.com/v3";
type Reply<T> = { status_code?: number; status_message?: string; cost?: number; tasks?: { status_code?: number; status_message?: string; cost?: number; result?: T[] | null }[] };

export function dataForSeoFromEnv(fetchImpl: typeof fetch = fetch): DataForSeo | null {
  const login = process.env.DATAFORSEO_LOGIN, password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) return null;
  const base = (process.env.DATAFORSEO_BASE || LIVE).replace(/\/+$/, "");
  const auth = `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`;
  const call = async <T>(path: string, init: RequestInit): Promise<Reply<T>> => {
    const res = await fetchImpl(`${base}/${path}`, { ...init, headers: { authorization: auth, "content-type": "application/json" }, signal: AbortSignal.timeout(120_000) });
    const body = (await res.json().catch(() => ({}))) as Reply<T>;
    // Never echo the login: only DataForSEO's own status words go into the error.
    if (!res.ok || body.status_code !== 20000) throw new Error(`DataForSEO ${body.status_code ?? res.status}: ${(body.status_message ?? res.statusText).slice(0, 200)}`);
    return body;
  };
  return {
    base, sandbox: base.includes("sandbox"),
    async post<T>(db: Db, path: string, task: Record<string, unknown>, where: { clientId: string | null; task: string }) {
      const body = await call<T>(path, { method: "POST", body: JSON.stringify([task]) });
      const t = body.tasks?.[0];
      await db.insert(paidCalls).values({ clientId: where.clientId, task: where.task, cost: String(t?.cost ?? body.cost ?? 0) }).catch(() => {});
      if (!t || t.status_code !== 20000) throw new Error(`DataForSEO task ${t?.status_code ?? "?"}: ${(t?.status_message ?? "no task").slice(0, 200)}`);
      return (t.result?.[0] ?? null) as T;
    },
    async balance() {
      const body = await call<{ money?: { balance?: number } }>("appendix/user_data", { method: "GET" });
      return body.tasks?.[0]?.result?.[0]?.money?.balance ?? null;
    },
  };
}
