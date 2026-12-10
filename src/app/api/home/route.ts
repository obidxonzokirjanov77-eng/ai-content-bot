import { and, asc, desc, eq, gte } from "drizzle-orm";
import { after } from "next/server";
import { db, schema } from "@/db";
import { ok, requireUser, route } from "@/lib/api";
import { hasFeature } from "@/lib/auth";
import { maybeProcessReminders } from "@/lib/notify";

/** Data for the Mini App home screen. */
export const GET = route(async () => {
  const user = await requireUser();
  after(maybeProcessReminders);
  const [recent, upcoming] = await Promise.all([
    db
      .select({ id: schema.generations.id, toolId: schema.generations.toolId, title: schema.generations.title, output: schema.generations.output, createdAt: schema.generations.createdAt, category: schema.generations.category, isFavorite: schema.generations.isFavorite })
      .from(schema.generations)
      .where(eq(schema.generations.userId, user.id))
      .orderBy(desc(schema.generations.createdAt))
      .limit(5),
    hasFeature(user, "calendar")
      ? db
          .select()
          .from(schema.calendarItems)
          .where(and(eq(schema.calendarItems.userId, user.id), gte(schema.calendarItems.date, new Date())))
          .orderBy(asc(schema.calendarItems.date))
          .limit(5)
      : Promise.resolve([]),
  ]);
  return ok({ recent: recent.map((r) => ({ ...r, output: r.output.slice(0, 400) })), upcoming });
});
