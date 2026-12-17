import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { seoTeamSql?: postgres.Sql };

/** One pool per process. In dev, Next reloads modules, so the pool hangs off globalThis. */
export const sql = globalForDb.seoTeamSql ?? postgres(process.env.DATABASE_URL ?? "postgres://invalid", { max: Number(process.env.DB_POOL ?? 5), onnotice: () => {} });
if (process.env.NODE_ENV !== "production") globalForDb.seoTeamSql = sql;

export const db = drizzle(sql, { schema });
export type Db = typeof db;
export { schema };
