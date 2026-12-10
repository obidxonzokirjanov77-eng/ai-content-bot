import "server-only";
import { and, asc, count, desc, eq, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError } from "../api";
import { CHAT_SYSTEM, type Lang } from "../ai/prompts";
import { providerStatus } from "../ai/providers";
import { runAiLive, transcribeToSrt, transcriptionAvailable } from "../ai/run";
import { getUserByTelegramId, hasFeature, type CurrentUser } from "../auth";
import { activatePlan, getPaymentProvider, starsPrice, type Period } from "../billing";
import { config } from "../config";
import { generateWithTool } from "../generate";
import { minPlanFor, type Feature } from "../plans";
import { getSettings } from "../settings";
import { findInvite, joinTeam } from "../team";
import { TOOL_MAP } from "../tools/meta";
import { assertQuota, getUsageSummary } from "../usage";
import { safeSend, tg, TelegramError, webAppUrl } from "./api";
import { escapeHtml, mdToTelegramHtml, splitMessage } from "./format";
import { bt, type BotTextKey } from "./texts";
import { withLiveReply } from "./live";
import { refreshTelegramProfile, upsertTelegramUser } from "./users";

type U = CurrentUser & {};
type Kb = { inline_keyboard: Record<string, unknown>[][] };

/** Tools reachable straight from the chat; `field` is the tool input that receives the user's text. */
const BOT_TOOLS: Record<string, { field: string; btn: BotTextKey; example: BotTextKey }> = {
  "reels-ideas": { field: "topic", btn: "btnReels", example: "exampleTopic" },
  "tiktok-ideas": { field: "topic", btn: "btnTiktok", example: "exampleTopic" },
  "video-script": { field: "topic", btn: "btnScript", example: "exampleTopic" },
  caption: { field: "details", btn: "btnCaption", example: "exampleCaption" },
  hooks: { field: "topic", btn: "btnHooks", example: "exampleTopic" },
  "ad-copy": { field: "product", btn: "btnAd", example: "exampleProduct" },
};

