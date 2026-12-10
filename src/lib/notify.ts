import "server-only";
import { and, desc, eq, isNotNull, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { nt } from "./notifyText";
import { safeSend, webAppUrl } from "./telegram/api";
import { escapeHtml } from "./telegram/format";

const FORMAT_LABEL: Record<string, string> = {
  reels: "Reels", post: "Post", story: "Story", carousel: "Carousel", short: "Shorts", video: "Video", live: "Live",
};

/**
 * Turns due calendar reminders into in-app notifications and Telegram messages.
 * Scoped to one user, or all users when userId is omitted (cron / background loop).
 */
export async function processDueReminders(userId?: string) {
  const now = new Date();
  const conds = [
    isNotNull(schema.calendarItems.reminderAt),
    lte(schema.calendarItems.reminderAt, now),
    eq(schema.calendarItems.reminded, false),
  ];
  if (userId) conds.push(eq(schema.calendarItems.userId, userId));
  const due = await db
    .select({ item: schema.calendarItems, user: schema.users })
    .from(schema.calendarItems)
    .innerJoin(schema.users, eq(schema.calendarItems.userId, schema.users.id))
    .where(and(...conds))
    .limit(200);
  let sent = 0;
  for (const { item, user } of due) {
    // Mark first so concurrent workers don't double-notify.
    const updated = await db
      .update(schema.calendarItems)
      .set({ reminded: true })
      .where(and(eq(schema.calendarItems.id, item.id), eq(schema.calendarItems.reminded, false)))
      .returning({ id: schema.calendarItems.id });
    if (!updated.length) continue;
    const day = item.date.toISOString().slice(0, 10);
    const body = `${item.platform} / ${FORMAT_LABEL[item.format] ?? item.format}`;
    await db.insert(schema.notifications).values({
      userId: item.userId,
      title: `⏰ ${item.title}`,
      body,
      link: `/calendar?date=${day}`,
    });
    if (user.botReminders && !user.botBlocked) {
      // Time is shown in Tashkent time by default; users see exact local time in the app.
      const when = new Intl.DateTimeFormat("en-GB", { timeZone: process.env.APP_TIMEZONE ?? "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(item.date);
      const ok = await safeSend(user.telegramId, {
        text: `${nt(user.locale, "reminderTitle")}: <b>${escapeHtml(item.title)}</b>\n${escapeHtml(body)} — ${when}${item.description ? `\n\n${escapeHtml(item.description.slice(0, 600))}` : ""}`,
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: [[{ text: nt(user.locale, "openCalendar"), web_app: { url: webAppUrl(`/calendar?date=${day}`) } }]] },
      });
      if (ok) sent++;
    }
  }
  return { processed: due.length, sent };
}

export async function listNotifications(userId: string) {
  const items = await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, userId))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(30);
  return { items, unread: items.filter((n) => !n.read).length };
}
