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

let lastOpportunisticRun = 0;

/**
 * On serverless hosts there is no background loop, so due reminders are also sent while
 * handling ordinary traffic (bot updates, Mini App opens), at most once a minute per instance.
 * Delivery stays exactly-once thanks to the atomic `reminded` flag above.
 */
export async function maybeProcessReminders() {
  if (!process.env.VERCEL && process.env.REMINDER_LOOP !== "off") return; // the 60 s loop covers it
  if (Date.now() - lastOpportunisticRun < 60_000) return;
  lastOpportunisticRun = Date.now();
  try {
    await processDueReminders();
  } catch (e) {
    console.error("[reminders]", e);
  }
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