/* ───────── per-user burst limiter (monthly quota is enforced separately) ───────── */
const bursts = new Map<number, number[]>();
function tooFast(tgId: number, limit = 12, windowMs = 60_000) {
  const now = Date.now();
  const arr = (bursts.get(tgId) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  bursts.set(tgId, arr);
  if (bursts.size > 5000) for (const [k, v] of bursts) if (!v.some((t) => now - t < windowMs)) bursts.delete(k);
  return arr.length > limit;
}

/* ───────── helpers ───────── */
const L = (u: { locale: string }) => u.locale as Lang;

function mainMenu(locale: string): Kb {
  return {
    inline_keyboard: [
      [{ text: bt(locale, "btnOpenApp"), web_app: { url: webAppUrl("/") } }],
      [
        { text: bt(locale, "btnReels"), callback_data: "t:reels-ideas" },
        { text: bt(locale, "btnScript"), callback_data: "t:video-script" },
      ],
      [
        { text: bt(locale, "btnCaption"), callback_data: "t:caption" },
        { text: bt(locale, "btnHooks"), callback_data: "t:hooks" },
      ],
      [
        { text: bt(locale, "btnTiktok"), callback_data: "t:tiktok-ideas" },
        { text: bt(locale, "btnAd"), callback_data: "t:ad-copy" },
      ],
      [
        { text: bt(locale, "btnChat"), callback_data: "chat" },
        { text: bt(locale, "btnCalendar"), callback_data: "cal" },
      ],
      [
        { text: bt(locale, "btnPlan"), callback_data: "plan" },
        { text: bt(locale, "btnLang"), callback_data: "lang" },
      ],
    ],
  };
}

async function send(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return safeSend(chatId, { text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...extra });
}

/** Sends long AI output as one or more HTML messages; falls back to plain text if Telegram rejects the markup. */
async function sendLong(chatId: number, html: string, keyboard?: Kb) {
  const parts = splitMessage(html, 3900);
  for (let i = 0; i < parts.length; i++) {
    const extra = i === parts.length - 1 && keyboard ? { reply_markup: keyboard } : {};
    try {
      await tg("sendMessage", { chat_id: chatId, text: parts[i], parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...extra });
    } catch (e) {
      if (e instanceof TelegramError && e.code === 400) {
        const plain = parts[i].replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
        await safeSend(chatId, { text: plain.slice(0, 4096), ...extra });
      } else if (e instanceof TelegramError && e.code === 403) {
        await db.update(schema.users).set({ botBlocked: true }).where(eq(schema.users.telegramId, chatId));
        return;
      } else throw e;
    }
  }
}

/** Shows "typing…" until the work finishes (Telegram clears the action after ~5 s). */
async function withTyping<T>(chatId: number, work: () => Promise<T>): Promise<T> {
  const ping = () => tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
  ping();
  const timer = setInterval(ping, 4500);
  try {
    return await work();
  } finally {
    clearInterval(timer);
  }
}

async function setState(userId: string, state: U["botState"]) {
  await db.update(schema.users).set({ botState: state }).where(eq(schema.users.id, userId));
}

/** Buttons under every "limit reached / needs a plan" message: the moment a user is most ready to buy. */
function upgradeKb(locale: string): Kb {
  return {
    inline_keyboard: [
      [{ text: bt(locale, "btnUpgrade"), callback_data: "plan" }],
      [{ text: bt(locale, "btnOpenApp"), web_app: { url: webAppUrl("/billing") } }],
    ],
  };
}

/** Maps app errors to a chat message. Returns true if handled. */
async function reportError(chatId: number, user: U, e: unknown) {
  if (e instanceof ApiError) {
    const ex = e.extra ?? {};
    if (e.code === "QUOTA_EXCEEDED")
      return void (await send(chatId, bt(user.locale, "quota", { used: String(ex.used), limit: String(ex.limit) }), { reply_markup: upgradeKb(user.locale) }));
    if (e.code === "FEATURE_LOCKED")
      return void (await send(chatId, bt(user.locale, "needPlan", { plan: String(ex.requiredPlan ?? "Pro") }), { reply_markup: upgradeKb(user.locale) }));
    if (e.code === "AI_NOT_CONFIGURED") return void (await send(chatId, bt(user.locale, "aiNotConfigured")));
    if (e.code === "AI_ERROR" || e.code === "AI_RATE_LIMIT") return void (await send(chatId, bt(user.locale, "aiError")));
  }
  console.error("[bot] error", e);
  await send(chatId, bt(user.locale, "aiError"));
}

/* ───────── features ───────── */

async function runTool(chatId: number, user: U, toolId: string, text: string) {
  const def = BOT_TOOLS[toolId];
  const tool = TOOL_MAP[toolId];
  if (!def || !tool) return;
  const gen = await withLiveReply(chatId, (onText) => generateWithTool(user, toolId, { [def.field]: text }, L(user), onText));
  const header = `<b>${escapeHtml(tool.name[L(user)])}</b>: ${escapeHtml(gen.title)}\n\n`;
  await sendLong(chatId, header + mdToTelegramHtml(gen.output), {
    inline_keyboard: [
      [
        { text: bt(user.locale, "btnAgain"), callback_data: `again:${gen.id}` },
        { text: bt(user.locale, "btnSave"), callback_data: `save:${gen.id}` },
      ],
      [{ text: bt(user.locale, "btnOpenResult"), web_app: { url: webAppUrl(`/tools/${toolId}?g=${gen.id}`) } }],
    ],
  });
}

async function chatReply(chatId: number, user: U, content: string) {
  // Quota, conversation and history are independent lookups: run them together.
  const savedConvId = user.botConversationId;
  const [, convExists, recent] = await Promise.all([
    assertQuota(user),
    savedConvId
      ? db.query.conversations.findFirst({ where: eq(schema.conversations.id, savedConvId), columns: { id: true } }).then(Boolean)
      : Promise.resolve(false),
    savedConvId
      ? db
          .select({ role: schema.messages.role, content: schema.messages.content })
          .from(schema.messages)
          .where(eq(schema.messages.conversationId, savedConvId))
          .orderBy(desc(schema.messages.createdAt))
          .limit(16)
      : Promise.resolve([]),
  ]);
  const history = convExists ? recent.reverse() : [];
  // A new conversation row is created while the AI is writing, not after.
  const convReady = convExists && savedConvId ? Promise.resolve(savedConvId) : newBotConversation(user);
  convReady.catch(() => {});
  const r = await withLiveReply(chatId, (onText) =>
    runAiLive(
      { userId: user.id, kind: "chat" },
      {
        system:
          CHAT_SYSTEM({ lang: L(user), niche: user.niche, brandVoice: user.brandVoice }) +
          "\nYou are replying inside a Telegram chat: keep answers compact (under ~2500 characters), avoid wide tables.",
        messages: [...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })), { role: "user", content }],
        maxTokens: 1800,
        temperature: 0.7,
      },
      onText,
    ),
  );
  let touch: Promise<unknown> = Promise.resolve();
  try {
    const convId = await convReady;
    const now = Date.now();
    await db.insert(schema.messages).values([
      { conversationId: convId, role: "user", content, createdAt: new Date(now) },
      { conversationId: convId, role: "assistant", content: r.text, createdAt: new Date(now + 1) },
    ]);
    touch = db.update(schema.conversations).set({ updatedAt: new Date() }).where(eq(schema.conversations.id, convId)).catch(() => {});
  } catch (e) {
    console.error("[bot] failed to save chat history", e);
  }
  await Promise.all([sendLong(chatId, mdToTelegramHtml(r.text)), touch]);
}

