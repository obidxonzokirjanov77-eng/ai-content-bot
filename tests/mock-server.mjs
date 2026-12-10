/**
 * Local mock of external APIs used ONLY for automated tests (never in production):
 *  - OpenAI-compatible  POST /v1/chat/completions (stream + non-stream), POST /v1/audio/transcriptions
 *  - Anthropic          POST /v1/messages (stream + non-stream)
 *  - Gemini             POST /gemini/models/:model:generateContent | :streamGenerateContent
 *  - YouTube Data API   GET  /youtube/v3/videos | channels | playlistItems
 *  - Google Trends RSS  GET  /trends/rss?geo=XX
 *  - Telegram Bot API   POST /bot<token>/<method>, GET /file/bot<token>/<path>  (chat_id 999 answers 403 "bot was blocked")
 * It mirrors the real wire formats so the app's provider code is exercised end-to-end.
 * Every request is recorded and can be read back via GET /__log.
 */
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 4010);
const log = [];

function reply(prompt, system) {
  if (prompt.includes("FAIL_PLEASE")) return null;
  if (system.includes("ONLY a valid JSON object")) {
    const start = (prompt.match(/starting (\d{4}-\d{2}-\d{2})/) ?? [])[1] ?? new Date().toISOString().slice(0, 10);
    const d = (n) => {
      const x = new Date(`${start}T00:00:00Z`);
      x.setUTCDate(x.getUTCDate() + n);
      return x.toISOString().slice(0, 10);
    };
    return "```json\n" + JSON.stringify({
      summary: "Haftalik reja: ta’lim + sahna ortidagi kontent.",
      pillars: ["Ta’lim", "Sahna ortida", "Mijoz natijalari"],
      items: [
        { date: d(0), time: "19:00", platform: "instagram", format: "reels", title: "3 ta xato", hook: "Siz ham shunday qilasizmi?", description: "Close-up kadrlar" },
        { date: d(2), time: "18:30", platform: "instagram", format: "carousel", title: "Qo‘llanma", hook: "Saqlab qo‘ying", description: "5 slayd" },
        { date: d(4), time: "20:00", platform: "tiktok", format: "short", title: "Sahna ortida", hook: "Bir kunim", description: "POV formatda" },
      ],
    }) + "\n```";
  }
  if (system.includes("valid SRT")) {
    return "1\n00:00:00,000 --> 00:00:02,500\nSalom, bugun latte tayyorlaymiz\n\n2\n00:00:02,500 --> 00:00:05,000\nKofe-mashinasiz\n";
  }
  const lang = /Write the ENTIRE answer in (\w+)/.exec(system)?.[1] ?? (/reply in the language/.test(system) ? "chat" : "?");
  const firstLine = prompt.split("\n").find((l) => l.trim()) ?? "";
  return `## Mock javob (${lang})\n\n- So‘rov: ${firstLine.slice(0, 120)}\n- Bu matn test serveridan keldi.\n\n| # | Kadr |\n|---|---|\n| 1 | Close-up |\n`;
}

function body(req) {
  return new Promise((res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => res(Buffer.concat(chunks)));
  });
}

function json(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

async function sse(res, events, delay = 15) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  for (const e of events) {
    res.write(e);
    await new Promise((r) => setTimeout(r, delay));
  }
  res.end();
}

const chunk = (s, n = 12) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, "g")) ?? [];

const VIDEOS = Array.from({ length: 6 }, (_, i) => ({
  id: `vid${i}`,
  snippet: {
    title: `Trend video ${i + 1}`,
    channelTitle: `Kanal ${i + 1}`,
    channelId: `UC${"x".repeat(22)}`,
    publishedAt: new Date(Date.now() - i * 3 * 86400_000).toISOString(),
    tags: ["uz", "trend"],
    thumbnails: { medium: { url: `https://i.ytimg.com/vi/vid${i}/mqdefault.jpg` } },
  },
  statistics: { viewCount: String(100000 * (6 - i)), likeCount: String(5000 * (6 - i)), commentCount: String(300 * (6 - i)) },
  contentDetails: { duration: i % 2 ? "PT45S" : "PT8M12S" },
}));

