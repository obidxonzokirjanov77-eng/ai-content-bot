import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, schema } from "@/db";
import { config } from "./config";
import { DEFAULT_PLANS } from "./plans";
import { rememberBotUsername } from "./telegram/api";
import { setupTelegramBot } from "./telegram/setup";

/**
 * Runs once on server start so a fresh deploy needs no manual commands:
 * 1) applies SQL migrations, 2) creates the default plans if missing, 3) registers the bot with Telegram.
 * Each step can be disabled: AUTO_MIGRATE=false, AUTO_BOT_SETUP=false.
 */
export async function bootstrap() {
  if (process.env.AUTO_MIGRATE !== "false") {
    const folder = path.join(process.cwd(), "drizzle");
    if (existsSync(folder)) {
      await migrate(db, { migrationsFolder: folder });
      console.log("✓ database migrations applied");
    } else console.warn("! drizzle/ folder not found — skipping migrations");
  }

  const inserted = await db
    .insert(schema.plans)
    .values(DEFAULT_PLANS.map((p) => ({ ...p, features: [...p.features] })))
    .onConflictDoNothing({ target: schema.plans.code })
    .returning({ code: schema.plans.code });
  if (inserted.length) console.log(`✓ plans created: ${inserted.map((p) => p.code).join(", ")}`);

  const t = config.telegram;
  if (process.env.AUTO_BOT_SETUP !== "false" && t.botToken && config.appUrl.startsWith("https://")) {
    const r = await setupTelegramBot({ token: t.botToken, apiBase: t.apiBase, appUrl: config.appUrl, secret: t.webhookSecret });
    rememberBotUsername(r.username);
  } else if (!t.botToken) {
    console.warn("! TELEGRAM_BOT_TOKEN is not set — the bot is not connected");
  } else if (!config.appUrl.startsWith("https://")) {
    console.warn("! APP_URL must be an https:// address for Telegram — bot setup skipped");
  }
}