async function newBotConversation(user: U) {
  const [c] = await db.insert(schema.conversations).values({ userId: user.id, title: "Telegram" }).returning({ id: schema.conversations.id });
  await db.update(schema.users).set({ botConversationId: c.id }).where(eq(schema.users.id, user.id));
  return c.id;
}

async function showPlan(chatId: number, user: U) {
  const usage = await getUsageSummary(user);
  const expires = user.planExpiresAt ? bt(user.locale, "planExpires", { date: user.planExpiresAt.toISOString().slice(0, 10) }) : "";
  let text = bt(user.locale, "planInfo", { plan: escapeHtml(user.plan.name), used: usage.used, limit: usage.limit, expires });
  const rows: Record<string, unknown>[][] = [];
  const plans = await db.select().from(schema.plans).where(eq(schema.plans.isActive, true)).orderBy(asc(schema.plans.sortOrder));
  const stars = getPaymentProvider().id === "stars";
  const upgrades = plans.filter((p) => p.code !== "FREE");
  if (upgrades.length) text += bt(user.locale, stars ? "buyChoose" : "buyManual");
  for (const p of upgrades) {
    const m = stars ? `${p.priceStarsMonthly} ⭐/${bt(user.locale, "perMonth")}` : bt(user.locale, "perMonth");
    const y = stars ? `${p.priceStarsYearly} ⭐/${bt(user.locale, "perYear")}` : bt(user.locale, "perYear");
    rows.push([
      { text: `${p.name}: ${m}`, callback_data: `buy:${p.code}:m` },
      { text: `${p.name}: ${y}`, callback_data: `buy:${p.code}:y` },
    ]);
  }
  rows.push([{ text: bt(user.locale, "btnOpenApp"), web_app: { url: webAppUrl("/billing") } }]);
  await send(chatId, text, { reply_markup: { inline_keyboard: rows } });
}

async function startCheckout(chatId: number, user: U, code: string, period: Period) {
  const plan = await db.query.plans.findFirst({ where: and(eq(schema.plans.code, code), eq(schema.plans.isActive, true)) });
  if (!plan || plan.code === "FREE") return;
  const provider = getPaymentProvider();
  const amount = provider.id === "stars" ? starsPrice(plan, period) : period === "yearly" ? plan.priceYearly : plan.priceMonthly;
  const [payment] = await db
    .insert(schema.payments)
    .values({
      userId: user.id,
      planId: plan.id,
      amount,
      currency: provider.id === "stars" ? "XTR" : plan.currency,
      period,
      provider: provider.id,
    })
    .returning();
  const r = await provider.createCheckout(user, plan, period, payment.id);
  if (r.kind === "invoice") {
    await send(chatId, bt(user.locale, "invoiceReady", { plan: escapeHtml(plan.name), stars: amount }), {
      reply_markup: { inline_keyboard: [[{ text: `${bt(user.locale, "btnPay")} ${amount} ⭐`, url: r.url }]] },
    });
  } else {
    await notifyAdminsOfPayment(user, plan.name, period);
    await send(chatId, bt(user.locale, "manualPending"));
  }
}

export async function notifyAdminsOfPayment(user: { name: string; username: string | null }, planName: string, period: string) {
  const admins = await db.query.users.findMany({ where: eq(schema.users.role, "ADMIN"), columns: { id: true, telegramId: true } });
  for (const a of admins) {
    await db.insert(schema.notifications).values({ userId: a.id, title: "💳 New payment request", body: `${user.name}${user.username ? ` (@${user.username})` : ""}: ${planName} / ${period}`, link: "/admin/payments" });
    await safeSend(a.telegramId, { text: `💳 ${escapeHtml(user.name)}${user.username ? ` (@${escapeHtml(user.username)})` : ""}: ${escapeHtml(planName)} / ${period}`, parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "Admin", web_app: { url: webAppUrl("/admin/payments") } }]] } });
  }
}

