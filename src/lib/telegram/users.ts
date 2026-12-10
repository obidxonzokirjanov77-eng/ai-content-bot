import "server-only";
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError } from "../api";
import { config } from "../config";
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
    const [u] = await db
      .update(schema.users)
      .set({
        name,
        username: tu.username ?? null,
        photoUrl: tu.photo_url ?? existing.photoUrl,
        languageCode: tu.language_code ?? existing.languageCode,
        isPremium: !!tu.is_premium,
        lastLoginAt: new Date(),
        ...(isAdmin && existing.role !== "ADMIN" ? { role: "ADMIN" as const } : {}),
      })
      .where(eq(schema.users.id, existing.id))
      .returning();
    return { user: u, created: false };
  }
  const free = await db.query.plans.findFirst({ where: eq(schema.plans.code, "FREE") });
  if (!free) throw new ApiError(500, "INTERNAL", "Plans are not seeded. Run `npm run db:seed`.");
  const locale = localeFromTelegram(tu.language_code);
  // No ADMIN_TELEGRAM_IDS configured: the very first account (the bot owner pressing /start) becomes admin.
  let firstAdmin = false;
  if (!config.telegram.adminIds.length) {
    const [{ n }] = await db.select({ n: count() }).from(schema.users).where(eq(schema.users.role, "ADMIN"));
    firstAdmin = Number(n) === 0;
  }
  const [u] = await db
    .insert(schema.users)
    .values({
      telegramId: tu.id,
      username: tu.username ?? null,
      name,
      photoUrl: tu.photo_url ?? null,
      languageCode: tu.language_code ?? null,
      isPremium: !!tu.is_premium,
      role: isAdmin || firstAdmin ? "ADMIN" : "USER",
      planId: free.id,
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
