import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";

const g = schema.generations;

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const item = await db.query.generations.findFirst({ where: and(eq(g.id, params.id), eq(g.userId, user.id)) });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  return ok({ item });
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  requireFeature(user, "save");
  const body = await parseBody(req, z.object({ isFavorite: z.boolean() }));
  const [item] = await db
    .update(g)
    .set({ isFavorite: body.isFavorite })
    .where(and(eq(g.id, params.id), eq(g.userId, user.id)))
    .returning({ id: g.id, isFavorite: g.isFavorite });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  return ok({ item });
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const [item] = await db.delete(g).where(and(eq(g.id, params.id), eq(g.userId, user.id))).returning({ id: g.id });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  return ok({ ok: true });
});
