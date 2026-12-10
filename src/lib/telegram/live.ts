import "server-only";
import { tg, TelegramError } from "./api";
import { mdToTelegramHtml, splitMessage } from "./format";

/** Off after Telegram says the method doesn't exist (old Bot API server), or with TELEGRAM_DRAFTS=off. */
let draftsAvailable = process.env.TELEGRAM_DRAFTS !== "off";

const DRAFT_EVERY_MS = 900; // how often the visible draft is refreshed while text is arriving
const KEEPALIVE_MS = 20_000; // drafts disappear after ~30 s, so long waits re-send the same draft
const TICK_MS = 200;

const stripTags = (html: string) =>
  html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Shows the AI answer in the chat while it is being written (Bot API sendMessageDraft).
 * Right away the user sees Telegram's "Thinking…" placeholder, then the text grows as the model writes it.
 * The final message is still sent with sendMessage, which replaces the draft.
 * If drafts aren't available the classic "typing…" status is shown instead.
 */
export function liveReply(chatId: number) {
  const draftId = 1 + Math.floor(Math.random() * 2_000_000_000);
  let text = "";
  let shownLength = -1;
  let lastAt = 0;
  let pauseUntil = 0;
  let inflight: Promise<void> | null = null;
  let useDrafts = draftsAvailable;
  let closed = false;
  let typingTimer: ReturnType<typeof setInterval> | null = null;

  const typing = () => void tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
  const startTyping = () => {
    if (typingTimer || closed) return;
    typing();
    typingTimer = setInterval(typing, 4500);
  };
  // A "typing" action would replace the draft on screen, so it stops once a draft is shown.
  const stopTyping = () => {
    if (typingTimer) clearInterval(typingTimer);
    typingTimer = null;
  };

  /** The part of the answer that fits one message: the tail, because that's where the text is growing. */
  const preview = () => {
    if (!text.trim()) return "";
    const parts = splitMessage(mdToTelegramHtml(text), 3800);
    return parts[parts.length - 1];
  };

  async function push() {
    const length = text.length;
    const html = preview();
    try {
      await tg("sendMessageDraft", { chat_id: chatId, draft_id: draftId, text: html, ...(html ? { parse_mode: "HTML" } : {}) });
      shownLength = length;
      stopTyping();
    } catch (e) {
      const err = e instanceof TelegramError ? e : null;
      if (err?.code === 429) {
        pauseUntil = Date.now() + 3000;
        return;
      }
      if (err?.code === 400 && html && /pars|entit|tag/i.test(err.description)) {
        // Half-written Markdown that Telegram can't parse: show it as plain text this time.
        await tg("sendMessageDraft", { chat_id: chatId, draft_id: draftId, text: stripTags(html).slice(0, 4000) })
          .then(() => {
            shownLength = length;
            stopTyping();
          })
          .catch(() => {});
        return;
      }
      if (err?.code === 400 && !html) {
        // No "Thinking…" placeholder on this client/server: show typing until the first words arrive.
        shownLength = length;
        startTyping();
        return;
      }
      // Drafts don't work for this bot (old Bot API server, not allowed…): use "typing…" from now on.
      useDrafts = false;
      draftsAvailable = false;
      console.warn("[bot] live drafts unavailable, using typing:", err?.description ?? (e as Error).message);
      startTyping();
    } finally {
      lastAt = Date.now();
    }
  }

  const timer = setInterval(() => {
    if (closed || !useDrafts || inflight) return;
    const now = Date.now();
    if (now < pauseUntil) return;
    const changed = text.length !== shownLength && now - lastAt >= DRAFT_EVERY_MS;
    const stale = now - lastAt >= KEEPALIVE_MS;
    if (changed || stale) inflight = push().finally(() => void (inflight = null));
  }, TICK_MS);

  if (useDrafts) inflight = push().finally(() => void (inflight = null));
  else startTyping();

  return {
    /** Pass as the onText callback of runAiLive / generateWithTool. */
    update: (_delta: string, full: string) => {
      text = full;
    },
    /** Stops refreshing. Call before sending the final message. */
    async close() {
      closed = true;
      clearInterval(timer);
      stopTyping();
      // Let the last draft land before the real message (so it can't reappear after it), but never wait long.
      if (inflight) await Promise.race([inflight.catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    },
  };
}

/** Runs `work` with a live preview in the chat; the preview stops before `work`'s result is used. */
export async function withLiveReply<T>(chatId: number, work: (onText: (delta: string, full: string) => void) => Promise<T>): Promise<T> {
  const live = liveReply(chatId);
  try {
    return await work(live.update);
  } finally {
    await live.close();
  }
}
