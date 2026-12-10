import "server-only";
import { config, resolveModel } from "../config";

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type AiParams = {
  system: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
};
export type AiUsage = { inputTokens: number; outputTokens: number };
export type AiResult = AiUsage & { text: string };

export class AiProviderError extends Error {
  constructor(
    public kind: "not_configured" | "rate_limit" | "provider" | "timeout",
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

export interface AiProvider {
  name: string;
  model: string;
  complete(p: AiParams): Promise<AiResult>;
  /** Yields text chunks; returns usage when done. */
  stream(p: AiParams): AsyncGenerator<string, AiUsage>;
}

/* ───────── SSE reader ───────── */
async function* readSSE(res: Response): AsyncGenerator<{ event?: string; data: string }> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let event: string | undefined;
  while (true) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (e) {
      throw bodyError(e);
    }
    const { done, value } = chunk;
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, "");
      buf = buf.slice(idx + 1);
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) {
        yield { event, data: line.slice(5).trim() };
      } else if (line === "") event = undefined;
    }
  }
}

/** The time limit (or a dropped connection) can also hit while the answer is still streaming in. */
function bodyError(e: unknown) {
  const name = (e as Error)?.name;
  if (name === "TimeoutError" || name === "AbortError") return new AiProviderError("timeout", "AI provider timed out while writing the answer");
  return new AiProviderError("provider", `AI answer stream interrupted: ${(e as Error)?.message ?? e}`);
}

async function request(url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(config.ai.timeoutMs), cache: "no-store" });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new AiProviderError("timeout", "AI provider timed out");
    throw new AiProviderError("provider", `AI provider unreachable: ${(e as Error).message}`);
  }
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.text()).slice(0, 500);
    } catch {}
    if (res.status === 429) throw new AiProviderError("rate_limit", "AI provider rate limit", 429);
    // 503 = the model is overloaded right now ("high demand"): busy, not broken.
    if (res.status === 503) throw new AiProviderError("rate_limit", `AI provider overloaded (503): ${detail}`, 503);
    if (res.status === 401 || res.status === 403)
      throw new AiProviderError("not_configured", `AI provider rejected the API key (${res.status})`, res.status);
    throw new AiProviderError("provider", `AI provider error ${res.status}: ${detail}`, res.status);
  }
  return res;
}

/* ───────── Anthropic (Claude) ───────── */
function anthropic(model: string): AiProvider {
  const headers = {
    "content-type": "application/json",
    "x-api-key": config.ai.anthropicKey,
    "anthropic-version": "2023-06-01",
  };
  const body = (p: AiParams, stream: boolean) =>
    JSON.stringify({
      model,
      max_tokens: p.maxTokens ?? 2048,
      temperature: p.temperature ?? 0.8,
      system: p.system,
      messages: p.messages,
      stream,
    });
  return {
    name: "anthropic",
    model,
    async complete(p) {
      const res = await request(`${config.ai.anthropicBaseUrl}/v1/messages`, {
        method: "POST",
        headers,
        body: body(p, false),
      });
      const j = await res.json();
      const text = (j.content ?? [])
        .filter((c: { type: string }) => c.type === "text")
        .map((c: { text: string }) => c.text)
        .join("");
      return { text, inputTokens: j.usage?.input_tokens ?? 0, outputTokens: j.usage?.output_tokens ?? 0 };
    },
    async *stream(p) {
      const res = await request(`${config.ai.anthropicBaseUrl}/v1/messages`, {
        method: "POST",
        headers,
        body: body(p, true),
      });
      const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
      for await (const { data } of readSSE(res)) {
        if (!data) continue;
        let j: any;
        try {
          j = JSON.parse(data);
        } catch {
          continue;
        }
        if (j.type === "message_start") usage.inputTokens = j.message?.usage?.input_tokens ?? 0;
        else if (j.type === "content_block_delta" && j.delta?.type === "text_delta") yield j.delta.text as string;
        else if (j.type === "message_delta") usage.outputTokens = j.usage?.output_tokens ?? usage.outputTokens;
        else if (j.type === "error") throw new AiProviderError("provider", j.error?.message ?? "stream error");
      }
      return usage;
    },
  };
}

