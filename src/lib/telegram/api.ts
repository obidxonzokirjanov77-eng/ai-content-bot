import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { config } from "../config";

export class TelegramError extends Error {
  constructor(
    public code: number,
    public description: string,
  ) {
    super(`Telegram API ${code}: ${description}`);
  }
}

/** Calls a Bot API method. Throws TelegramError on API errors. */
export async function tg<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  if (!config.telegram.botToken) throw new TelegramError(0, "TELEGRAM_BOT_TOKEN is not set");
  const res = await fetch(`${config.telegram.apiBase}/bot${config.telegram.botToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; error_code?: number; description?: string };
  if (!j.ok) throw new TelegramError(j.error_code ?? res.status, j.description ?? "unknown error");
  return j.result as T;
}

/** Uploads a text file as a document (multipart). */
export async function tgSendDocument(chatId: number, filename: string, content: string, caption?: string) {
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("document", new Blob([content], { type: "text/plain" }), filename);
  if (caption) form.append("caption", caption);
  const res = await fetch(`${config.telegram.apiBase}/bot${config.telegram.botToken}/sendDocument`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error_code?: number; description?: string };
  if (!j.ok) throw new TelegramError(j.error_code ?? res.status, j.description ?? "unknown error");
}

/**
 * Sends a message to a user; marks the user as having blocked the bot on 403 instead of throwing.
 * Returns false if delivery was impossible.
 */
export async function safeSend(chatId: number, params: Record<string, unknown>) {
  try {
    await tg("sendMessage", { chat_id: chatId, ...params });
    return true;
  } catch (e) {
    if (e instanceof TelegramError && e.code === 403) {
      await db.update(schema.users).set({ botBlocked: true }).where(eq(schema.users.telegramId, chatId));
      return false;
    }
    console.error("[telegram] send failed", (e as Error).message);
    return false;
  }
}

export function webAppUrl(path = "/") {
  return `${config.appUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

const g = globalThis as unknown as { __aicBotUsername?: string };

/** Bot username: TELEGRAM_BOT_USERNAME, or learned from getMe (cached for the process). */
export function botUsername() {
  return config.telegram.botUsername || g.__aicBotUsername || "";
}

export async function ensureBotUsername() {
  if (botUsername() || !config.telegram.botToken) return botUsername();
  try {
    const me = await tg<{ username?: string }>("getMe");
    if (me.username) g.__aicBotUsername = me.username;
  } catch {}
  return botUsername();
}

export function rememberBotUsername(u?: string) {
  if (u) g.__aicBotUsername = u;
}

export function botLink(start?: string) {
  const u = botUsername();
  if (!u) return "";
  return start ? `https://t.me/${u}?start=${encodeURIComponent(start)}` : `https://t.me/${u}`;
}
