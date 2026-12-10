/**
 * Bot registration with Telegram: webhook, command list (uz/ru/en), descriptions and the menu button
 * that opens the Mini App. Idempotent — safe to run on every server start. No server-only imports
 * so the CLI script (scripts/telegram-setup.ts) can reuse it.
 */
type Opts = { token: string; apiBase: string; appUrl: string; secret: string; log?: (line: string) => void };

const COMMANDS = {
  uz: [["menu", "Asosiy menyu"], ["app", "Ilovani ochish"], ["new", "Yangi AI suhbat"], ["calendar", "Yaqin rejalar"], ["plan", "Tarif va to‘lov"], ["lang", "Til"], ["help", "Yordam"]],
  ru: [["menu", "Главное меню"], ["app", "Открыть приложение"], ["new", "Новый AI-чат"], ["calendar", "Ближайшие планы"], ["plan", "Тариф и оплата"], ["lang", "Язык"], ["help", "Помощь"]],
  en: [["menu", "Main menu"], ["app", "Open the app"], ["new", "New AI chat"], ["calendar", "Upcoming plans"], ["plan", "Plan and billing"], ["lang", "Language"], ["help", "Help"]],
} as const;

const DESCRIPTION = {
  uz: ["Reels, TikTok va Shorts uchun g‘oya, ssenariy, caption va kontent reja yozadigan AI yordamchi.", "AI yordamchi: g‘oyalar, ssenariylar, kontent reja"],
  ru: ["AI-помощник: идеи для Reels, TikTok и Shorts, сценарии, подписи и контент-план.", "AI-помощник для контента"],
  en: ["AI assistant for creators: Reels, TikTok and Shorts ideas, scripts, captions and content plans.", "AI content assistant"],
} as const;

export async function setupTelegramBot({ token, apiBase, appUrl, secret, log = console.log }: Opts) {
  const base = apiBase.replace(/\/$/, "");
  const url = appUrl.replace(/\/$/, "");
  let ok = true;
  const call = async (method: string, params: Record<string, unknown>) => {
    try {
      const res = await fetch(`${base}/bot${token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(15_000),
      });
      const j = (await res.json()) as { ok: boolean; description?: string; result?: unknown };
      if (!j.ok) {
        ok = false;
        log(`✗ ${method}: ${j.description}`);
      }
      return j;
    } catch (e) {
      ok = false;
      log(`✗ ${method}: ${(e as Error).message}`);
      return { ok: false };
    }
  };
  const me = (await call("getMe", {})) as { ok: boolean; result?: { username?: string } };
  if (!me.ok) return { ok: false };
  await call("setWebhook", {
    url: `${url}/api/telegram/webhook`,
    ...(secret ? { secret_token: secret } : {}),
    allowed_updates: ["message", "callback_query", "pre_checkout_query", "my_chat_member"],
  });
  await call("setMyCommands", { commands: COMMANDS.uz.map(([command, description]) => ({ command, description })) });
  for (const lang of ["uz", "ru", "en"] as const) {
    await call("setMyCommands", { commands: COMMANDS[lang].map(([command, description]) => ({ command, description })), language_code: lang });
    await call("setMyDescription", { description: DESCRIPTION[lang][0], language_code: lang });
    await call("setMyShortDescription", { short_description: DESCRIPTION[lang][1], language_code: lang });
  }
  await call("setChatMenuButton", { menu_button: { type: "web_app", text: "AI CONTENT", web_app: { url: `${url}/` } } });
  log(`${ok ? "✓" : "!"} Telegram bot @${me.result?.username ?? "?"} → ${url}/api/telegram/webhook`);
  return { ok, username: me.result?.username };
}
