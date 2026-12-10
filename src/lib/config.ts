import "server-only";
import { createHmac } from "node:crypto";

/** Central server-side configuration. Secrets never leave the server. */
export const config = {
  // APP_URL, or the domain Railway / Vercel gives the service
  appUrl: (
    process.env.APP_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "") ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    "http://localhost:3000"
  ).replace(/\/$/, ""),
  authSecret: process.env.AUTH_SECRET ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
    botUsername: (process.env.TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, ""),
    // Explicit secret, or one derived from the bot token (only the server and Telegram know it).
    webhookSecret:
      process.env.TELEGRAM_WEBHOOK_SECRET ||
      (process.env.TELEGRAM_BOT_TOKEN ? createHmac("sha256", process.env.TELEGRAM_BOT_TOKEN).update("aic-webhook").digest("hex").slice(0, 48) : ""),
    apiBase: (process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org").replace(/\/$/, ""),
    adminIds: (process.env.ADMIN_TELEGRAM_IDS ?? "")
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((x) => Number.isFinite(x) && x > 0),
    initDataMaxAgeSec: Number(process.env.TELEGRAM_INITDATA_MAX_AGE ?? 86400),
  },
  /** Browser login without Telegram — only for `npm run dev`. */
  devAuth: process.env.NODE_ENV === "development" && process.env.DEV_AUTH === "true",
  ai: {
    // Explicit AI_PROVIDER, otherwise picked from whichever API key is present.
    provider: ((process.env.AI_PROVIDER ||
      (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.GEMINI_API_KEY ? "gemini" : process.env.OPENAI_API_KEY ? "openai" : "anthropic")
    ).toLowerCase()) as "anthropic" | "openai" | "gemini",
    model: process.env.AI_MODEL ?? "",
    anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
    anthropicBaseUrl: (process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com").replace(/\/$/, ""),
    openaiKey: process.env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    geminiKey: process.env.GEMINI_API_KEY ?? "",
    geminiBaseUrl: (process.env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, ""),
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL ?? "whisper-1",
    // Functions may run 300s (Fluid compute); leave room for a backup model after a slow one.
    timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 150_000),
  },
  youtubeKey: process.env.YOUTUBE_API_KEY ?? "",
  youtubeBaseUrl: (process.env.YOUTUBE_BASE_URL ?? "https://www.googleapis.com/youtube/v3").replace(/\/$/, ""),
  googleTrendsRssUrl: process.env.GOOGLE_TRENDS_RSS_URL ?? "https://trends.google.com/trending/rss",
  billing: {
    // stars = Telegram Stars (XTR) invoices; manual = admin approves requests in the admin panel
    provider: (process.env.PAYMENT_PROVIDER ?? "stars").toLowerCase() as "stars" | "manual",
  },
};

/** Default model per provider. Anthropic has a known-good default; others must be set explicitly. */
export function resolveModel(override?: string | null): string {
  if (override) return override;
  if (config.ai.model) return config.ai.model;
  if (config.ai.provider === "anthropic") return "claude-sonnet-5-5";
  if (config.ai.provider === "gemini") return "gemini-3.8-flash";
  return "";
}
