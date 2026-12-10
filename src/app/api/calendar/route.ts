import { and, asc, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { CalendarInput, reminderAt } from "@/lib/calendar";
import { resolveScope, scopeWhere } from "@/lib/scope";

const c = schema.calendarItems;

export const GET = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "calendar");
  const sp = req.nextUrl.searchParams;
  const from = new Date(sp.get("from") ?? "");
  const to = new Date(sp.get("to") ?? "");
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) {
    throw new ApiError(422, "VALIDATION", "from/to must be valid ISO dates");
  }
  if (to.getTime() - from.getTime() > 120 * 86400_000) throw new ApiError(422, "VALIDATION", "Range too large");
  const { teamId, canEdit } = await resolveScope(user.id, sp.get("scope"));
  const items = await db
    .select()
    .from(c)
    .where(and(scopeWhere(c, user.id, teamId), gte(c.date, from), lt(c.date, to)))
    .orderBy(asc(c.date))
    .limit(1000);
  return ok({ items, canEdit });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "calendar");
  const body = await parseBody(req, CalendarInput.extend({ scope: z.enum(["personal", "team"]).default("personal") }));
  const { teamId, canEdit } = await resolveScope(user.id, body.scope);
  if (!canEdit) throw new ApiError(403, "FORBIDDEN", "Viewers cannot edit");
  const date = new Date(body.date);
  const [item] = await db
    .insert(c)
    .values({
      userId: user.id,
      teamId,
      title: body.title,
      description: body.description ?? null,
      platform: body.platform,
      format: body.format,
      date,
      status: body.status,
      reminderAt: reminderAt(date, body.reminder),
    })
    .returning();
  return ok({ item }, { status: 201 });
});