/* ───────── OpenAI & OpenAI-compatible (OpenRouter, Groq, DeepSeek, local) ───────── */
function openai(model: string): AiProvider {
  const official = config.ai.openaiBaseUrl.includes("api.openai.com");
  const headers = { "content-type": "application/json", authorization: `Bearer ${config.ai.openaiKey}` };
  const body = (p: AiParams, stream: boolean) => {
    const b: Record<string, unknown> = {
      model,
      messages: [{ role: "system", content: p.system }, ...p.messages],
      stream,
    };
    // Newer official models expect max_completion_tokens and only the default temperature.
    if (official) {
      b.max_completion_tokens = p.maxTokens ?? 2048;
      // Reasoning models (gpt-5…) think at "medium" by default; AI_THINKING=minimal|low speeds them up.
      const effort = (process.env.AI_THINKING ?? "").trim().toLowerCase();
      if (["minimal", "low", "medium", "high"].includes(effort)) b.reasoning_effort = effort;
    } else {
      b.max_tokens = p.maxTokens ?? 2048;
      b.temperature = p.temperature ?? 0.8;
    }
    if (stream) b.stream_options = { include_usage: true };
    return JSON.stringify(b);
  };
  return {
    name: "openai",
    model,
    async complete(p) {
      const res = await request(`${config.ai.openaiBaseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: body(p, false),
      });
      const j = await res.json();
      return {
        text: j.choices?.[0]?.message?.content ?? "",
        inputTokens: j.usage?.prompt_tokens ?? 0,
        outputTokens: j.usage?.completion_tokens ?? 0,
      };
    },
    async *stream(p) {
      const res = await request(`${config.ai.openaiBaseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: body(p, true),
      });
      const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
      for await (const { data } of readSSE(res)) {
        if (!data || data === "[DONE]") continue;
        let j: any;
        try {
          j = JSON.parse(data);
        } catch {
          continue;
        }
        const delta = j.choices?.[0]?.delta?.content;
        if (delta) yield delta as string;
        if (j.usage) {
          usage.inputTokens = j.usage.prompt_tokens ?? 0;
          usage.outputTokens = j.usage.completion_tokens ?? 0;
        }
      }
      return usage;
    },
  };
}

/* ───────── Google Gemini ───────── */

/**
 * Thinking depth is the main latency knob on Gemini: 3.x Flash models think at "medium" by default,
 * which adds many seconds before the first word. Content writing doesn't need deep reasoning, so we
 * ask for "low" (the lowest level every 3.x+ Flash accepts). AI_THINKING=minimal|low|medium|high|off overrides.
 */
const THINKING_LEVELS = ["minimal", "low", "medium", "high"];
const thinkingRejected = new Set<string>();

function geminiThinking(model: string): Record<string, unknown> | null {
  if (thinkingRejected.has(model)) return null;
  const env = (process.env.AI_THINKING ?? "").trim().toLowerCase();
  if (env === "off" || env === "default") return null;
  const m = model.toLowerCase();
  // Gemini 2.5 Flash / Flash-Lite: a zero budget turns thinking off.
  if (/gemini-2\.5-flash/.test(m)) return env && env !== "minimal" ? null : { thinkingBudget: 0 };
  if (!/gemini-([3-9]|\d{2})/.test(m)) return null;
  return { thinkingLevel: THINKING_LEVELS.includes(env) ? env : "low" };
}

/** Gemini 3+ is tuned for the default temperature (1.0); lower values can make it loop. */
const geminiKeepsDefaultTemperature = (model: string) => /gemini-([3-9]|\d{2})/i.test(model);

/** Gemini sometimes ends without a single word (thinking used the whole budget, or a safety stop). */
const emptyAnswer = (model: string, finish?: string, block?: string) =>
  new AiProviderError(
    "provider",
    `Empty response from AI provider (${model}: finishReason=${finish ?? "?"}${block ? `, blockReason=${block}` : ""})`,
  );

