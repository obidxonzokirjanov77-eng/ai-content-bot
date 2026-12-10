/* Seeds the default plans (idempotent; existing plans keep admin edits).
   Admins are defined by ADMIN_TELEGRAM_IDS and get the ADMIN role on their first launch. */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { DEFAULT_PLANS } from "../src/lib/plans";
import { loadEnv } from "./env";

loadEnv();

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
  const db = drizzle(pool, { schema });
  for (const p of DEFAULT_PLANS) {
    const existing = await db.query.plans.findFirst({ where: eq(schema.plans.code, p.code) });
    if (existing) {
      console.log(`• plan ${p.code} exists — kept admin edits`);
      continue;
    }
    await db.insert(schema.plans).values({ ...p, features: [...p.features] });
    console.log(`✓ plan ${p.code} created`);
  }
  const admins = (process.env.ADMIN_TELEGRAM_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  for (const id of admins) {
    const res = await db.update(schema.users).set({ role: "ADMIN" }).where(eq(schema.users.telegramId, Number(id))).returning({ id: schema.users.id });
    if (res.length) console.log(`✓ ${id} promoted to ADMIN`);
  }
  if (!admins.length) console.log("• ADMIN_TELEGRAM_IDS is empty — set it so you can open the admin panel");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
