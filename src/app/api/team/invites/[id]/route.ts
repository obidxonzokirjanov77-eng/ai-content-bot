import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError, ok, requireUser, route } from "@/lib/api";
import { getUserTeam } from "@/lib/auth";

/** Owner revokes an invite link. */
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const inv = await db.query.teamInvites.findFirst({ where: eq(schema.teamInvites.id, params.id) });
  const t = await getUserTeam(user.id);
  if (!inv || !t || t.team.id !== inv.teamId || t.role !== "OWNER") throw new ApiError(404, "NOT_FOUND");
  await db.update(schema.teamInvites).set({ revoked: true }).where(eq(schema.teamInvites.id, inv.id));
  return ok({ ok: true });
});