async function showUpcoming(chatId: number, user: U) {
  const now = new Date();
  const items = await db
    .select()
    .from(schema.calendarItems)
    .where(and(eq(schema.calendarItems.userId, user.id), gte(schema.calendarItems.date, now), lt(schema.calendarItems.date, new Date(now.getTime() + 7 * 86400_000))))
    .orderBy(asc(schema.calendarItems.date))
    .limit(15);
  const tz = process.env.APP_TIMEZONE ?? "Asia/Tashkent";
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const text = items.length
    ? `${bt(user.locale, "upcomingTitle")}\n\n` + items.map((i) => `• <b>${fmt.format(i.date)}</b>, ${escapeHtml(i.platform)} / ${escapeHtml(i.format)}\n   ${escapeHtml(i.title)}`).join("\n")
    : bt(user.locale, "upcomingEmpty");
  await send(chatId, text, { reply_markup: { inline_keyboard: [[{ text: bt(user.locale, "btnCalendar"), web_app: { url: webAppUrl("/calendar") } }]] } });
}

async function adminStats(chatId: number, user: U) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [[users], [fresh], [subs], [aiToday], [pending]] = await Promise.all([
    db.select({ n: count() }).from(schema.users),
    db.select({ n: count() }).from(schema.users).where(gte(schema.users.createdAt, today)),
    db.select({ n: count() }).from(schema.subscriptions).where(eq(schema.subscriptions.status, "ACTIVE")),
    db.select({ n: count() }).from(schema.aiRequests).where(gte(schema.aiRequests.createdAt, today)),
    db.select({ n: count() }).from(schema.payments).where(eq(schema.payments.status, "PENDING")),
  ]);
  // Speed check for the owner: database round trip, server region and the AI model in use.
  const t0 = Date.now();
  await db.execute(sql`select 1`);
  const dbMs = Date.now() - t0;
  const ai = providerStatus();
  const speed = `\n\n⚡ DB: ${dbMs} ms · ${process.env.VERCEL_REGION ?? "server"} · AI: ${escapeHtml(ai.model || ai.provider)}`;
  await send(chatId, bt(user.locale, "adminStats", { users: users.n, today: fresh.n, subs: subs.n, ai: aiToday.n, pending: pending.n }) + speed, {
    reply_markup: { inline_keyboard: [[{ text: "Admin", web_app: { url: webAppUrl("/admin") } }]] },
  });
}

async function handleInvite(chatId: number, user: U, code: string) {
  const inv = await findInvite(code);
  if (!inv) return send(chatId, bt(user.locale, "teamInvalid"));
  const roleName = inv.role === "VIEWER" ? "Viewer" : "Editor";
  await send(chatId, bt(user.locale, "teamInvite", { team: escapeHtml(inv.team.name), role: roleName }), {
    reply_markup: {
      inline_keyboard: [[
        { text: bt(user.locale, "btnAccept"), callback_data: `join:${code}` },
        { text: bt(user.locale, "btnDecline"), callback_data: "menu" },
      ]],
    },
  });
}

/** Downloads a voice/audio file from Telegram and transcribes it to text. */
async function transcribeVoice(user: U, fileId: string, mime: string) {
  const f = await tg<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!f.file_path) throw new Error("no file_path");
  const res = await fetch(`${config.telegram.apiBase}/file/bot${config.telegram.botToken}/${f.file_path}`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  const buf = await res.arrayBuffer();
  const name = f.file_path.split("/").pop() || "voice.ogg";
  const file = new File([buf], name.endsWith(".oga") ? name.replace(/\.oga$/, ".ogg") : name, { type: mime || "audio/ogg" });
  await assertQuota(user);
  return (await transcribeToSrt({ userId: user.id, kind: "transcribe", toolId: "bot-voice" }, file, "auto", "text")).trim();
}

/* ───────── update router ───────── */

