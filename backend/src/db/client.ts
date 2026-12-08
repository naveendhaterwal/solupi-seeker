import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../config/env.js';
import * as schema from './schema.js';

// Neon accepts plain TCP Postgres connections (sslmode=require in the URL).
export const pool = new Pool({ connectionString: env.DATABASE_URL, max: 10 });
pool.on('error', (err) => {
  console.error('[DB] Unexpected error on idle client', err.message);
});
export const db = drizzle(pool, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
