// Neon-compatible HTTP SQL endpoint (`POST /sql`) in front of our own Postgres.
// Same request and response shape as Neon's `https://api.<region>.neon.tech/sql`,
// so the iOS app and the skills keep sending one statement per HTTPS request.
//
// Auth is the Postgres login itself: the caller sends `Neon-Connection-String`
// and we log in with that user, password and database, so each role keeps its
// own grants (agency_ios stays read/write on its columns only). The host in the
// string is ignored: we only ever connect to SQL_PROXY_TARGET (or DATABASE_URL's
// host), never to a host the caller picks.
import type { IncomingMessage, ServerResponse } from 'node:http';

import pg from 'pg';

const MAX_BODY = 1_000_000;

// Neon returns dates and times as Postgres text, not ISO. Everything else uses
// pg's defaults, which already match Neon (int8 and numeric as strings, json parsed).
const RAW_TYPES = new Set([1082, 1083, 1114, 1184, 1266, 1182, 1183, 1115, 1185, 1270]);
const types = {
  getTypeParser(oid: number, format?: 'text' | 'binary') {
    if (RAW_TYPES.has(oid)) return (value: string) => value;
    return pg.types.getTypeParser(oid, format);
  },
};

const pools = new Map<string, pg.Pool>();

function target() {
  const raw = process.env.SQL_PROXY_TARGET ?? process.env.DATABASE_URL;
  if (!raw) throw new Error('SQL_PROXY_TARGET is not set');
  const url = new URL(raw);
  return { host: url.hostname, port: Number(url.port || 5432) };
}

function poolFor(connectionString: string) {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return null;
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) return null;
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!user || !password || !database) return null;

  const key = `${user}\u0000${password}\u0000${database}`;
  let pool = pools.get(key);
  if (!pool) {
    pool = new pg.Pool({
      ...target(),
      user,
      password,
      database,
      max: 3,
      idleTimeoutMillis: 60_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 20_000,
      types,
    });
    pool.on('error', () => pools.delete(key));
    pools.set(key, pool);
  }
  return { pool, key };
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('body too large');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function handleSql(req: IncomingMessage, res: ServerResponse) {
  const header = req.headers['neon-connection-string'];
  const found = typeof header === 'string' ? poolFor(header) : null;
  if (!found) return send(res, 401, { message: 'Missing or invalid Neon-Connection-String' });

  let body: { query?: unknown; params?: unknown };
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { message: 'Body must be JSON: { "query": string, "params": [] }' });
  }
  if (typeof body.query !== 'string' || !body.query.trim()) {
    return send(res, 400, { message: 'query is required' });
  }
  const params = Array.isArray(body.params) ? body.params : [];

  try {
    const result = await found.pool.query({ text: body.query, values: params });
    send(res, 200, {
      command: result.command,
      rowCount: result.rowCount,
      rows: result.rows,
      fields: result.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
      rowAsArray: false,
    });
  } catch (error) {
    const err = error as { message?: string; code?: string };
    if (err.code === '28P01' || err.code === '28000' || err.code === '3D000') {
      pools.get(found.key)?.end().catch(() => {});
      pools.delete(found.key);
      return send(res, 401, { message: 'password authentication failed', code: err.code });
    }
    send(res, 400, { message: err.message ?? 'query failed', code: err.code });
  }
}
