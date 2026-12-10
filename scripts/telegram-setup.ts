/** Manual bot setup (the server also does this automatically on start). Usage: npm run bot:setup */
import { setupTelegramBot } from "../src/lib/telegram/setup";
import { loadEnv } from "./env";

loadEnv();

const appUrl = process.env.APP_URL ?? "";
if (!process.env.TELEGRAM_BOT_TOKEN || !appUrl.startsWith("https://")) {
  console.error("Set TELEGRAM_BOT_TOKEN and an https APP_URL in .env first.");
  process.exit(1);
}
setupTelegramBot({
  token: process.env.TELEGRAM_BOT_TOKEN,
  apiBase: process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org",
  appUrl,
  secret: process.env.TELEGRAM_WEBHOOK_SECRET ?? "",
}).then((r) => process.exit(r.ok ? 0 : 1));
