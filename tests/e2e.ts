/**
 * End-to-end tests: Mini App API (signed Telegram initData) + bot webhook, against a running server,
 * PostgreSQL and tests/mock-server.mjs (AI providers, YouTube, Google Trends and the Telegram Bot API).
 * Usage: BASE=http://localhost:3000 MOCK=http://127.0.0.1:4010 npx tsx tests/e2e.ts
 */
import { createHmac } from "node:crypto";

const BASE = process.env.BASE ?? "http://localhost:3000";
const MOCK = process.env.MOCK ?? "http://127.0.0.1:4010";
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "123456:TEST";
const HOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET ?? "hook-secret-123";
const ADMIN_TG = Number(process.env.ADMIN_TG ?? 7000001);

let passed = 0;
let failed = 0;
const failures: string[] = [];
function check(name: string, cond: unknown, detail?: unknown) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  ✗ ${name}`, detail !== undefined ? JSON.stringify(detail).slice(0, 500) : "");
  }
}

const RUN_IP = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const seed = Math.floor(Math.random() * 1e6);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function signInitData(user: Record<string, unknown>, opts: { authDate?: number; startParam?: string; token?: string } = {}) {
  const fields: Record<string, string> = {
    auth_date: String(opts.authDate ?? Math.floor(Date.now() / 1000)),
    query_id: "AAH" + seed,
    user: JSON.stringify(user),
    signature: "test-signature-field",
  };
  if (opts.startParam) fields.start_param = opts.startParam;
  const dcs = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(opts.token ?? BOT_TOKEN).digest();
  const hash = createHmac("sha256", secret).update(dcs).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

async function req(path: string, opts: { method?: string; body?: unknown; token?: string; headers?: Record<string, string>; raw?: BodyInit } = {}) {
  const headers: Record<string, string> = { "x-forwarded-for": RUN_IP, ...(opts.headers ?? {}) };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body !== undefined || opts.raw ? "POST" : "GET"),
    headers,
    body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    redirect: "manual",
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text };
}

class TgUser {
  token = "";
  id: number;
  constructor(public tg: { id: number; first_name: string; username?: string; language_code?: string }) {
    this.id = tg.id;
  }
  async login() {
    const r = await req("/api/auth/telegram", { body: { initData: signInitData(this.tg) } });
    this.token = r.json?.token ?? "";
    return r;
  }
  get(path: string) {
    return req(path, { token: this.token });
  }
  send(path: string, body?: unknown, method?: string) {
    return req(path, { token: this.token, body, method });
  }
}

/* ───── Telegram webhook helpers ───── */
let updateId = seed * 100;
const from = (u: TgUser) => ({ id: u.id, is_bot: false, first_name: u.tg.first_name, username: u.tg.username, language_code: u.tg.language_code ?? "uz" });
async function hook(update: Record<string, unknown>, secret = HOOK_SECRET) {
  return req("/api/telegram/webhook", { body: { update_id: ++updateId, ...update }, headers: { "x-telegram-bot-api-secret-token": secret } });
}
const msg = (u: TgUser, text: string, extra: Record<string, unknown> = {}) =>
  hook({ message: { message_id: updateId, from: from(u), chat: { id: u.id, type: "private" }, date: Math.floor(Date.now() / 1000), text, ...extra } });
const cb = (u: TgUser, data: string) =>
  hook({ callback_query: { id: `cb${updateId}`, from: from(u), message: { message_id: 1, chat: { id: u.id, type: "private" } }, data } });

type TgCall = { method: string; params: any };
async function tgCalls(): Promise<TgCall[]> {
  const log = await (await fetch(`${MOCK}/__log`)).json();
  return log.filter((x: any) => x.tg).map((x: any) => x.tg);
}
/** Waits until a Telegram API call matching `pred` appears in the mock log (updates are processed after the webhook returns). */
async function waitCall(pred: (c: TgCall) => boolean, timeoutMs = 8000): Promise<TgCall | undefined> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const found = (await tgCalls()).find(pred);
    if (found) return found;
    await sleep(150);
  }
  return undefined;
}
async function resetMock() {
  await fetch(`${MOCK}/__reset`);
}
const toChat = (u: TgUser, method = "sendMessage") => (c: TgCall) => c.method === method && c.params?.chat_id === u.id;

async function main() {
  await resetMock();
  const admin = new TgUser({ id: ADMIN_TG, first_name: "Admin", username: "boss" });
  const a = new TgUser({ id: 7000000 + seed * 10 + 2, first_name: "Alisher", username: `alisher${seed}`, language_code: "uz" });
  const b = new TgUser({ id: 7000000 + seed * 10 + 3, first_name: "Борис", username: `boris_${seed}_x`, language_code: "ru" });

  console.log("\n▸ Health & static");
  {
    const h = await req("/api/health");
    check("health ok, db up", h.status === 200 && h.json.db === "up", h.json);
    for (const p of ["/", "/create", "/chat", "/calendar", "/library", "/profile", "/billing", "/admin", "/privacy", "/terms", "/robots.txt"]) {
      const r = await req(p);
      check(`GET ${p} → 200`, r.status === 200, r.status);
    }
    const home = await req("/");
    check("Mini App loads the Telegram WebApp SDK", home.text.includes("telegram.org/js/telegram-web-app.js"));
    const cfg = await req("/api/auth/config");
    check("public config exposes bot username only", cfg.json?.botUsername === "aicontent_test_bot" && cfg.json.devAuth === false && !JSON.stringify(cfg.json).includes("TEST"), cfg.json);
    const dev = await req("/api/auth/dev", { body: { id: 1, first_name: "x" } });
    check("dev login disabled in production", dev.status === 404);
  }

  console.log("\n▸ Telegram Mini App auth (initData)");
  {
    const r = await a.login();
    check("valid initData → session token", r.status === 200 && a.token.length > 20 && r.json.created === true, r.json);
    const again = await a.login();
    check("second launch reuses the account", again.json?.created === false);
    const bad = await req("/api/auth/telegram", { body: { initData: signInitData(a.tg, { token: "999:WRONG" }) } });
    check("initData signed with another bot token → 401", bad.status === 401, bad.json);
    const tampered = signInitData(a.tg).replace(encodeURIComponent('"first_name":"Alisher"'), encodeURIComponent('"first_name":"Hacker"'));
    const t2 = await req("/api/auth/telegram", { body: { initData: tampered } });
    check("tampered initData → 401", t2.status === 401);
    const old = await req("/api/auth/telegram", { body: { initData: signInitData(a.tg, { authDate: Math.floor(Date.now() / 1000) - 3 * 86400 }) } });
    check("expired initData → 401", old.status === 401);
    const sp = await req("/api/auth/telegram", { body: { initData: signInitData(a.tg, { startParam: "team_abc123" }) } });
    check("start_param is passed back to the app", sp.json?.startParam === "team_abc123");
    await b.login();
    await admin.login();
    const me = await a.get("/api/me");
    check("/api/me: Telegram profile, FREE plan, uz locale", me.json?.user?.telegramId === a.id && me.json.user.plan.code === "FREE" && me.json.user.locale === "uz", me.json?.user);
    const meB = await b.get("/api/me");
    check("locale detected from Telegram language (ru)", meB.json?.user?.locale === "ru");
    const meAdmin = await admin.get("/api/me");
    check("ADMIN_TELEGRAM_IDS user becomes admin", meAdmin.json?.user?.role === "ADMIN");
    check("admin (owner) gets Business for free, with no end date", meAdmin.json?.user?.plan?.code === "BUSINESS" && meAdmin.json.user.planExpiresAt === null, meAdmin.json?.user);
    const withMe = await a.login();
    check("sign-in returns the profile too (no extra /api/me round trip)", withMe.json?.me?.user?.telegramId === a.id && typeof withMe.json.me.usage?.limit === "number", withMe.json?.me);
    const anon = await req("/api/me");
    check("no token → 401", anon.status === 401);
    const forged = await req("/api/me", { token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad" });
    check("forged token → 401", forged.status === 401);
    const notAdmin = await a.get("/api/admin/stats");
    check("non-admin blocked from admin API", notAdmin.status === 403);
  }

  console.log("\n▸ AI tools in the Mini App (FREE plan)");
  let genId = "";
  {
    const g = await a.send("/api/ai/generate", { toolId: "reels-ideas", inputs: { topic: "Uyda qahva" }, language: "uz" });
    check("reels-ideas generates", g.status === 200 && g.json.generation.output.includes("Mock javob"), g.json);
    genId = g.json?.generation?.id;
    check("usage counted", g.json?.usage?.used === 1);
    const locked = await a.send("/api/ai/generate", { toolId: "editing-ideas", inputs: { topic: "x" } });
    check("PRO tool locked on FREE", locked.status === 403 && locked.json.error.requiredPlan === "PRO");
    const fail = await a.send("/api/ai/generate", { toolId: "hooks", inputs: { topic: "FAIL_PLEASE" } });
    check("provider failure → AI_ERROR, not counted", fail.status === 502 && (await a.get("/api/me")).json.usage.used === 1);
    const home = await a.get("/api/home");
    check("home API returns recent results", home.json?.recent?.length === 1 && home.json.upcoming.length === 0, home.json);
    await resetMock();
    const sendChat = await a.send(`/api/generations/${genId}/send`, {});
    const sent = await waitCall(toChat(a), 3000);
    check("“send to chat” delivers the result to Telegram", sendChat.status === 200 && sent?.params?.parse_mode === "HTML" && sent.params.text.includes("Reels"), sent);
  }

  console.log("\n▸ Bot: webhook security, menu, tools, chat");
  {
    const wrong = await hook({ message: { message_id: 1, from: from(a), chat: { id: a.id, type: "private" }, text: "/start" } }, "wrong-secret");
    check("webhook rejects wrong secret token", wrong.status === 401);
    await resetMock();
    const s = await msg(a, "/start");
    check("webhook acknowledges immediately", s.status === 200 && s.json.ok === true);
    const welcome = await waitCall(toChat(a));
    check("/start sends welcome + menu with Mini App button", welcome?.params?.text?.includes("AI CONTENT") && JSON.stringify(welcome.params.reply_markup).includes("web_app"), welcome);
    const dupId = updateId + 1;
    const d1 = await req("/api/telegram/webhook", { body: { update_id: dupId, message: { message_id: 5, from: from(a), chat: { id: a.id, type: "private" }, text: "/help" } }, headers: { "x-telegram-bot-api-secret-token": HOOK_SECRET } });
    const d2 = await req("/api/telegram/webhook", { body: { update_id: dupId, message: { message_id: 5, from: from(a), chat: { id: a.id, type: "private" }, text: "/help" } }, headers: { "x-telegram-bot-api-secret-token": HOOK_SECRET } });
    updateId = dupId;
    check("Telegram retries are de-duplicated by update_id", d1.json?.ok && d2.json?.duplicate === true);
    await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("/menu"));

    await resetMock();
    await cb(a, "t:reels-ideas");
    const ask = await waitCall(toChat(a));
    const ans = await waitCall((c) => c.method === "answerCallbackQuery");
    check("tool button asks for a topic and answers the callback", ask?.params?.text?.includes("Mavzuni") && !!ans, ask);
    await resetMock();
    await msg(a, "Toshkentdagi qahvaxona");
    const result = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Mock javob"), 10000);
    check("topic → AI result in chat (HTML) with Again/Save/Open buttons", !!result && JSON.stringify(result.params.reply_markup).includes("again:") && JSON.stringify(result.params.reply_markup).includes("/tools/reels-ideas?g="), result);
    const draft = (await tgCalls()).find((c) => c.method === "sendMessageDraft" && c.params.chat_id === a.id);
    check("shows a live draft (“Thinking…”) while generating", !!draft && draft.params.draft_id > 0 && draft.params.text === "", draft);
    const gens = await a.get("/api/generations");
    check("bot generation saved to history", gens.json?.total === 2, gens.json?.total);
    const botGenId = gens.json.items[0].id;

    await resetMock();
    await cb(a, `save:${botGenId}`);
    const lockedSave = await waitCall((c) => c.method === "answerCallbackQuery" && c.params.show_alert === true);
    check("Save on FREE → upgrade alert", lockedSave?.params?.text?.includes("Pro") || lockedSave?.params?.text?.includes("PRO"), lockedSave);

    await resetMock();
    await msg(a, "Reklama uchun 3 ta g‘oya ber");
    const chat = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Mock javob (chat)"), 10000);
    check("free text → AI chat reply", !!chat, chat);
    await msg(a, "Yana bittasi");
    await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Yana bittasi"), 10000);
    const log = await (await fetch(`${MOCK}/__log`)).json();
    const ai = [...log].reverse().find((x: any) => x.path === "/v1/chat/completions");
    check("bot chat keeps conversation history", ai?.body?.messages?.length === 4, ai?.body?.messages?.length);
    await resetMock();
    await msg(a, "/new");
    const fresh = await waitCall(toChat(a));
    check("/new starts a new conversation", fresh?.params?.text?.includes("Yangi suhbat"));
    await resetMock();
    await msg(a, "", { text: undefined, voice: { file_id: "VOICE1", mime_type: "audio/ogg", duration: 3 } });
    const voiceLocked = await waitCall(toChat(a));
    check("voice message on FREE → Pro required", voiceLocked?.params?.text?.includes("Pro"), voiceLocked);
    await resetMock();
    await msg(a, "/lang");
    await waitCall(toChat(a));
    await cb(a, "lang:ru");
    const ru = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Что делаем"));
    check("language switch via bot (ru)", !!ru && (await a.get("/api/me")).json.user.locale === "ru");
    await cb(a, "lang:uz");
    await sleep(400);
    await resetMock();
    await hook({ message: { message_id: 9, from: from(a), chat: { id: -100123, type: "group" }, text: "hello" } });
    await sleep(600);
    check("group chats are ignored", (await tgCalls()).length === 0);
  }

  console.log("\n▸ Speed: live answers while the AI writes");
  {
    await resetMock();
    await msg(a, "SLOW_STREAM: kofe haqida qisqa maslahat");
    const final = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Mock javob (chat)"), 15000);
    const calls = await tgCalls();
    const drafts = calls.filter((c) => c.method === "sendMessageDraft" && c.params.chat_id === a.id);
    const ids = new Set(drafts.map((d) => d.params.draft_id));
    const withText = drafts.filter((d) => String(d.params.text).length > 0);
    check("bot chat: “Thinking…” placeholder first, then the text grows in one draft", drafts[0]?.params?.text === "" && withText.length >= 1 && ids.size === 1, drafts.map((d) => String(d.params.text).length));
    check("bot chat: partial drafts are valid Telegram HTML", withText.every((d) => d.params.parse_mode === "HTML" && !/<(?!\/?(b|i|code|pre|a|blockquote)\b)[a-z]/i.test(d.params.text)), withText.map((d) => d.params.text));
    const lastDraftAt = calls.lastIndexOf(drafts[drafts.length - 1]);
    const finalAt = calls.findIndex((c) => toChat(a)(c) && String(c.params.text).includes("Mock javob (chat)"));
    check("bot chat: final message is sent after the drafts", !!final && finalAt > lastDraftAt, { finalAt, lastDraftAt });
    check("bot chat: no “typing…” fights the draft", !calls.some((c) => c.method === "sendChatAction" && c.params.chat_id === a.id));

    const before = (await a.get("/api/generations")).json?.total ?? 0;
    const res = await fetch(`${BASE}/api/ai/generate`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${a.token}`, "x-forwarded-for": RUN_IP },
      body: JSON.stringify({ toolId: "hooks", inputs: { topic: "SLOW_STREAM qahva" }, language: "uz", stream: true }),
    });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let acc = "";
    let firstTextAt = 0;
    const t0 = Date.now();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      acc += dec.decode(value, { stream: true });
      if (!firstTextAt && acc.length > 0 && !acc.startsWith("\u0000")) firstTextAt = Date.now() - t0;
    }
    const totalMs = Date.now() - t0;
    const doneAt = acc.indexOf("\u0000DONE:");
    const done = doneAt >= 0 ? JSON.parse(acc.slice(doneAt + 6)) : null;
    check("Mini App tool streams text before it finishes", res.headers.get("content-type")?.startsWith("text/plain") && acc.slice(0, Math.max(0, doneAt)).includes("Mock javob") && firstTextAt > 0 && firstTextAt < totalMs - 500, { firstTextAt, totalMs });
    check("Mini App tool stream ends with the saved result and usage", done?.generation?.output?.includes("Mock javob") && typeof done.usage?.used === "number" && (await a.get("/api/generations")).json?.total === before + 1, done);
    const lockedStream = await a.send("/api/ai/generate", { toolId: "editing-ideas", inputs: { topic: "x" }, stream: true });
    check("Mini App tool stream: plan check still answers JSON 403", lockedStream.status === 403 && lockedStream.json?.error?.code === "FEATURE_LOCKED");
    const planStream = await admin.send("/api/ai/generate", { toolId: "content-plan", inputs: { topic: "Qahva", period: "week", startDate: new Date().toISOString().slice(0, 10) }, stream: true });
    check("Mini App: JSON tools (content plan) ignore stream and answer JSON as before", planStream.status === 200 && Array.isArray(JSON.parse(planStream.json?.generation?.output ?? "{}").items), planStream.json);
  }

  console.log("\n▸ Telegram Stars payments");
  let paymentId = "";
  {
    await resetMock();
    await msg(a, "/plan");
    const plan = await waitCall(toChat(a));
    check("/plan shows usage and Stars buttons", plan?.params?.text?.includes("Free") && JSON.stringify(plan.params.reply_markup).includes("buy:PRO:m"), plan);
    await resetMock();
    await cb(a, "buy:PRO:m");
    const inv = await waitCall((c) => c.method === "createInvoiceLink");
    check("monthly → Stars subscription invoice (XTR, 30 days, empty provider token)", inv?.params?.currency === "XTR" && inv.params.subscription_period === 2592000 && inv.params.provider_token === "" && inv.params.prices.length === 1, inv?.params);
    paymentId = inv?.params?.payload;
    const payMsg = await waitCall(toChat(a));
    check("bot sends a Pay button with the invoice link", JSON.stringify(payMsg?.params?.reply_markup ?? {}).includes("https://t.me/$TESTINVOICE"));
    const amount = inv?.params?.prices?.[0]?.amount;
    await resetMock();
    await hook({ pre_checkout_query: { id: "pcq1", from: { id: a.id }, currency: "XTR", total_amount: amount + 1, invoice_payload: paymentId } });
    const badPcq = await waitCall((c) => c.method === "answerPreCheckoutQuery");
    check("pre-checkout with wrong amount is rejected", badPcq?.params?.ok === false && !!badPcq.params.error_message, badPcq?.params);
    await resetMock();
    await hook({ pre_checkout_query: { id: "pcq2", from: { id: b.id }, currency: "XTR", total_amount: amount, invoice_payload: paymentId } });
    const otherUser = await waitCall((c) => c.method === "answerPreCheckoutQuery");
    check("pre-checkout from another user is rejected", otherUser?.params?.ok === false);
    await resetMock();
    await hook({ pre_checkout_query: { id: "pcq3", from: { id: a.id }, currency: "XTR", total_amount: amount, invoice_payload: paymentId } });
    const okPcq = await waitCall((c) => c.method === "answerPreCheckoutQuery");
    check("valid pre-checkout approved", okPcq?.params?.ok === true);
    const exp = Math.floor(Date.now() / 1000) + 30 * 86400;
    await resetMock();
    await msg(a, "", {
      text: undefined,
      successful_payment: { currency: "XTR", total_amount: amount, invoice_payload: paymentId, telegram_payment_charge_id: `ch_${seed}_1`, provider_payment_charge_id: "", is_recurring: true, is_first_recurring: true, subscription_expiration_date: exp },
    });
    const thanks = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Pro"), 8000);
    const me = await a.get("/api/me");
    check("successful payment activates PRO + confirmation message", me.json.user.plan.code === "PRO" && !!thanks, me.json.user.plan);
    check("plan expiry follows Telegram subscription date", Math.abs(new Date(me.json.user.planExpiresAt).getTime() / 1000 - exp) < 5, me.json.user.planExpiresAt);
    await msg(a, "", { text: undefined, successful_payment: { currency: "XTR", total_amount: amount, invoice_payload: paymentId, telegram_payment_charge_id: `ch_${seed}_1`, provider_payment_charge_id: "", is_recurring: true, is_first_recurring: true, subscription_expiration_date: exp } });
    await sleep(800);
    const bill = await a.get("/api/billing");
    check("duplicate payment update is idempotent", bill.json.payments.filter((p: any) => p.status === "PAID").length === 1, bill.json.payments);
    const exp2 = exp + 30 * 86400;
    await msg(a, "", { text: undefined, successful_payment: { currency: "XTR", total_amount: amount, invoice_payload: paymentId, telegram_payment_charge_id: `ch_${seed}_2`, provider_payment_charge_id: "", is_recurring: true, subscription_expiration_date: exp2 } });
    await sleep(1200);
    const me2 = await a.get("/api/me");
    const bill2 = await a.get("/api/billing");
    check("monthly renewal recorded and plan extended", bill2.json.payments.filter((p: any) => p.status === "PAID").length === 2 && Math.abs(new Date(me2.json.user.planExpiresAt).getTime() / 1000 - exp2) < 5, bill2.json.payments.length);
    const co = await a.send("/api/billing/checkout", { planCode: "BUSINESS", period: "yearly" });
    check("Mini App checkout returns an invoice link (yearly, one-time)", co.json?.kind === "invoice" && co.json.url.startsWith("https://t.me/"));
    const yearly = (await tgCalls()).reverse().find((c) => c.method === "createInvoiceLink");
    check("yearly invoice has no subscription period", yearly && yearly.params.subscription_period === undefined, yearly?.params);
    await resetMock();
    const cancel = await a.send("/api/billing/cancel", {}, "POST");
    const edit = await waitCall((c) => c.method === "editUserStarSubscription", 3000);
    check("cancel subscription → editUserStarSubscription(is_canceled)", cancel.status === 200 && edit?.params?.is_canceled === true && edit.params.telegram_payment_charge_id === `ch_${seed}_1`, edit?.params);
  }

  console.log("\n▸ PRO features: calendar, reminders → Telegram, ideas, voice, subtitles");
  {
    const g = await a.send("/api/ai/generate", { toolId: "content-plan", inputs: { topic: "Fitnes", period: "week", startDate: new Date().toISOString().slice(0, 10) } });
    const plan = g.status === 200 ? JSON.parse(g.json.generation.output) : null;
    check("content plan JSON", plan?.items?.length === 3, g.json);
    const bulk = await a.send("/api/calendar/bulk", { items: plan.items.map((i: any) => ({ title: i.title, platform: i.platform, format: i.format, date: new Date(`${i.date}T${i.time}:00Z`).toISOString(), reminder: "1h" })) });
    check("plan → calendar", bulk.json?.created === 3);
    const item = await a.send("/api/calendar", { title: "Eslatma testi", platform: "instagram", format: "reels", date: new Date(Date.now() - 60_000).toISOString(), reminder: "at" });
    check("calendar item created", item.status === 201);
    await resetMock();
    const cron = await req("/api/cron/reminders", { headers: { authorization: "Bearer cron-test-secret" } });
    const rem = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Eslatma testi"), 3000);
    check("due reminder is sent to the user's Telegram", cron.json?.sent >= 1 && !!rem && JSON.stringify(rem.params.reply_markup).includes("/calendar?date="), cron.json);
    const notes = await a.get("/api/notifications");
    check("reminder also in in-app notifications", notes.json.items.some((n: any) => n.title.includes("Eslatma testi")));
    const cron2 = await req("/api/cron/reminders", { headers: { authorization: "Bearer cron-test-secret" } });
    check("reminder fires only once", cron2.json?.processed === 0, cron2.json);
    await resetMock();
    await msg(a, "/calendar");
    const up = await waitCall(toChat(a));
    check("/calendar lists upcoming posts in chat", up?.params?.text?.includes("Fitnes") || up?.params?.text?.includes("ta xato") || up?.params?.text?.includes("7"), up?.params?.text);
    const idea = await a.send("/api/ideas", { title: "Hook", content: "Matn", tags: ["reels"] });
    check("ideas CRUD (create)", idea.status === 201);
    const gens = await a.get("/api/generations");
    const botGen = gens.json.items.find((x: any) => x.toolId === "reels-ideas");
    await resetMock();
    await cb(a, `save:${botGen.id}`);
    await waitCall((c) => c.method === "answerCallbackQuery");
    await sleep(300);
    const ideas = await a.get("/api/ideas?tag=telegram");
    check("Save button in bot stores the result in ideas (PRO)", ideas.json?.items?.length === 1, ideas.json);
    await resetMock();
    await msg(a, "", { text: undefined, voice: { file_id: "VOICE1", mime_type: "audio/ogg", duration: 3 } });
    const heard = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("🎙"), 8000);
    const voiceReply = await waitCall((c) => toChat(a)(c) && String(c.params.text).includes("Mock javob (chat)"), 10000);
    const getFile = (await tgCalls()).find((c) => c.method === "getFile");
    check("voice → getFile → transcription → AI reply", !!getFile && !!heard && !!voiceReply, { heard: heard?.params?.text });
    const srt = await a.send("/api/ai/generate", { toolId: "subtitles", inputs: { details: "Salom", seconds: "5" } });
    await resetMock();
    await a.send(`/api/generations/${srt.json.generation.id}/send`, {});
    const doc = await waitCall((c) => c.method === "sendDocument", 3000);
    check("subtitles sent to chat as an .srt document", doc?.params?.filename?.endsWith(".srt") && doc.params.hasSrt === true, doc?.params);
    const tr = await a.get("/api/trends/google?geo=UZ");
    check("trends available on PRO", tr.status === 200 && tr.json.items.length === 2);
  }

  console.log("\n▸ Team via invite link");
  {
    const users = await admin.get(`/api/admin/users?q=@alisher${seed}`);
    check("admin finds user by @username", users.json?.items?.length === 1, users.json);
    const aliceId = users.json.items[0].id;
    await admin.send(`/api/admin/users/${aliceId}`, { planCode: "BUSINESS", planExpiresAt: new Date(Date.now() + 30 * 86400_000).toISOString() }, "PATCH");
    const t = await a.send("/api/team", { name: "Qahva Studio" });
    check("create team (BUSINESS)", t.status === 201, t.json);
    const inv = await a.send("/api/team/invites", { role: "VIEWER" });
    check("invite link uses the bot deep link", inv.json?.invite?.link === `https://t.me/aicontent_test_bot?start=team_${inv.json?.invite?.code}`, inv.json);
    const code = inv.json.invite.code;
    await resetMock();
    await msg(b, `/start team_${code}`);
    const invMsg = await waitCall(toChat(b));
    check("deep link shows the invite with a Join button", invMsg?.params?.text?.includes("Qahva Studio") && JSON.stringify(invMsg.params.reply_markup).includes(`join:${code}`), invMsg);
    await resetMock();
    await cb(b, `join:${code}`);
    const joined = await waitCall(toChat(b));
    check("Join button adds the member", !!joined && (await a.get("/api/team")).json.team.members.length === 2);
    const view = await b.get("/api/team");
    check("member sees the team, but not invite links", view.json.team.myRole === "VIEWER" && view.json.team.invites.length === 0);
    const w = await b.send("/api/ideas", { title: "x", content: "y", scope: "team" });
    check("VIEWER cannot write to team space", w.status === 403);
    await cb(b, `join:${code}`);
    const already = await waitCall((c) => c.method === "answerCallbackQuery" && c.params.show_alert === true);
    check("joining twice → friendly alert", !!already);
    const revoke = await a.send(`/api/team/invites/${inv.json.invite.id}`, undefined, "DELETE");
    const c = await req("/api/team/join", { token: b.token, body: { code } });
    check("revoked link no longer works", revoke.status === 200 && (c.status === 404 || c.status === 409), c.json);
  }

  console.log("\n▸ Admin & bot-wide features");
  {
    const st = await admin.get("/api/admin/status");
    check("admin status shows integrations without secrets", st.json?.telegram?.bot === true && st.json.payments === "stars" && !JSON.stringify(st.json).includes("123456:TEST"), st.json);
    await resetMock();
    await msg(admin, "/stats");
    const stats = await waitCall(toChat(admin));
    check("/stats for admins", stats?.params?.text?.includes("Statistika") || stats?.params?.text?.includes("Stats"), stats?.params?.text);
    await resetMock();
    const bc = await admin.send("/api/admin/broadcast", { text: "Yangi funksiya <test> chiqdi!", audience: "all" });
    await sleep(1500);
    const sentTo = new Set((await tgCalls()).filter((x) => x.method === "sendMessage" && String(x.params.text).includes("Yangi funksiya")).map((x) => x.params.chat_id));
    check("broadcast delivered to users (HTML-escaped)", bc.json?.queued >= 3 && sentTo.has(a.id) && sentTo.has(b.id), { queued: bc.json?.queued, sent: sentTo.size });
    const escaped = (await tgCalls()).find((x) => String(x.params?.text).includes("Yangi funksiya"));
    check("broadcast text is escaped", String(escaped?.params?.text).includes("&lt;test&gt;"));
    await hook({ my_chat_member: { chat: { id: b.id, type: "private" }, from: { id: b.id }, date: 0, old_chat_member: { status: "member" }, new_chat_member: { status: "kicked" } } });
    await sleep(600);
    const byUnderscore = await admin.get(`/api/admin/users?q=${encodeURIComponent(`@boris_${seed}_x`)}`);
    check("admin search handles usernames with underscores", byUnderscore.json?.items?.length === 1, byUnderscore.json);
    const bu = await admin.get(`/api/admin/users?q=${b.id}`);
    check("user blocking the bot is tracked", bu.json?.items?.[0]?.botBlocked === true, bu.json?.items?.[0]);
    const setm = await admin.send("/api/admin/settings", { maintenanceMode: true }, "PATCH");
    await resetMock();
    await msg(a, "salom");
    const mm = await waitCall(toChat(a));
    const mmApi = await a.get("/api/me");
    check("maintenance mode: bot replies with notice, API 503", setm.status === 200 && mm?.params?.text?.includes("texnik") && mmApi.status === 503, mm?.params?.text);
    await admin.send("/api/admin/settings", { maintenanceMode: false }, "PATCH");
    const bid = bu.json.items[0].id;
    await admin.send(`/api/admin/users/${bid}`, { status: "BLOCKED" }, "PATCH");
    const blockedMe = await b.get("/api/me");
    const blockedLogin = await b.login();
    check("blocked user: session revoked and cannot sign in", blockedMe.status === 401 && blockedLogin.status === 403);
    await admin.send(`/api/admin/users/${bid}`, { status: "ACTIVE" }, "PATCH");
    check("unblocked user can sign in again", (await b.login()).status === 200);
    for (const p of ["/api/admin/stats", "/api/admin/users", "/api/admin/plans", "/api/admin/requests", "/api/admin/billing", "/api/admin/settings"]) {
      const r = await admin.get(p);
      check(`admin API ${p}`, r.status === 200, r.status);
    }
    const planEdit = await admin.get("/api/admin/plans");
    const pro = planEdit.json.items.find((p: any) => p.code === "PRO");
    const upd = await admin.send(`/api/admin/plans/${pro.id}`, { priceStarsMonthly: 777 }, "PATCH");
    check("admin edits Stars price", upd.json?.item?.priceStarsMonthly === 777);
    await admin.send(`/api/admin/plans/${pro.id}`, { priceStarsMonthly: pro.priceStarsMonthly }, "PATCH");
  }

  console.log("\n▸ Quota, chat API, account deletion");
  {
    const c = await a.send("/api/chat", {});
    const s = await req(`/api/chat/${c.json.item.id}/messages`, { token: a.token, body: { content: "Salom" } });
    check("Mini App chat streams a reply", s.status === 200 && s.text.includes("Mock javob"));
    const freeId = (await admin.get("/api/admin/plans")).json.items.find((p: any) => p.code === "FREE").id;
    await admin.send(`/api/admin/plans/${freeId}`, { monthlyRequests: 0 }, "PATCH");
    await resetMock();
    await msg(b, "savol");
    const q = await waitCall(toChat(b));
    check("bot respects the monthly quota", q?.params?.text?.includes("limit") || q?.params?.text?.includes("Лимит"), q?.params?.text);
    check("limit message offers an upgrade button", JSON.stringify(q?.params?.reply_markup ?? {}).includes('"callback_data":"plan"'), q?.params?.reply_markup);
    await resetMock();
    await msg(admin, "Admin limitsiz test qiladi");
    const adminReply = await waitCall((c) => toChat(admin)(c) && String(c.params.text).includes("Mock javob"), 10000);
    check("admin is not limited by the monthly quota", !!adminReply, adminReply?.params?.text);
    await admin.send(`/api/admin/plans/${freeId}`, { monthlyRequests: 20 }, "PATCH");
    const del1 = await b.send("/api/me", { confirm: "nope" }, "DELETE");
    const del2 = await b.send("/api/me", { confirm: "DELETE" }, "DELETE");
    const after = await b.login();
    check("account deletion needs DELETE confirmation; re-launch creates a fresh account", del1.status === 422 && del2.status === 200 && after.json?.created === true);
    const wh = await req("/api/cron/reminders");
    check("cron requires secret", wh.status === 401);
  }

  // Last: this switches live drafts off for the rest of the server's life.
  console.log("\n▸ Without live drafts (older Bot API)");
  {
    const old = new TgUser({ id: 998, first_name: "Eski" });
    await resetMock();
    await msg(old, "Salom, maslahat ber");
    const reply = await waitCall((c) => toChat(old)(c) && String(c.params.text).includes("Mock javob (chat)"), 10000);
    const calls = await tgCalls();
    check("drafts refused → falls back to “typing…” and still answers", !!reply && calls.some((c) => c.method === "sendChatAction" && c.params.chat_id === 998 && c.params.action === "typing"), calls.map((c) => c.method));
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log("Failures:\n - " + failures.join("\n - "));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
