import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError, ok, rateLimit, requireUser, route } from "@/lib/api";
import { tg, tgSendDocument, TelegramError } from "@/lib/telegram/api";
import { escapeHtml, mdToTelegramHtml, splitMessage } from "@/lib/telegram/format";
import { toolName } from "@/lib/tools/names";
import { TOOL_MAP } from "@/lib/tools/meta";

/** Sends a result into the user's Telegram chat (text, or an .srt file for subtitles). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  rateLimit(req, "send-to-chat", 20, 60 * 1000);
  const user = await requireUser();
  const g = await db.query.generations.findFirst({ where: and(eq(schema.generations.id, params.id), eq(schema.generations.userId, user.id)) });
  if (!g) throw new ApiError(404, "NOT_FOUND");
  const name = toolName(g.toolId, user.locale as "uz" | "ru" | "en");
  try {
    if (g.toolId === "subtitles") {
      const file = `${g.title.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 40) || "subtitles"}.srt`;
      await tgSendDocument(user.telegramId, file, g.output, name);
    } else {
      let body = g.output;
      if (TOOL_MAP[g.toolId]?.output === "plan") {
        const plan = JSON.parse(g.output) as { summary: string; items: { date: string; time: string; platform: string; format: string; title: string; hook: string }[] };
        body = `${plan.summary}\n\n` + plan.items.map((i) => `- **${i.date} ${i.time}**, ${i.platform}/${i.format}: ${i.title}\n  ${i.hook}`).join("\n");
      }
      const html = `<b>${escapeHtml(name)}</b>: ${escapeHtml(g.title)}\n\n${mdToTelegramHtml(body)}`;
      for (const part of splitMessage(html, 3900)) {
        await tg("sendMessage", { chat_id: user.telegramId, text: part, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
      }
    }
  } catch (e) {
    if (e instanceof TelegramError && e.code === 403) throw new ApiError(409, "CONFLICT", "bot_blocked");
    throw new ApiError(502, "SOURCE_ERROR", "Telegram send failed");
  }
  return ok({ ok: true });
});