const RSS = (geo) => `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:atom="http://www.w3.org/2005/Atom" xmlns:ht="https://trends.google.com/trending/rss" version="2.0">
<channel><title>Daily Search Trends</title>
<item><title>кредит</title><ht:approx_traffic>500+</ht:approx_traffic><pubDate>Mon, 07 Dec 2026 22:40:00 -0800</pubDate>
<ht:news_item><ht:news_item_title>Yangi kredit qoidalari (${geo})</ht:news_item_title><ht:news_item_url>https://example.com/a</ht:news_item_url><ht:news_item_source>Kun.uz</ht:news_item_source></ht:news_item>
<ht:news_item><ht:news_item_title>Second &amp; news</ht:news_item_title><ht:news_item_url>https://example.com/b</ht:news_item_url><ht:news_item_source>Gazeta.uz</ht:news_item_source></ht:news_item>
</item>
<item><title>Yangi yil 2027</title><ht:approx_traffic>1000+</ht:approx_traffic><pubDate>Mon, 07 Dec 2026 20:00:00 -0800</pubDate>
<ht:news_item><ht:news_item_title>Bayram tadbirlari</ht:news_item_title><ht:news_item_url>https://example.com/c</ht:news_item_url><ht:news_item_source>Daryo</ht:news_item_source></ht:news_item>
</item>
</channel></rss>`;

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const raw = await body(req);
    const entry = { method: req.method, path: url.pathname, query: url.search, headers: { authorization: req.headers.authorization, "x-api-key": req.headers["x-api-key"], "x-goog-api-key": req.headers["x-goog-api-key"], "anthropic-version": req.headers["anthropic-version"] } };
    let parsed = null;
    try {
      parsed = raw.length && req.headers["content-type"]?.includes("json") ? JSON.parse(raw.toString()) : null;
    } catch {}
    entry.body = parsed;
    log.push(entry);
    if (log.length > 500) log.shift();

    if (url.pathname === "/__log") return json(res, 200, log);
    if (url.pathname === "/__reset") {
      log.length = 0;
      return json(res, 200, { ok: true });
    }

    // Telegram Bot API
    const tgm = url.pathname.match(/^\/bot([^/]+)\/(\w+)$/);
    if (tgm) {
      if (tgm[1] !== "123456:TEST") return json(res, 401, { ok: false, error_code: 401, description: "Unauthorized" });
      const method = tgm[2];
      let params = parsed;
      if (!params && req.headers["content-type"]?.includes("multipart")) {
        const txt = raw.toString("latin1");
        params = { multipart: true, chat_id: Number((txt.match(/name="chat_id"\r\n\r\n(\d+)/) ?? [])[1]), filename: (txt.match(/filename="([^"]+)"/) ?? [])[1], hasSrt: txt.includes("-->") };
      }
      entry.tg = { method, params };
      if (params?.chat_id === 999) return json(res, 403, { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" });
      // chat 998: a Bot API server without live drafts.
      if (params?.chat_id === 998 && method === "sendMessageDraft") return json(res, 404, { ok: false, error_code: 404, description: "Not Found: method not found" });
      if (method === "sendMessage" && typeof params?.text === "string" && params.parse_mode === "HTML" && /<(?!\/?(b|i|code|pre|a|blockquote)\b)[a-z]/i.test(params.text)) {
        return json(res, 400, { ok: false, error_code: 400, description: "Bad Request: can't parse entities" });
      }
      const results = {
        sendMessage: { message_id: Math.floor(Math.random() * 1e6), chat: { id: params?.chat_id } },
        sendDocument: { message_id: 1 },
        createInvoiceLink: "https://t.me/$TESTINVOICE",
        getFile: { file_id: params?.file_id, file_path: "voice/file_1.oga", file_size: 2048 },
        getMe: { id: 123456, is_bot: true, first_name: "AI CONTENT", username: "aicontent_test_bot" },
      };
      return json(res, 200, { ok: true, result: results[method] ?? true });
    }
    if (url.pathname.startsWith("/file/bot123456:TEST/")) {
      res.writeHead(200, { "content-type": "audio/ogg" });
      return res.end(Buffer.alloc(1024, 1));
    }

    // OpenAI-compatible
    if (url.pathname === "/v1/chat/completions") {
      if (req.headers.authorization !== "Bearer test-key") return json(res, 401, { error: { message: "bad key" } });
      const sys = parsed.messages.find((m) => m.role === "system")?.content ?? "";
      const last = parsed.messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
      const text = reply(last, sys);
      if (text === null) return json(res, 500, { error: { message: "mock failure" } });
      if (!parsed.stream) {
        return json(res, 200, { choices: [{ message: { role: "assistant", content: text } }], usage: { prompt_tokens: 120, completion_tokens: 80 } });
      }
      const evs = chunk(text).map((c) => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
      evs.push(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 60 } })}\n\n`, "data: [DONE]\n\n");
      // "SLOW_STREAM" in the prompt: a slow model, so tests can watch the answer appear piece by piece.
      return sse(res, evs, last.includes("SLOW_STREAM") ? 150 : 15);
    }
    if (url.pathname === "/v1/audio/transcriptions") {
      if (req.headers.authorization !== "Bearer test-key") return json(res, 401, { error: { message: "bad key" } });
      const body = raw.toString("latin1");
      const fmt = (body.match(/name="response_format"\r\n\r\n(\w+)/) ?? [])[1];
      res.writeHead(fmt ? 200 : 400, { "content-type": "text/plain" });
      if (fmt === "text") return res.end("Kofeynya uchun Reels g‘oyasi kerak");
      return res.end(fmt ? "1\n00:00:00,000 --> 00:00:01,800\nTranskripsiya testi\n" : "bad request");
    }

    // Anthropic
    if (url.pathname === "/v1/messages") {
      if (req.headers["x-api-key"] !== "test-anthropic" || req.headers["anthropic-version"] !== "2023-06-01") return json(res, 401, { type: "error" });
      const last = parsed.messages.at(-1)?.content ?? "";
      const text = reply(last, parsed.system ?? "");
      if (text === null) return json(res, 500, { type: "error", error: { message: "mock failure" } });
      if (!parsed.stream) {
        return json(res, 200, { content: [{ type: "text", text }], usage: { input_tokens: 111, output_tokens: 77 } });
      }
      const evs = [`event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { usage: { input_tokens: 111 } } })}\n\n`];
      for (const c of chunk(text)) evs.push(`event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: c } })}\n\n`);
      evs.push(`event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", usage: { output_tokens: 77 } })}\n\n`, `event: message_stop\ndata: {"type":"message_stop"}\n\n`);
      return sse(res, evs);
    }

    // Gemini
    const gm = url.pathname.match(/^\/gemini\/models\/([^:]+):(generateContent|streamGenerateContent)$/);
    if (gm) {
      if (req.headers["x-goog-api-key"] !== "test-gemini") return json(res, 403, { error: { message: "bad key" } });
      // An overloaded model, like Gemini at busy hours.
      if (gm[1].includes("busy")) {
        return json(res, 503, { error: { code: 503, message: "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.", status: "UNAVAILABLE" } });
      }
      // A model that starts writing and then stalls (Gemini at busy hours), to hit the time limit mid-answer.
      if (gm[1].includes("slow") && gm[2] === "streamGenerateContent") {
        res.writeHead(200, { "content-type": "text/event-stream" });
        res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Boshlanishi yozildi. ".repeat(30) }] } }] })}\r\n\r\n`);
        setTimeout(() => res.end(), 4000);
        return;
      }
      // A model that spends its whole budget thinking and writes no answer text.
      if (gm[1].includes("empty")) {
        const frame = { candidates: [{ content: { parts: [{ text: "planning…", thought: true }] }, finishReason: "MAX_TOKENS" }] };
        if (gm[2] === "generateContent") return json(res, 200, frame);
        return sse(res, [`data: ${JSON.stringify(frame)}\r\n\r\n`]);
      }
      // A model that doesn't accept the thinking setting (the app must retry without it).
      if (gm[1].includes("nothink") && parsed.generationConfig?.thinkingConfig) {
        return json(res, 400, { error: { code: 400, message: "Thinking level is not supported for this model.", status: "INVALID_ARGUMENT" } });
      }
      const last = parsed.contents.at(-1)?.parts?.[0]?.text ?? "";
      const text = reply(last, parsed.systemInstruction?.parts?.[0]?.text ?? "");
      if (text === null) return json(res, 500, { error: { message: "mock failure" } });
      const frame = (t, usage) => ({ candidates: [{ content: { parts: [{ text: t }] } }], ...(usage ? { usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 50 } } : {}) });
      if (gm[2] === "generateContent") return json(res, 200, frame(text, true));
      const parts = chunk(text, 20);
      return sse(res, parts.map((c, i) => `data: ${JSON.stringify(frame(c, i === parts.length - 1))}\r\n\r\n`));
    }

    // YouTube
    if (url.pathname.startsWith("/youtube/v3/")) {
      if (url.searchParams.get("key") !== "test-yt-key") return json(res, 403, { error: { message: "API key not valid" } });
      const ep = url.pathname.slice("/youtube/v3/".length);
      if (ep === "videos" && url.searchParams.get("chart") === "mostPopular") return json(res, 200, { items: VIDEOS });
      if (ep === "videos") {
        const ids = (url.searchParams.get("id") ?? "").split(",");
        return json(res, 200, { items: VIDEOS.filter((v) => ids.includes(v.id)) });
      }
      if (ep === "channels") {
        if (url.searchParams.get("forHandle") === "@notfound") return json(res, 200, { items: [] });
        return json(res, 200, {
          items: [{ id: `UC${"a".repeat(22)}`, snippet: { title: "Test Channel", customUrl: "@testchannel", description: "desc", thumbnails: { medium: { url: "https://yt3.ggpht.com/x" } } }, statistics: { subscriberCount: "125000", viewCount: "9800000", videoCount: "340" }, contentDetails: { relatedPlaylists: { uploads: "UUuploads" } } }],
        });
      }
      if (ep === "playlistItems") return json(res, 200, { items: VIDEOS.map((v) => ({ contentDetails: { videoId: v.id } })) });
      return json(res, 404, {});
    }

    // Google Trends RSS
    if (url.pathname === "/trends/rss") {
      res.writeHead(200, { "content-type": "application/rss+xml; charset=utf-8" });
      return res.end(RSS(url.searchParams.get("geo") ?? "UZ"));
    }

    json(res, 404, { error: "not mocked" });
  })
  .listen(PORT, "127.0.0.1", () => console.log(`mock on :${PORT}`));
