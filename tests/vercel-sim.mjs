/*
 * Simulates the free Vercel + Neon setup: two instances cold-start at once on an empty database,
 * a restart must not re-register the bot, reminders go out from ordinary traffic, and the daily
 * Vercel cron is accepted without CRON_SECRET. See tests/vercel-sim.sh for how the servers start.
 */
import { createHmac } from "node:crypto";
import pg from "pg";

const A = "http://127.0.0.1:3100", B = "http://127.0.0.1:3101", MOCK = "http://127.0.0.1:4010", TOKEN = "123456:TEST";
const DB = process.env.SIM_DATABASE_URL;
const sign = (user) => {
  const f = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) };
  const dcs = Object.entries(f).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  return new URLSearchParams({ ...f, hash: createHmac("sha256", secret).update(dcs).digest("hex") }).toString();
};
const j = async (base, p, o = {}) => {
  const r = await fetch(base + p, { method: o.body ? "POST" : "GET", headers: { "content-type": "application/json", ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.headers ?? {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
let failed = 0;
const ok = (name, c, d) => { if (!c) failed++; console.log(`${c ? "✓" : "✗"} ${name}`, c ? "" : JSON.stringify(d ?? "").slice(0, 300)); };
const tgLog = async () => (await (await fetch(`${MOCK}/__log`)).json()).filter((x) => x.tg);

const phase = process.argv[2];
const derived = createHmac("sha256", TOKEN).update("aic-webhook").digest("hex").slice(0, 48);

if (phase === "first") {
  const log = await tgLog();
  const hooks = log.filter((x) => x.tg.method === "setWebhook");
  ok("webhook registered once, at the Vercel production domain", hooks.length === 1 && hooks.every((h) => h.tg.params.url === "https://ai-content-bot.vercel.app/api/telegram/webhook"), hooks.map((h) => h.tg.params.url));
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  const mig = await c.query("select count(*)::int n from drizzle.__drizzle_migrations");
  const plans = await c.query("select count(*)::int n from plans");
  ok("two simultaneous cold starts applied migrations exactly once", mig.rows[0].n === 1, mig.rows);
  ok("default plans created once", plans.rows[0].n === 3, plans.rows);
  await c.end();

  const ha = await j(A, "/api/auth/config"), hb = await j(B, "/api/auth/config");
  ok("both instances serve requests", ha.status === 200 && hb.status === 200, [ha.status, hb.status]);
  const noUa = await j(A, "/api/cron/reminders");
  const cron = await j(A, "/api/cron/reminders", { headers: { "user-agent": "vercel-cron/1.0" } });
  ok("cron: anonymous call refused, Vercel cron accepted without CRON_SECRET", noUa.status === 401 && cron.status === 200, [noUa.status, cron.status]);
} else if (phase === "restart") {
  const log = await tgLog();
  ok("restart does not re-register the bot (no Telegram setup calls)", !log.some((x) => ["setWebhook", "setMyCommands", "setChatMenuButton"].includes(x.tg.method)), log.map((x) => x.tg.method));
  const cfg = await j(A, "/api/auth/config");
  ok("bot username remembered from the database", cfg.json?.botUsername === "aicontent_test_bot", cfg.json);

  // A due reminder goes out when the next bot update arrives.
  const login = await j(A, "/api/auth/telegram", { body: { initData: sign({ id: 701, first_name: "Owner" }) } });
  ok("Mini App sign-in", login.status === 200, login.json);
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  const u = await c.query("select id from users where telegram_id = 701");
  await c.query("insert into calendar_items (user_id, title, platform, format, date, reminder_at) values ($1, 'Vercel reminder', 'instagram', 'reels', now(), now() - interval '1 minute')", [u.rows[0].id]);
  await fetch(`${MOCK}/__reset`);
  const hook = await j(A, "/api/telegram/webhook", { body: { update_id: Math.floor(Date.now() / 1000), message: { message_id: 1, date: Math.floor(Date.now() / 1000), chat: { id: 701, type: "private" }, from: { id: 701, first_name: "Owner" }, text: "/help" } }, headers: { "x-telegram-bot-api-secret-token": derived } });
  await new Promise((r) => setTimeout(r, 1500));
  const sent = (await tgLog()).filter((x) => x.tg.method === "sendMessage" && x.tg.params.chat_id === 701 && String(x.tg.params.text).includes("Vercel reminder"));
  const row = await c.query("select reminded from calendar_items where title = 'Vercel reminder'");
  ok("due reminder delivered on the next bot update", hook.status === 200 && sent.length === 1 && row.rows[0].reminded === true, { status: hook.status, sent: sent.length, row: row.rows });
  await c.end();
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
