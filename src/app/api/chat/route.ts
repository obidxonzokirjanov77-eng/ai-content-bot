import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ok, parseBody, requireUser, route } from "@/lib/api";
import { nt } from "@/lib/notifyText";

const c = schema.conversations;

export const GET = route(async () => {
  const user = await requireUser();
  const items = await db
    .select({ id: c.id, title: c.title, updatedAt: c.updatedAt })
    .from(c)
    .where(eq(c.userId, user.id))
    .orderBy(desc(c.updatedAt))
    .limit(100);
  return ok({ items });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseBody(req, z.object({ title: z.string().trim().max(120).optional() }));
  const [item] = await db
    .insert(c)
    .values({ userId: user.id, title: body.title || nt(user.locale, "newChat") })
    .returning({ id: c.id, title: c.title, updatedAt: c.updatedAt });
  return ok({ item }, { status: 201 });
});