type TgMessage = {
  message_id: number;
  from?: { id: number; first_name: string; last_name?: string; username?: string; language_code?: string; is_premium?: boolean; is_bot?: boolean };
  chat: { id: number; type: string };
  text?: string;
  voice?: { file_id: string; mime_type?: string; duration?: number };
  audio?: { file_id: string; mime_type?: string };
  successful_payment?: {
    currency: string;
    total_amount: number;
    invoice_payload: string;
    telegram_payment_charge_id: string;
    is_recurring?: boolean;
    is_first_recurring?: boolean;
    subscription_expiration_date?: number;
  };
};

export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: NonNullable<TgMessage["from"]>; message?: { message_id: number; chat: { id: number; type: string } }; data?: string };
  pre_checkout_query?: { id: string; from: { id: number }; currency: string; total_amount: number; invoice_payload: string };
  my_chat_member?: { chat: { id: number; type: string }; from: { id: number }; new_chat_member: { status: string } };
};

/** One query for returning users (the common case); the profile is refreshed only when it changed. */
async function ensureUser(from: NonNullable<TgMessage["from"]>) {
  const user = await getUserByTelegramId(from.id);
  if (!user) {
    await upsertTelegramUser(from);
    return getUserByTelegramId(from.id);
  }
  return refreshTelegramProfile(user, from);
}

export async function handleUpdate(update: TgUpdate) {
  if (update.pre_checkout_query) return handlePreCheckout(update.pre_checkout_query);

  if (update.my_chat_member && update.my_chat_member.chat.type === "private") {
    const blocked = ["kicked", "left"].includes(update.my_chat_member.new_chat_member.status);
    await db.update(schema.users).set({ botBlocked: blocked }).where(eq(schema.users.telegramId, update.my_chat_member.from.id));
    return;
  }

  if (update.callback_query) return handleCallback(update.callback_query);

  const msg = update.message;
  if (!msg || !msg.from || msg.from.is_bot || msg.chat.type !== "private") return;
  const user = await ensureUser(msg.from);
  if (!user) return;
  const chatId = msg.chat.id;
  if (user.botBlocked) await db.update(schema.users).set({ botBlocked: false }).where(eq(schema.users.id, user.id));
  if (user.status === "BLOCKED") return void (await send(chatId, bt(user.locale, "blocked")));

  if (msg.successful_payment) return handleSuccessfulPayment(user, msg.successful_payment);

  const settings = await getSettings();
  if (settings.maintenanceMode && user.role !== "ADMIN") return void (await send(chatId, bt(user.locale, "maintenance")));

  let text = msg.text?.trim() ?? "";

  // Voice → text (Pro), then treated as a normal message.
  if (!text && (msg.voice || msg.audio)) {
    if (!hasFeature(user, "transcribe")) return void (await send(chatId, bt(user.locale, "voiceNeedsPlan")));
    if (!transcriptionAvailable()) return void (await send(chatId, bt(user.locale, "voiceUnavailable")));
    if (tooFast(msg.from.id)) return void (await send(chatId, bt(user.locale, "slowDown")));
    try {
      const media = (msg.voice ?? msg.audio)!;
      text = await withTyping(chatId, () => transcribeVoice(user, media.file_id, media.mime_type ?? ""));
      if (!text) return void (await send(chatId, bt(user.locale, "unsupported")));
      await send(chatId, bt(user.locale, "voiceHeard", { text: escapeHtml(text.slice(0, 500)) }));
    } catch (e) {
      return void (await reportError(chatId, user, e));
    }
  }
  if (!text) return void (await send(chatId, bt(user.locale, "unsupported")));

  // Commands
  if (text.startsWith("/")) {
    const [cmdRaw, ...args] = text.split(/\s+/);
    const cmd = cmdRaw.split("@")[0].toLowerCase();
    const arg = args.join(" ");
    switch (cmd) {
      case "/start":
        if (arg.startsWith("team_")) return void (await handleInvite(chatId, user, arg.slice(5)));
        await setState(user.id, null);
        return void (await send(chatId, bt(user.locale, "welcome", { name: escapeHtml(user.name.split(" ")[0]) }), { reply_markup: mainMenu(user.locale) }));
      case "/menu":
        await setState(user.id, null);
        return void (await send(chatId, bt(user.locale, "menu"), { reply_markup: mainMenu(user.locale) }));
      case "/help":
        return void (await send(chatId, bt(user.locale, "help")));
      case "/app":
        return void (await send(chatId, "AI CONTENT", { reply_markup: { inline_keyboard: [[{ text: bt(user.locale, "btnOpenApp"), web_app: { url: webAppUrl("/") } }]] } }));
      case "/new":
        await db.update(schema.users).set({ botConversationId: null, botState: { mode: "chat" } }).where(eq(schema.users.id, user.id));
        return void (await send(chatId, bt(user.locale, "newChatDone")));
      case "/plan":
        return void (await showPlan(chatId, user));
      case "/calendar":
        return void (await showUpcoming(chatId, user));
      case "/lang":
        return void (await send(chatId, bt(user.locale, "langChoose"), { reply_markup: langKb() }));
      case "/stats":
        if (user.role === "ADMIN") return void (await adminStats(chatId, user));
        return;
      default:
        return void (await send(chatId, bt(user.locale, "help")));
    }
  }

  if (text.length > 8000) return void (await send(chatId, bt(user.locale, "tooLong")));
  if (tooFast(msg.from.id)) return void (await send(chatId, bt(user.locale, "slowDown")));

  try {
    const state = user.botState;
    if (state?.mode === "tool" && state.toolId && BOT_TOOLS[state.toolId]) {
      await setState(user.id, { mode: "chat" });
      await runTool(chatId, user, state.toolId, text);
    } else {
      await chatReply(chatId, user, text);
    }
  } catch (e) {
    await reportError(chatId, user, e);
  }
}

