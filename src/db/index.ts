import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return new Pool({
    connectionString: url,
    // Serverless instances (Vercel) each hold their own pool, so keep it small there.
    max: Number(process.env.DB_POOL_MAX ?? (process.env.VERCEL ? 3 : 10)),
    idleTimeoutMillis: process.env.VERCEL ? 5_000 : 10_000,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
}

type Db = NodePgDatabase<typeof schema>;
let instance: Db | undefined;

/** Created on first use, so `next build` (which imports routes) works without DATABASE_URL. */
function getDb(): Db {
  if (!instance) {
    const pool = globalThis.__pgPool ?? createPool();
    // Reuse the pool across hot reloads in development.
    if (process.env.NODE_ENV !== "production") globalThis.__pgPool = pool;
    instance = drizzle(pool, { schema });
  }
  return instance;
}

export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});
export { schema };
