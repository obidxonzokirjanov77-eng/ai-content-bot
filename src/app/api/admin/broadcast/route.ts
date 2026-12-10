import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { ok, parseBody, rateLimit, requireAdmin, route } from "@/lib/api";
import { safeSend, webAppUrl } from "@/lib/telegram/api";
import { escapeHtml } from "@/lib/telegram/format";

const Body = z.object({
  text: z.string().trim().min(1).max(3500),
  audience: z.enum(["all", "FREE", "PRO", "BUSINESS"]).default("all"),
  withButton: z.boolean().default(true),
});

/** Sends a message to users via the bot (≈25 msg/s to stay under Telegram limits). Runs after the response. */
export const POST = route(async (req) => {
  rateLimit(req, "broadcast", 3, 60 * 60 * 1000);
  const admin = await requireAdmin();
  const b = await parseBody(req, Body);
  const conds = [eq(schema.users.botBlocked, false), eq(schema.users.status, "ACTIVE")];
  const rows = await db
    .select({ telegramId: schema.users.telegramId, plan: schema.plans.code })
    .from(schema.users)
    .innerJoin(schema.plans, eq(schema.users.planId, schema.plans.id))
    .where(and(...conds));
  const targets = rows.filter((r) => b.audience === "all" || r.plan === b.audience);
  after(async () => {
    let sent = 0;
    for (const t of targets) {
      const okSend = await safeSend(t.telegramId, {
        text: escapeHtml(b.text),
        parse_mode: "HTML",
        ...(b.withButton ? { reply_markup: { inline_keyboard: [[{ text: "📱 AI CONTENT", web_app: { url: webAppUrl("/") } }]] } } : {}),
      });
      if (okSend) sent++;
      await new Promise((r) => setTimeout(r, 40));
    }
    await db.insert(schema.notifications).values({ userId: admin.id, title: "📣 Broadcast", body: `${sent} / ${targets.length}` });
  });
  return ok({ queued: targets.length });
});
