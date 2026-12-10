import "server-only";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { and, desc, eq, isNotNull, ne, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { db, normalizePgUrl, schema } from "@/db";
import { config } from "./config";
import { DEFAULT_PLANS } from "./plans";
import { rememberBotUsername } from "./telegram/api";
import { setupTelegramBot } from "./telegram/setup";

const BOT_SETUP_KEY = "_botSetup";
/** Marks a finished bootstrap, so later cold starts skip it with a single query. */
const BOOT_KEY = "_boot";
// Bump to force one full bootstrap on the next deploy.
const BOOT_VERSION = 3;
// Bump when setupTelegramBot changes (commands, descriptions…) so every deploy re-registers once.
const BOT_SETUP_VERSION = 2;
const MIGRATION_LOCK = 72_727_001;

/**
 * Runs on server start (each cold start on serverless) so a fresh deploy needs no manual commands:
 * 1) applies SQL migrations, 2) creates the default plans if missing, 3) registers the bot with Telegram.
 * Each step can be disabled: AUTO_MIGRATE=false, AUTO_BOT_SETUP=false.
 */
export async function bootstrap() {
  // Fast path (every warm deploy): nothing changed since the last full run → one query, no lock, no DDL.
  const { fingerprint, parts } = bootFingerprint();
  const mark = await readBootMark();
  if (mark?.fingerprint === fingerprint) {
    rememberBotUsername(mark.username);
    return;
  }
  if (mark) {
    const changed = Object.keys(parts).filter((k) => mark.parts?.[k] !== parts[k]);
    console.log(`bootstrap: full run, changed: ${changed.join(", ") || "unknown"}`);
  }
  const done = await fullBootstrap();
  if (done.botReady) {
    if (!mark?.ownerPlanGiven) await giveAdminsOwnerPlan();
    await writeBootMark({ fingerprint, parts, username: done.username, ownerPlanGiven: true, at: new Date().toISOString() });
  }
}

type BootMark = { fingerprint?: string; parts?: Record<string, string>; username?: string; ownerPlanGiven?: boolean; at?: string };

async function readBootMark(): Promise<BootMark | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const [row] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.key, BOOT_KEY));
      return (row?.value as BootMark) ?? null;
    } catch (e) {
      // Drizzle wraps the driver error: the Postgres code is on `cause`.
      const err = e as { code?: string; cause?: { code?: string; message?: string } };
      const code = err.cause?.code ?? err.code;
      // 42P01: fresh database, the table doesn't exist yet. Anything else may be the database waking up: retry.
      if (code === "42P01" || attempt >= 3) {
        console.log(`bootstrap: no mark (${code ?? "error"}): ${(err.cause?.message ?? (e as Error).message).slice(0, 160)}`);
        return null;
      }
      await new Promise((r) => setTimeout(r, attempt * 400));
    }
  }
}

async function writeBootMark(value: BootMark) {
  await db
    .insert(schema.platformSettings)
    .values({ key: BOOT_KEY, value })
    .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value } })
    .catch((e) => console.warn("! could not save bootstrap mark:", (e as Error).message));
}

/** Everything a full bootstrap depends on: migrations, plan codes, bot address and token, switches. */
function bootFingerprint() {
  let journal = "";
  try {
    journal = readFileSync(path.join(process.cwd(), "drizzle", "meta", "_journal.json"), "utf8");
  } catch {}
  const t = config.telegram;
  const h = (v: unknown) => createHash("sha256").update(String(v ?? "")).digest("hex").slice(0, 12);
  // Each part hashed separately so a full run can say what changed (secrets never appear in clear).
  const parts: Record<string, string> = {
    version: h(BOOT_VERSION),
    migrations: h(journal),
    plans: h(DEFAULT_PLANS.map((p) => p.code).join(",")),
    appUrl: h(config.appUrl),
    token: h(t.botToken),
    webhookSecret: h(t.webhookSecret),
    switches: h(`${process.env.AUTO_MIGRATE}|${process.env.AUTO_BOT_SETUP}`),
  };
  const fingerprint = createHash("sha256").update(JSON.stringify(parts)).digest("hex");
  return { fingerprint, parts };
}

