import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import * as schema from './schema';

// Self-hosted Postgres on Coolify (was Neon until 2026-12-21). Plain TCP driver.
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

export const db = drizzle({ client: pool, schema });
