import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { db, schema } from "@/db";
import { nt } from "./notifyText";
import type { Feature } from "./plans";
import { signSession, verifySession } from "./session";

export type CurrentUser = Awaited<ReturnType<typeof loadUser>> & {};

/** Issues a session token for the Mini App (sent back as `Authorization: Bearer <token>`). */
export async function issueToken(user: { id: string; sessionVersion: number; role: "USER" | "ADMIN" }) {
  return signSession({ sub: user.id, v: user.sessionVersion, role: user.role });
}

async function loadUser(id: string) {
  const user = await db.query.users.findFirst({
    where: eq(schema.users.id, id),
    with: { plan: true },
  });
  return user ?? null;
}

/** Lazily downgrades users whose paid plan has expired. */
async function enforceExpiry(user: NonNullable<Awaited<ReturnType<typeof loadUser>>>) {
  if (!user.planExpiresAt || user.planExpiresAt > new Date() || user.plan.code === "FREE") return user;
  const free = await db.query.plans.findFirst({ where: eq(schema.plans.code, "FREE") });
  if (!free) return user;
  await db.update(schema.users).set({ planId: free.id, planExpiresAt: null }).where(eq(schema.users.id, user.id));
  await db
    .update(schema.subscriptions)
    .set({ status: "EXPIRED" })
    .where(and(eq(schema.subscriptions.userId, user.id), eq(schema.subscriptions.status, "ACTIVE")));
  await db.insert(schema.notifications).values({
    userId: user.id,
    title: nt(user.locale, "planExpiredTitle"),
    body: nt(user.locale, "planExpiredBody", { plan: user.plan.name }),
    link: "/billing",
  });
  return { ...user, plan: free, planId: free.id, planExpiresAt: null };
}

/** Current user for this request (memoized per request). Auth = Bearer token issued from Telegram initData. */
export const getCurrentUser = cache(async () => {
  const h = await headers();
  const auth = h.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  const session = await verifySession(token);
  if (!session) return null;
  const user = await loadUser(session.sub);
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== session.v) return null;
  return enforceExpiry(user);
});

/** Loads a user (with plan, expiry enforced) by Telegram id — used by the bot. */
export async function getUserByTelegramId(telegramId: number) {
  const row = await db.query.users.findFirst({ where: eq(schema.users.telegramId, telegramId), columns: { id: true } });
  if (!row) return null;
  const user = await loadUser(row.id);
  return user ? enforceExpiry(user) : null;
}

export function hasFeature(user: { plan: { features: string[] } } | null, feature: Feature) {
  return !!user && user.plan.features.includes(feature);
}

export function isAdmin(user: { role: string } | null) {
  return !!user && user.role === "ADMIN";
}

/** Team the user belongs to (owned or member). One active team per user. */
export async function getUserTeam(userId: string) {
  const membership = await db.query.teamMembers.findFirst({
    where: eq(schema.teamMembers.userId, userId),
    with: { team: true },
  });
  if (!membership) return null;
  return { team: membership.team, role: membership.role };
}
