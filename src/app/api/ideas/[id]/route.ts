import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { assertAccess } from "@/lib/scope";

const t = schema.savedIdeas;

const Patch = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().trim().min(1).max(20000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  requireFeature(user, "save");
  const row = await db.query.savedIdeas.findFirst({ where: eq(t.id, params.id) });
  await assertAccess(row, user.id, true);
  const body = await parseBody(req, Patch);
  if (body.tags) body.tags = [...new Set(body.tags.map((x) => x.toLowerCase()))];
  const [item] = await db.update(t).set(body).where(eq(t.id, params.id)).returning();
  return ok({ item });
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const row = await db.query.savedIdeas.findFirst({ where: eq(t.id, params.id) });
  await assertAccess(row, user.id, true);
  await db.delete(t).where(eq(t.id, params.id));
  return ok({ ok: true });
});