function gemini(model: string): AiProvider {
  const headers = { "content-type": "application/json", "x-goog-api-key": config.ai.geminiKey };
  const body = (p: AiParams) => {
    const thinking = geminiThinking(model);
    const generationConfig: Record<string, unknown> = {
      // Thinking tokens count against the output limit, so leave headroom for them.
      maxOutputTokens: (p.maxTokens ?? 2048) + (thinking ? 2048 : 0),
    };
    if (!geminiKeepsDefaultTemperature(model)) generationConfig.temperature = p.temperature ?? 0.8;
    if (thinking) generationConfig.thinkingConfig = thinking;
    return JSON.stringify({
      systemInstruction: { parts: [{ text: p.system }] },
      contents: p.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig,
    });
  };
  /** Sends the request; if this model rejects the thinking setting, remembers that and retries without it. */
  const call = async (url: string, p: AiParams) => {
    try {
      return await request(url, { method: "POST", headers, body: body(p) });
    } catch (e) {
      if (e instanceof AiProviderError && e.status === 400 && /thinking/i.test(e.message) && !thinkingRejected.has(model)) {
        thinkingRejected.add(model);
        console.warn(`[ai] ${model} rejected thinkingConfig, retrying without it`);
        return request(url, { method: "POST", headers, body: body(p) });
      }
      throw e;
    }
  };
  const textOf = (j: any) =>
    (j.candidates?.[0]?.content?.parts ?? [])
      .filter((x: { thought?: boolean }) => !x.thought)
      .map((x: { text?: string }) => x.text ?? "")
      .join("");
  return {
    name: "gemini",
    model,
    async complete(p) {
      const res = await call(`${config.ai.geminiBaseUrl}/models/${model}:generateContent`, p);
      const j = await res.json().catch((e) => {
        throw bodyError(e);
      });
      const text = textOf(j);
      if (!text.trim()) throw emptyAnswer(model, j.candidates?.[0]?.finishReason, j.promptFeedback?.blockReason);
      return {
        text,
        inputTokens: j.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: j.usageMetadata?.candidatesTokenCount ?? 0,
      };
    },
    async *stream(p) {
      const res = await call(`${config.ai.geminiBaseUrl}/models/${model}:streamGenerateContent?alt=sse`, p);
      const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
      let wrote = false;
      let finish: string | undefined;
      let block: string | undefined;
      for await (const { data } of readSSE(res)) {
        if (!data) continue;
        let j: any;
        try {
          j = JSON.parse(data);
        } catch {
          continue;
        }
        finish = j.candidates?.[0]?.finishReason ?? finish;
        block = j.promptFeedback?.blockReason ?? block;
        const t = textOf(j);
        if (t) {
          wrote = true;
          yield t;
        }
        if (j.usageMetadata) {
          usage.inputTokens = j.usageMetadata.promptTokenCount ?? usage.inputTokens;
          usage.outputTokens = j.usageMetadata.candidatesTokenCount ?? usage.outputTokens;
        }
      }
      if (!wrote) throw emptyAnswer(model, finish, block);
      return usage;
    },
  };
}

/* ───────── Backup models ───────── */

/**
 * When the main model is overloaded (Gemini answers 503 "high demand" at busy hours), rate-limited
 * or gone, the same request goes to the next model. Free-tier limits are per model, so this also helps with 429.
 * AI_FALLBACK_MODELS="model-a,model-b" overrides the list; "none" turns it off.
 */
const DEFAULT_FALLBACKS: Record<string, string[]> = {
  gemini: ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"],
};

export function fallbackModels(provider: string, primary: string): string[] {
  const env = process.env.AI_FALLBACK_MODELS;
  const list = env !== undefined ? env.split(",").map((x) => x.trim()).filter((x) => x && x !== "none") : (DEFAULT_FALLBACKS[provider] ?? []);
  return [...new Set(list)].filter((m) => m !== primary);
}

