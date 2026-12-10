import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireUser, route } from "@/lib/api";
import { getUserTeam } from "@/lib/auth";

async function load(id: string, userId: string) {
  const m = await db.query.teamMembers.findFirst({ where: eq(schema.teamMembers.id, id) });
  const t = await getUserTeam(userId);
  if (!m || !t || t.team.id !== m.teamId) throw new ApiError(404, "NOT_FOUND");
  return { m, t };
}

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { m, t } = await load(params.id, user.id);
  if (t.role !== "OWNER" || m.role === "OWNER") throw new ApiError(403, "FORBIDDEN");
  const { role } = await parseBody(req, z.object({ role: z.enum(["EDITOR", "VIEWER"]) }));
  await db.update(schema.teamMembers).set({ role }).where(eq(schema.teamMembers.id, m.id));
  return ok({ ok: true });
});

/** Owner removes a member, or a member leaves (removing themselves). */
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const { m, t } = await load(params.id, user.id);
  const self = m.userId === user.id;
  if (m.role === "OWNER") throw new ApiError(409, "CONFLICT", "Owner cannot leave; delete the team instead");
  if (!self && t.role !== "OWNER") throw new ApiError(403, "FORBIDDEN");
  await db.delete(schema.teamMembers).where(eq(schema.teamMembers.id, m.id));
  return ok({ ok: true });
});
