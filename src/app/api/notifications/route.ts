import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ok, parseBody, requireUser, route } from "@/lib/api";
import { listNotifications, processDueReminders } from "@/lib/notify";

export const GET = route(async () => {
  const user = await requireUser();
  await processDueReminders(user.id);
  return ok(await listNotifications(user.id));
});

const Body = z.object({ ids: z.array(z.string().uuid()).max(100).optional(), all: z.boolean().optional() });

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseBody(req, Body);
  const n = schema.notifications;
  const where = body.all
    ? eq(n.userId, user.id)
    : and(eq(n.userId, user.id), inArray(n.id, body.ids?.length ? body.ids : ["00000000-0000-0000-0000-000000000000"]));
  await db.update(n).set({ read: true }).where(where);
  return ok({ ok: true });
});
