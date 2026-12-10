import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

type PlanRow = typeof schema.plans.$inferSelect;

/** Plans change only from the admin panel, so a short in-memory cache saves a query on hot paths. */
let cache: { at: number; rows: PlanRow[] } | null = null;
const TTL = 60_000;

async function allPlans(): Promise<PlanRow[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.rows;
  const rows = await db.select().from(schema.plans).orderBy(desc(schema.plans.sortOrder));
  cache = { at: Date.now(), rows };
  return rows;
}

export function forgetPlans() {
  cache = null;
}

export async function planByCode(code: string): Promise<PlanRow | undefined> {
  const hit = (await allPlans()).find((p) => p.code === code);
  if (hit) return hit;
  // Not cached yet (e.g. just seeded): ask the database directly.
  return db.query.plans.findFirst({ where: eq(schema.plans.code, code) });
}

/**
 * The plan admins get for free, so the owner can test everything: Business, or the highest plan if it was renamed.
 */
export async function ownerPlan(): Promise<PlanRow | undefined> {
  return (await planByCode("BUSINESS")) ?? (await allPlans())[0];
}
