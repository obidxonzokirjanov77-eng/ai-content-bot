import "server-only";
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError } from "../api";
import { getUserByTelegramId } from "../auth";
import { config } from "../config";
import { ownerPlan, planByCode } from "../planRows";
import type { TgUser } from "./initData";

const LOCALES = ["uz", "ru", "en"];

export function localeFromTelegram(code?: string) {
  const c = (code ?? "").slice(0, 2).toLowerCase();
  return LOCALES.includes(c) ? c : "uz";
}

/** Creates or refreshes the app user for a Telegram account. */
export async function upsertTelegramUser(tu: TgUser) {
  const name = [tu.first_name, tu.last_name].filter(Boolean).join(" ").trim().slice(0, 80) || tu.username || `User ${tu.id}`;
  const isAdmin = config.telegram.adminIds.includes(tu.id);
  const existing = await db.query.users.findFirst({ where: eq(schema.users.telegramId, tu.id) });
  if (existing) {
    const promote = isAdmin && existing.role !== "ADMIN";
    const owner = promote ? await ownerPlan() : undefined;
    const [u] = await db
      .update(schema.users)
      .set({
        name,
        username: tu.username ?? null,
        photoUrl: tu.photo_url ?? existing.photoUrl,
        languageCode: tu.language_code ?? existing.languageCode,
        isPremium: !!tu.is_premium,
        lastLoginAt: new Date(),
        ...(promote ? { role: "ADMIN" as const } : {}),
        ...(owner ? { planId: owner.id, planExpiresAt: null } : {}),
      })
      .where(eq(schema.users.id, existing.id))
      .returning();
    return { user: u, created: false };
  }
  const free = await planByCode("FREE");
  if (!free) throw new ApiError(500, "INTERNAL", "Plans are not seeded. Run `npm run db:seed`.");
  const locale = localeFromTelegram(tu.language_code);
  // No ADMIN_TELEGRAM_IDS configured: the very first account (the bot owner pressing /start) becomes admin.
  let firstAdmin = false;
  if (!config.telegram.adminIds.length) {
    const [{ n }] = await db.select({ n: count() }).from(schema.users).where(eq(schema.users.role, "ADMIN"));
    firstAdmin = Number(n) === 0;
  }
  const admin = isAdmin || firstAdmin;
  // Admins (the owner) get the top plan for free and without an end date, to test everything.
  const plan = (admin ? await ownerPlan() : undefined) ?? free;
  const [u] = await db
    .insert(schema.users)
    .values({
      telegramId: tu.id,
      username: tu.username ?? null,
      name,
      photoUrl: tu.photo_url ?? null,
      languageCode: tu.language_code ?? null,
      isPremium: !!tu.is_premium,
      role: admin ? "ADMIN" : "USER",
      planId: plan.id,
      locale,
      outputLanguage: locale,
      lastLoginAt: new Date(),
    })
    .onConflictDoNothing({ target: schema.users.telegramId })
    .returning();
  if (!u) {
    // concurrent first login (bot /start + Mini App at the same time)
    const again = await db.query.users.findFirst({ where: eq(schema.users.telegramId, tu.id) });
    return { user: again!, created: false };
  }
  return { user: u, created: true };
}

const LOGIN_TOUCH_MS = 10 * 60_000;

/**
 * Bot hot path: the user row is already loaded, so write only when the Telegram profile changed
 * (or "last seen" is older than 10 minutes) instead of on every message.
 */
export async function refreshTelegramProfile<
  U extends { id: string; name: string; username: string | null; languageCode: string | null; isPremium: boolean; role: string; lastLoginAt: Date | null },
>(user: U, tu: TgUser): Promise<U | null> {
  const name = [tu.first_name, tu.last_name].filter(Boolean).join(" ").trim().slice(0, 80) || tu.username || `User ${tu.id}`;
  const patch: Partial<typeof schema.users.$inferInsert> = {};
  if (name !== user.name) patch.name = name;
  if ((tu.username ?? null) !== user.username) patch.username = tu.username ?? null;
  if (tu.language_code && tu.language_code !== user.languageCode) patch.languageCode = tu.language_code;
  if (!!tu.is_premium !== user.isPremium) patch.isPremium = !!tu.is_premium;
  const promote = config.telegram.adminIds.includes(tu.id) && user.role !== "ADMIN";
  const stale = !user.lastLoginAt || Date.now() - user.lastLoginAt.getTime() > LOGIN_TOUCH_MS;
  if (!Object.keys(patch).length && !promote && !stale) return user;
  if (promote) {
    // Rare: reuse the full path (role + owner plan), then reload with the new plan.
    await upsertTelegramUser(tu);
    return (await getUserByTelegramId(tu.id)) as U | null;
  }
  patch.lastLoginAt = new Date();
  await db.update(schema.users).set(patch).where(eq(schema.users.id, user.id));
  return { ...user, ...patch };
}
