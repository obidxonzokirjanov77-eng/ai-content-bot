import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError } from "./api";
import { getUserTeam } from "./auth";
import { botLink, ensureBotUsername } from "./telegram/api";

export async function getTeamView(userId: string) {
  await ensureBotUsername();
  const membership = await db.query.teamMembers.findFirst({ where: eq(schema.teamMembers.userId, userId) });
  if (!membership) return { team: null };
  const t = await db.query.teams.findFirst({
    where: eq(schema.teams.id, membership.teamId),
    with: {
      members: { with: { user: { columns: { id: true, name: true, username: true, photoUrl: true } } } },
      invites: true,
      owner: { with: { plan: true } },
    },
  });
  if (!t) return { team: null };
  const isOwner = membership.role === "OWNER";
  return {
    team: {
      id: t.id,
      name: t.name,
      myRole: membership.role,
      maxMembers: t.owner.plan.maxTeamMembers,
      members: t.members
        .map((m) => ({ id: m.id, userId: m.userId, name: m.user.name, username: m.user.username, photoUrl: m.user.photoUrl, role: m.role }))
        .sort((a, b) => (a.role === "OWNER" ? -1 : b.role === "OWNER" ? 1 : a.name.localeCompare(b.name))),
      invites: isOwner
        ? t.invites
            .filter((i) => !i.revoked)
            .map((i) => ({ id: i.id, code: i.code, role: i.role, uses: i.uses, link: botLink(`team_${i.code}`) }))
        : [],
    },
  };
}

export async function createInvite(ownerId: string, role: "EDITOR" | "VIEWER") {
  await ensureBotUsername();
  const t = await getUserTeam(ownerId);
  if (!t || t.role !== "OWNER") throw new ApiError(403, "FORBIDDEN", "Only the team owner can invite");
  const code = randomBytes(9).toString("base64url");
  const [invite] = await db.insert(schema.teamInvites).values({ teamId: t.team.id, code, role, createdById: ownerId }).returning();
  return { ...invite, link: botLink(`team_${code}`) };
}

export async function findInvite(code: string) {
  if (!/^[\w-]{6,40}$/.test(code)) return null;
  const inv = await db.query.teamInvites.findFirst({
    where: and(eq(schema.teamInvites.code, code), eq(schema.teamInvites.revoked, false)),
    with: { team: { with: { owner: { with: { plan: true } } } } },
  });
  return inv ?? null;
}

/** Joins a team by invite code. Throws ApiError codes: NOT_FOUND, CONFLICT (already in team / full). */
export async function joinTeam(userId: string, code: string) {
  const inv = await findInvite(code);
  if (!inv) throw new ApiError(404, "NOT_FOUND", "Invite not found");
  if (await getUserTeam(userId)) throw new ApiError(409, "CONFLICT", "already_in_team");
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.teamMembers)
    .where(and(eq(schema.teamMembers.teamId, inv.teamId), ne(schema.teamMembers.role, "OWNER")));
  if (Number(n) >= inv.team.owner.plan.maxTeamMembers) throw new ApiError(409, "CONFLICT", "team_full");
  await db.transaction(async (tx) => {
    await tx.insert(schema.teamMembers).values({ teamId: inv.teamId, userId, role: inv.role });
    await tx.update(schema.teamInvites).set({ uses: inv.uses + 1 }).where(eq(schema.teamInvites.id, inv.id));
  });
  return inv.team;
}