function langKb(): Kb {
  return {
    inline_keyboard: [[
      { text: "O‘zbekcha", callback_data: "lang:uz" },
      { text: "Русский", callback_data: "lang:ru" },
      { text: "English", callback_data: "lang:en" },
    ]],
  };
}

async function handleCallback(cq: NonNullable<TgUpdate["callback_query"]>) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) }).catch(() => {});
  const chatId = cq.message?.chat.id;
  if (!chatId || cq.message?.chat.type !== "private") return answer();
  const user = await ensureUser(cq.from);
  if (!user) return answer();
  if (user.status === "BLOCKED") return answer(bt(user.locale, "blocked"), true);
  const data = cq.data ?? "";
  const [kind, a, b] = data.split(":");

  try {
    switch (kind) {
      case "menu":
        await answer();
        await setState(user.id, null);
        return void (await send(chatId, bt(user.locale, "menu"), { reply_markup: mainMenu(user.locale) }));
      case "t": {
        const def = BOT_TOOLS[a];
        const tool = TOOL_MAP[a];
        if (!def || !tool) return answer();
        if (!hasFeature(user, tool.feature)) {
          await answer();
          return void (await send(chatId, bt(user.locale, "needPlan", { plan: minPlanFor(tool.feature as Feature) }), { reply_markup: upgradeKb(user.locale) }));
        }
        await setState(user.id, { mode: "tool", toolId: a });
        await answer();
        return void (await send(chatId, bt(user.locale, "askTopic", { tool: escapeHtml(tool.name[L(user)]), example: escapeHtml(bt(user.locale, def.example)) }), {
          reply_markup: { inline_keyboard: [[{ text: bt(user.locale, "btnCancel"), callback_data: "cancel" }]] },
        }));
      }
      case "cancel":
        await setState(user.id, { mode: "chat" });
        return void (await answer(bt(user.locale, "cancelled")));
      case "chat":
        await setState(user.id, { mode: "chat" });
        await answer();
        return void (await send(chatId, bt(user.locale, "chatMode"), { reply_markup: { inline_keyboard: [[{ text: bt(user.locale, "btnNewChat"), callback_data: "new" }]] } }));
      case "new":
        await db.update(schema.users).set({ botConversationId: null, botState: { mode: "chat" } }).where(eq(schema.users.id, user.id));
        await answer();
        return void (await send(chatId, bt(user.locale, "newChatDone")));
      case "cal":
        await answer();
        return void (await showUpcoming(chatId, user));
      case "plan":
        await answer();
        return void (await showPlan(chatId, user));
      case "buy":
        await answer();
        return void (await startCheckout(chatId, user, a, b === "y" ? "yearly" : "monthly"));
      case "lang":
        if (["uz", "ru", "en"].includes(a)) {
          await db.update(schema.users).set({ locale: a, outputLanguage: a }).where(eq(schema.users.id, user.id));
          await answer(bt(a, "langSet"));
          return void (await send(chatId, bt(a, "menu"), { reply_markup: mainMenu(a) }));
        }
        await answer();
        return void (await send(chatId, bt(user.locale, "langChoose"), { reply_markup: langKb() }));
      case "save": {
        if (!hasFeature(user, "save")) return answer(bt(user.locale, "needPlan", { plan: minPlanFor("save") }), true);
        const gen = await db.query.generations.findFirst({ where: and(eq(schema.generations.id, a), eq(schema.generations.userId, user.id)) });
        if (!gen) return answer();
        await db.insert(schema.savedIdeas).values({ userId: user.id, title: gen.title, content: gen.output, tags: [gen.category, "telegram"], generationId: gen.id });
        await db.update(schema.generations).set({ isFavorite: true }).where(eq(schema.generations.id, gen.id));
        return void (await answer(bt(user.locale, "saved")));
      }
      case "again": {
        const gen = await db.query.generations.findFirst({ where: and(eq(schema.generations.id, a), eq(schema.generations.userId, user.id)) });
        if (!gen || !BOT_TOOLS[gen.toolId]) return answer();
        await answer();
        if (tooFast(cq.from.id)) return void (await send(chatId, bt(user.locale, "slowDown")));
        const field = BOT_TOOLS[gen.toolId].field;
        return void (await runTool(chatId, user, gen.toolId, String((gen.input as Record<string, string>)[field] ?? gen.title)));
      }
      case "join":
        try {
          const team = await joinTeam(user.id, a);
          await answer();
          return void (await send(chatId, bt(user.locale, "teamJoined", { team: escapeHtml(team.name) }), {
            reply_markup: { inline_keyboard: [[{ text: bt(user.locale, "btnOpenApp"), web_app: { url: webAppUrl("/team") } }]] },
          }));
        } catch (e) {
          const m = e instanceof ApiError ? e.message : "";
          return void (await answer(bt(user.locale, m === "already_in_team" ? "teamAlready" : m === "team_full" ? "teamFull" : "teamInvalid"), true));
        }
      default:
        return answer();
    }
  } catch (e) {
    await answer();
    await reportError(chatId, user, e);
  }
}

