import "server-only";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { db, schema } from "@/db";
import { config } from "./config";
import { DEFAULT_PLANS } from "./plans";
import { rememberBotUsername } from "./telegram/api";
import { setupTelegramBot } from "./telegram/setup";

const BOT_SETUP_KEY = "_botSetup";
// Bump when setupTelegramBot changes (commands, descriptions…) so every deploy re-registers once.
const BOT_SETUP_VERSION = 2;
const MIGRATION_LOCK = 72_727_001;

/**
 * Runs on server start (each cold start on serverless) so a fresh deploy needs no manual commands:
 * 1) applies SQL migrations, 2) creates the default plans if missing, 3) registers the bot with Telegram.
 * Each step can be disabled: AUTO_MIGRATE=false, AUTO_BOT_SETUP=false.
 */
export async function bootstrap() {
  if (process.env.AUTO_MIGRATE !== "false") await runMigrations();

  const inserted = await db
    .insert(schema.plans)
    .values(DEFAULT_PLANS.map((p) => ({ ...p, features: [...p.features] })))
    .onConflictDoNothing({ target: schema.plans.code })
    .returning({ code: schema.plans.code });
  if (inserted.length) console.log(`✓ plans created: ${inserted.map((p) => p.code).join(", ")}`);

  const t = config.telegram;
  if (process.env.AUTO_BOT_SETUP !== "false" && t.botToken && config.appUrl.startsWith("https://")) {
    await setupBotOnce();
  } else if (!t.botToken) {
    console.warn("! TELEGRAM_BOT_TOKEN is not set — the bot is not connected");
  } else if (!config.appUrl.startsWith("https://")) {
    console.warn("! APP_URL must be an https:// address for Telegram — bot setup skipped");
  }
}

/**
 * Migrations run on a direct (non-pooled) connection under an advisory lock, so several
 * instances starting at once (serverless cold starts) can't apply the same migration twice.
 */
async function runMigrations() {
  const folder = path.join(process.cwd(), "drizzle");
  if (!existsSync(folder)) {
    console.warn("! drizzle/ folder not found — skipping migrations");
    return;
  }
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = new Client({
    connectionString: url,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    await migrate(drizzle(client), { migrationsFolder: folder });
    console.log("✓ database migrations applied");
  } finally {
    await client.query("select pg_advisory_unlock($1)", [MIGRATION_LOCK]).catch(() => {});
    await client.end().catch(() => {});
  }
}

/** Registers the bot only when the address, token or setup version changed since the last run. */
async function setupBotOnce() {
  const t = config.telegram;
  const fingerprint = createHash("sha256")
    .update(`${BOT_SETUP_VERSION}|${config.appUrl}|${t.botToken}|${t.webhookSecret}`)
    .digest("hex");
  const [row] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.key, BOT_SETUP_KEY));
  const saved = row?.value as { fingerprint?: string; username?: string } | undefined;
  if (saved?.fingerprint === fingerprint && saved.username) {
    rememberBotUsername(saved.username);
    return;
  }
  const r = await setupTelegramBot({ token: t.botToken, apiBase: t.apiBase, appUrl: config.appUrl, secret: t.webhookSecret });
  rememberBotUsername(r.username);
  if (r.ok && r.username) {
    const value = { fingerprint, username: r.username, at: new Date().toISOString() };
    await db
      .insert(schema.platformSettings)
      .values({ key: BOT_SETUP_KEY, value })
      .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value } });
  }
}
