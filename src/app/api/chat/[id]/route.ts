import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireUser, route } from "@/lib/api";

const c = schema.conversations;

async function own(id: string, userId: string) {
  const conv = await db.query.conversations.findFirst({ where: and(eq(c.id, id), eq(c.userId, userId)) });
  if (!conv) throw new ApiError(404, "NOT_FOUND");
  return conv;
}

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const conv = await own(params.id, user.id);
  const messages = await db
    .select({ id: schema.messages.id, role: schema.messages.role, content: schema.messages.content, createdAt: schema.messages.createdAt })
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, conv.id))
    .orderBy(asc(schema.messages.createdAt));
  return ok({ conversation: conv, messages });
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  await own(params.id, user.id);
  const { title } = await parseBody(req, z.object({ title: z.string().trim().min(1).max(120) }));
  await db.update(c).set({ title }).where(eq(c.id, params.id));
  return ok({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  await own(params.id, user.id);
  await db.delete(c).where(eq(c.id, params.id));
  return ok({ ok: true });
});
