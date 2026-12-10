import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { CalendarInput, reminderAt } from "@/lib/calendar";
import { assertAccess } from "@/lib/scope";

const c = schema.calendarItems;

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  requireFeature(user, "calendar");
  const row = await db.query.calendarItems.findFirst({ where: eq(c.id, params.id) });
  await assertAccess(row, user.id, true);
  const body = await parseBody(req, CalendarInput.partial());
  const patch: Partial<typeof c.$inferInsert> = {};
  if (body.title !== undefined) patch.title = body.title;
  if (body.description !== undefined) patch.description = body.description;
  if (body.platform !== undefined) patch.platform = body.platform;
  if (body.format !== undefined) patch.format = body.format;
  if (body.status !== undefined) patch.status = body.status;
  const date = body.date ? new Date(body.date) : row!.date;
  if (body.date) patch.date = date;
  if (body.reminder !== undefined || body.date) {
    const kind = body.reminder ?? (row!.reminderAt ? "keep" : "none");
    if (kind !== "keep") patch.reminderAt = reminderAt(date, kind as "none" | "at" | "1h" | "1d");
    else patch.reminderAt = new Date(date.getTime() - (row!.date.getTime() - row!.reminderAt!.getTime()));
    patch.reminded = false;
  }
  const [item] = await db.update(c).set(patch).where(eq(c.id, params.id)).returning();
  return ok({ item });
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const row = await db.query.calendarItems.findFirst({ where: eq(c.id, params.id) });
  await assertAccess(row, user.id, true);
  await db.delete(c).where(eq(c.id, params.id));
  return ok({ ok: true });
});
