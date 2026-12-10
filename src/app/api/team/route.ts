import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { getUserTeam } from "@/lib/auth";
import { getTeamView } from "@/lib/team";

export const GET = route(async () => {
  const user = await requireUser();
  return ok(await getTeamView(user.id));
});

const Name = z.object({ name: z.string().trim().min(2).max(80) });

export const POST = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "team");
  const { name } = await parseBody(req, Name);
  if (await getUserTeam(user.id)) throw new ApiError(409, "CONFLICT", "You are already in a team");
  const team = await db.transaction(async (tx) => {
    const [t] = await tx.insert(schema.teams).values({ name, ownerId: user.id }).returning();
    await tx.insert(schema.teamMembers).values({ teamId: t.id, userId: user.id, role: "OWNER" });
    return t;
  });
  return ok({ team }, { status: 201 });
});

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const { name } = await parseBody(req, Name);
  const t = await getUserTeam(user.id);
  if (!t || t.role !== "OWNER") throw new ApiError(403, "FORBIDDEN");
  await db.update(schema.teams).set({ name }).where(eq(schema.teams.id, t.team.id));
  return ok({ ok: true });
});

export const DELETE = route(async () => {
  const user = await requireUser();
  const t = await getUserTeam(user.id);
  if (!t || t.role !== "OWNER") throw new ApiError(403, "FORBIDDEN");
  await db.delete(schema.teams).where(and(eq(schema.teams.id, t.team.id), eq(schema.teams.ownerId, user.id)));
  return ok({ ok: true });
});
