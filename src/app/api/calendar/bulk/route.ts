import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { CalendarInput, reminderAt } from "@/lib/calendar";
import { resolveScope } from "@/lib/scope";

const Body = z.object({
  items: z.array(CalendarInput).min(1).max(60),
  scope: z.enum(["personal", "team"]).default("personal"),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "calendar");
  const body = await parseBody(req, Body);
  const { teamId, canEdit } = await resolveScope(user.id, body.scope);
  if (!canEdit) throw new ApiError(403, "FORBIDDEN", "Viewers cannot edit");
  const rows = body.items.map((i) => {
    const date = new Date(i.date);
    return {
      userId: user.id,
      teamId,
      title: i.title,
      description: i.description ?? null,
      platform: i.platform,
      format: i.format,
      date,
      status: i.status,
      reminderAt: reminderAt(date, i.reminder),
    };
  });
  const items = await db.insert(schema.calendarItems).values(rows).returning({ id: schema.calendarItems.id });
  return ok({ created: items.length }, { status: 201 });
});