/** Once: admins (the owner) get the top plan for free, with no end date. */
async function giveAdminsOwnerPlan() {
  const owner =
    (await db.query.plans.findFirst({ where: eq(schema.plans.code, "BUSINESS") })) ??
    (await db.query.plans.findFirst({ orderBy: desc(schema.plans.sortOrder) }));
  if (!owner) return;
  const upgraded = await db
    .update(schema.users)
    .set({ planId: owner.id, planExpiresAt: null })
    .where(and(eq(schema.users.role, "ADMIN"), or(ne(schema.users.planId, owner.id), isNotNull(schema.users.planExpiresAt))))
    .returning({ id: schema.users.id });
  if (upgraded.length) console.log(`✓ ${upgraded.length} admin(s) moved to the ${owner.name} plan for free`);
}

async function fullBootstrap(): Promise<{ botReady: boolean; username?: string }> {
  let result: { botReady: boolean; username?: string } = { botReady: true };
  const lock = await openLockClient();
  try {
    // One instance at a time: several cold starts at once must not apply the same migration
    // twice or register the bot in parallel (Telegram answers that with 429).
    await lock?.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    if (process.env.AUTO_MIGRATE !== "false" && lock) await runMigrations(lock);

    const inserted = await db
      .insert(schema.plans)
      .values(DEFAULT_PLANS.map((p) => ({ ...p, features: [...p.features] })))
      .onConflictDoNothing({ target: schema.plans.code })
      .returning({ code: schema.plans.code });
    if (inserted.length) console.log(`✓ plans created: ${inserted.map((p) => p.code).join(", ")}`);

    const t = config.telegram;
    if (process.env.AUTO_BOT_SETUP !== "false" && t.botToken && config.appUrl.startsWith("https://")) {
      result = await setupBotOnce();
    } else if (!t.botToken) {
      console.warn("! TELEGRAM_BOT_TOKEN is not set — the bot is not connected");
    } else if (!config.appUrl.startsWith("https://")) {
      console.warn("! APP_URL must be an https:// address for Telegram — bot setup skipped");
    }
  } finally {
    if (lock) {
      await lock.query("select pg_advisory_unlock($1)", [MIGRATION_LOCK]).catch(() => {});
      await lock.end().catch(() => {});
    }
  }
  return result;
}

/**
 * A direct (non-pooled) connection: session advisory locks don't survive PgBouncer's
 * transaction pooling. Retries cover serverless Postgres waking up from idle (Neon free tier).
 */
async function openLockClient(): Promise<Client | null> {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  let lastError: unknown;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const client = new Client({
      connectionString: normalizePgUrl(url),
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: 10_000,
    });
    try {
      await client.connect();
      return client;
    } catch (e) {
      lastError = e;
      await client.end().catch(() => {});
      if (attempt < 4) await new Promise((r) => setTimeout(r, attempt * 750));
    }
  }
  throw lastError;
}

async function runMigrations(client: Client) {
  const folder = path.join(process.cwd(), "drizzle");
  if (!existsSync(folder)) {
    console.warn("! drizzle/ folder not found — skipping migrations");
    return;
  }
  await migrate(drizzle(client), { migrationsFolder: folder });
  console.log("✓ database migrations applied");
}

/** Registers the bot only when the address, token or setup version changed since the last run. */
async function setupBotOnce(): Promise<{ botReady: boolean; username?: string }> {
  const t = config.telegram;
  const fingerprint = createHash("sha256")
    .update(`${BOT_SETUP_VERSION}|${config.appUrl}|${t.botToken}|${t.webhookSecret}`)
    .digest("hex");
  const [row] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.key, BOT_SETUP_KEY));
  const saved = row?.value as { fingerprint?: string; username?: string } | undefined;
  if (saved?.fingerprint === fingerprint && saved.username) {
    rememberBotUsername(saved.username);
    return { botReady: true, username: saved.username };
  }
  const r = await setupTelegramBot({ token: t.botToken, apiBase: t.apiBase, appUrl: config.appUrl, secret: t.webhookSecret });
  rememberBotUsername(r.username);
  if (r.ok && r.username) {
    const value = { fingerprint, username: r.username, at: new Date().toISOString() };
    await db
      .insert(schema.platformSettings)
      .values({ key: BOT_SETUP_KEY, value })
      .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value } });
    return { botReady: true, username: r.username };
  }
  return { botReady: false }; // retried on the next cold start
}