/* ───────── payments (Telegram Stars) ───────── */

async function handlePreCheckout(q: NonNullable<TgUpdate["pre_checkout_query"]>) {
  const fail = (msg: string) => tg("answerPreCheckoutQuery", { pre_checkout_query_id: q.id, ok: false, error_message: msg }).catch(() => {});
  const isUuid = /^[0-9a-f-]{36}$/i.test(q.invoice_payload);
  const payment = isUuid ? await db.query.payments.findFirst({ where: eq(schema.payments.id, q.invoice_payload), with: { user: true } }) : null;
  const locale = payment?.user.locale ?? "uz";
  if (!payment || payment.status !== "PENDING" || payment.user.telegramId !== q.from.id || payment.amount !== q.total_amount || q.currency !== "XTR") {
    return fail(bt(locale, "paymentProblem"));
  }
  await tg("answerPreCheckoutQuery", { pre_checkout_query_id: q.id, ok: true });
}

async function handleSuccessfulPayment(user: U, sp: NonNullable<TgMessage["successful_payment"]>) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(sp.invoice_payload);
  const original = isUuid ? await db.query.payments.findFirst({ where: eq(schema.payments.id, sp.invoice_payload) }) : null;
  if (!original || original.userId !== user.id) {
    console.error("[stars] payment without matching invoice", sp.invoice_payload);
    return;
  }
  const until = sp.subscription_expiration_date ? new Date(sp.subscription_expiration_date * 1000) : undefined;
  if (sp.is_recurring && !sp.is_first_recurring && original.status === "PAID") {
    // Subscription renewal: record a new payment (deduped by charge id), extend the plan.
    const inserted = await db
      .insert(schema.payments)
      .values({
        userId: user.id,
        planId: original.planId,
        amount: sp.total_amount,
        currency: sp.currency,
        period: original.period,
        provider: "stars",
        providerRef: sp.telegram_payment_charge_id,
        status: "PAID",
      })
      .onConflictDoNothing()
      .returning({ id: schema.payments.id });
    if (!inserted.length) return;
    await activatePlan({ userId: user.id, planId: original.planId, period: original.period as Period, provider: "stars", providerRef: original.providerRef, until });
    return;
  }
  await activatePlan({
    userId: user.id,
    planId: original.planId,
    period: original.period as Period,
    provider: "stars",
    providerRef: sp.telegram_payment_charge_id,
    paymentId: original.id,
    until,
  });
}