/** Temporary or model-specific failures worth another model: busy, rate limit, 5xx, unknown model. */
function worthAnotherModel(e: unknown) {
  if (!(e instanceof AiProviderError)) return false;
  if (e.kind === "rate_limit") return true;
  if (e.kind === "provider" && e.message.startsWith("Empty response")) return true;
  return e.kind === "provider" && !!e.status && [404, 500, 502, 503, 504].includes(e.status);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function withFallbacks(name: string, make: (model: string) => AiProvider, primary: string, backups: string[]): AiProvider {
  // The main model again after a short pause: "high demand" spikes are often over in a second.
  const plan = [...backups.map((m) => ({ model: m, wait: 0 })), { model: primary, wait: 1200 }];
  const self: AiProvider = {
    name,
    model: primary, // updated to the model that actually answered (used in the request log)
    async complete(p) {
      try {
        return await make(primary).complete(p);
      } catch (e) {
        if (!worthAnotherModel(e)) throw e;
        let last = e;
        for (const step of plan) {
          console.warn(`[ai] ${self.model} unavailable (${(last as AiProviderError).status ?? (last as AiProviderError).kind}), trying ${step.model}`);
          if (step.wait) await pause(step.wait);
          try {
            const r = await make(step.model).complete(p);
            self.model = step.model;
            return r;
          } catch (e2) {
            if (!worthAnotherModel(e2)) throw e2;
            self.model = step.model;
            last = e2;
          }
        }
        throw last;
      }
    },
    async *stream(p) {
      // A model can only be swapped before the first words arrive; errors after that end the answer.
      const steps = [{ model: primary, wait: 0 }, ...plan];
      let last: unknown;
      for (const step of steps) {
        if (step.model !== primary || step.wait) console.warn(`[ai] ${self.model} unavailable, trying ${step.model}`);
        if (step.wait) await pause(step.wait);
        const gen = make(step.model).stream(p);
        let first: IteratorResult<string, AiUsage>;
        try {
          first = await gen.next();
        } catch (e) {
          if (!worthAnotherModel(e)) throw e;
          self.model = step.model;
          last = e;
          continue;
        }
        self.model = step.model;
        if (first.done) return first.value;
        yield first.value;
        return yield* gen;
      }
      throw last;
    },
  };
  return self;
}

/** Returns the configured provider or throws a not_configured error (never exposes keys). */
export function getProvider(modelOverride?: string | null): AiProvider {
  const model = resolveModel(modelOverride);
  const p = config.ai.provider;
  const wrap = (make: (m: string) => AiProvider) => {
    const backups = fallbackModels(p, model);
    return backups.length ? withFallbacks(p, make, model, backups) : make(model);
  };
  if (p === "anthropic") {
    if (!config.ai.anthropicKey) throw new AiProviderError("not_configured", "ANTHROPIC_API_KEY is not set");
    return wrap(anthropic);
  }
  if (p === "openai") {
    if (!config.ai.openaiKey) throw new AiProviderError("not_configured", "OPENAI_API_KEY is not set");
    if (!model) throw new AiProviderError("not_configured", "AI_MODEL is not set for the openai provider");
    return wrap(openai);
  }
  if (p === "gemini") {
    if (!config.ai.geminiKey) throw new AiProviderError("not_configured", "GEMINI_API_KEY is not set");
    if (!model) throw new AiProviderError("not_configured", "AI_MODEL is not set for the gemini provider");
    return wrap(gemini);
  }
  throw new AiProviderError("not_configured", `Unknown AI_PROVIDER "${p}"`);
}

export function providerStatus() {
  const p = config.ai.provider;
  const keySet =
    (p === "anthropic" && !!config.ai.anthropicKey) ||
    (p === "openai" && !!config.ai.openaiKey) ||
    (p === "gemini" && !!config.ai.geminiKey);
  return { provider: p, model: resolveModel(), keySet, transcription: !!config.ai.openaiKey };
}
