import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

/**
 * pg treats sslmode=require as verify-full today and warns about it on every start.
 * Hosted Postgres (Neon, Supabase…) has valid certificates, so ask for verify-full explicitly.
 */
export function normalizePgUrl(url: string) {
  if (/uselibpqcompat=/i.test(url)) return url;
  return url.replace(/([?&])sslmode=(require|prefer|verify-ca)\b/i, "$1sslmode=verify-full");
}

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({
    connectionString: normalizePgUrl(url),
    // Serverless instances (Vercel) each hold their own pool, so keep it small there.
    max: Number(process.env.DB_POOL_MAX ?? (process.env.VERCEL ? 3 : 10)),
    idleTimeoutMillis: process.env.VERCEL ? 5_000 : 10_000,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
  // An idle connection closed by the server (e.g. serverless Postgres suspending) must not crash the process.
  pool.on("error", (e) => console.warn("[db] idle connection closed:", e.message));
  return pool;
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
