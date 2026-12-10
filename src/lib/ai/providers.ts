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
    const { done, value } = await reader.read();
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
    if (official) b.max_completion_tokens = p.maxTokens ?? 2048;
    else {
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
function gemini(model: string): AiProvider {
  const headers = { "content-type": "application/json", "x-goog-api-key": config.ai.geminiKey };
  const body = (p: AiParams) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: p.system }] },
      contents: p.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: p.maxTokens ?? 2048, temperature: p.temperature ?? 0.8 },
    });
  const textOf = (j: any) =>
    (j.candidates?.[0]?.content?.parts ?? []).map((x: { text?: string }) => x.text ?? "").join("");
  return {
    name: "gemini",
    model,
    async complete(p) {
      const res = await request(`${config.ai.geminiBaseUrl}/models/${model}:generateContent`, {
        method: "POST",
        headers,
        body: body(p),
      });
      const j = await res.json();
      return {
        text: textOf(j),
        inputTokens: j.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: j.usageMetadata?.candidatesTokenCount ?? 0,
      };
    },
    async *stream(p) {
      const res = await request(`${config.ai.geminiBaseUrl}/models/${model}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers,
        body: body(p),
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
        const t = textOf(j);
        if (t) yield t;
        if (j.usageMetadata) {
          usage.inputTokens = j.usageMetadata.promptTokenCount ?? usage.inputTokens;
          usage.outputTokens = j.usageMetadata.candidatesTokenCount ?? usage.outputTokens;
        }
      }
      return usage;
    },
  };
}

/** Returns the configured provider or throws a not_configured error (never exposes keys). */
export function getProvider(modelOverride?: string | null): AiProvider {
  const model = resolveModel(modelOverride);
  const p = config.ai.provider;
  if (p === "anthropic") {
    if (!config.ai.anthropicKey) throw new AiProviderError("not_configured", "ANTHROPIC_API_KEY is not set");
    return anthropic(model);
  }
  if (p === "openai") {
    if (!config.ai.openaiKey) throw new AiProviderError("not_configured", "OPENAI_API_KEY is not set");
    if (!model) throw new AiProviderError("not_configured", "AI_MODEL is not set for the openai provider");
    return openai(model);
  }
  if (p === "gemini") {
    if (!config.ai.geminiKey) throw new AiProviderError("not_configured", "GEMINI_API_KEY is not set");
    if (!model) throw new AiProviderError("not_configured", "AI_MODEL is not set for the gemini provider");
    return gemini(model);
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
