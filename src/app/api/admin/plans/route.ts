import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { ok, requireAdmin, route } from "@/lib/api";

export const GET = route(async () => {
  await requireAdmin();
  return ok({ items: await db.select().from(schema.plans).orderBy(asc(schema.plans.sortOrder)) });
});
