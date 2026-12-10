import "server-only";
import { db, schema } from "@/db";
import { ApiError } from "../api";
import { config } from "../config";
import { getSettings } from "../settings";
import { AiParams, AiProvider, AiProviderError, AiResult, getProvider } from "./providers";

type LogCtx = { userId: string | null; kind: string; toolId?: string | null };

async function log(
  ctx: LogCtx,
  provider: { name: string; model: string },
  r: { inputTokens?: number; outputTokens?: number; latencyMs: number; error?: string },
) {
  try {
    await db.insert(schema.aiRequests).values({
      userId: ctx.userId,
      kind: ctx.kind,
      toolId: ctx.toolId ?? null,
      provider: provider.name,
      model: provider.model,
      inputTokens: r.inputTokens ?? 0,
      outputTokens: r.outputTokens ?? 0,
      latencyMs: r.latencyMs,
      status: r.error ? "ERROR" : "SUCCESS",
      error: r.error?.slice(0, 1000) ?? null,
    });
  } catch (e) {
    console.error("[ai] failed to log request", e);
  }
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (e instanceof AiProviderError) {
    if (e.kind === "not_configured") return new ApiError(503, "AI_NOT_CONFIGURED", e.message);
    if (e.kind === "rate_limit") return new ApiError(503, "AI_RATE_LIMIT", "AI provider is busy, retry in a minute");
    if (e.kind === "timeout") return new ApiError(504, "AI_ERROR", "AI provider timed out");
    return new ApiError(502, "AI_ERROR", "AI provider returned an error");
  }
  return new ApiError(500, "INTERNAL", "Unexpected AI error");
}

export async function resolveProvider(): Promise<AiProvider> {
  const s = await getSettings();
  try {
    return getProvider(s.aiModelOverride || null);
  } catch (e) {
    throw toApiError(e);
  }
}

/**
 * Non-streaming AI call with request logging.
 * `validate` may reject malformed output (e.g. invalid JSON) — such calls are logged as errors
 * and therefore don't count against the user's quota.
 */
export async function runAi(
  ctx: LogCtx,
  params: AiParams,
  validate?: (text: string) => string | null,
): Promise<AiResult> {
  const provider = await resolveProvider();
  const t0 = Date.now();
  try {
    const r = await provider.complete(params);
    if (!r.text.trim()) throw new AiProviderError("provider", "Empty response from AI provider");
    const problem = validate?.(r.text);
    if (problem) throw new AiProviderError("provider", `Invalid AI output: ${problem}`);
    await log(ctx, provider, { ...r, latencyMs: Date.now() - t0 });
    return r;
  } catch (e) {
    await log(ctx, provider, { latencyMs: Date.now() - t0, error: (e as Error).message });
    throw toApiError(e);
  }
}

/**
 * Same contract as runAi (logging, validation, errors), but consumes the provider's stream and
 * reports text as it arrives, so callers can show the answer while it is still being written.
 */
export async function runAiLive(
  ctx: LogCtx,
  params: AiParams,
  onText: (delta: string, full: string) => void,
  validate?: (text: string) => string | null,
): Promise<AiResult> {
  const provider = await resolveProvider();
  const t0 = Date.now();
  let text = "";
  try {
    let usage = { inputTokens: 0, outputTokens: 0 };
    const gen = provider.stream(params);
    while (true) {
      const { value, done } = await gen.next();
      if (done) {
        usage = value ?? usage;
        break;
      }
      text += value;
      try {
        onText(value, text);
      } catch {}
    }
    if (!text.trim()) throw new AiProviderError("provider", "Empty response from AI provider");
    const problem = validate?.(text);
    if (problem) throw new AiProviderError("provider", `Invalid AI output: ${problem}`);
    await log(ctx, provider, { ...usage, latencyMs: Date.now() - t0 });
    return { text, ...usage };
  } catch (e) {
    await log(ctx, provider, { latencyMs: Date.now() - t0, error: (e as Error).message });
    // A long answer cut by the time limit: the user keeps what was written instead of an error.
    if (!validate && e instanceof AiProviderError && e.kind === "timeout" && text.trim().length > 300) {
      return { text: `${text.trimEnd()}\n\n…`, inputTokens: 0, outputTokens: 0 };
    }
    throw toApiError(e);
  }
}

/**
 * Streaming AI call. Returns a ReadableStream of UTF-8 text.
 * On mid-stream failure a sentinel "\u0000ERR:<CODE>" is appended so the client can show an error.
 */
export async function streamAi(
  ctx: LogCtx,
  params: AiParams,
  onDone: (fullText: string) => Promise<void>,
): Promise<ReadableStream<Uint8Array>> {
  const provider = await resolveProvider();
  const enc = new TextEncoder();
  const t0 = Date.now();
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      const gen = provider.stream(params);
      const push = (s: string) => {
        if (cancelled) return;
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          cancelled = true; // client went away
        }
      };
      try {
        let usage = { inputTokens: 0, outputTokens: 0 };
        while (true) {
          const { value, done } = await gen.next();
          if (done) {
            usage = value ?? usage;
            break;
          }
          full += value;
          push(value);
          if (cancelled) {
            await gen.return?.(usage).catch(() => {});
            break;
          }
        }
        if (!full.trim()) throw new AiProviderError("provider", "Empty response from AI provider");
        await log(ctx, provider, { ...usage, latencyMs: Date.now() - t0 });
        await onDone(full); // partial text is kept if the user pressed "stop"
      } catch (e) {
        await log(ctx, provider, { latencyMs: Date.now() - t0, error: (e as Error).message });
        push(`\u0000ERR:${toApiError(e).code}`);
      } finally {
        if (!cancelled) {
          try {
            controller.close();
          } catch {}
        }
      }
    },
    cancel() {
      cancelled = true;
    },
  });
}

export function transcriptionAvailable() {
  return !!config.ai.openaiKey;
}

/** Speech-to-text via OpenAI audio transcription API. Returns SRT (default) or plain text. */
export async function transcribeToSrt(ctx: LogCtx, file: File, language?: string, format: "srt" | "text" = "srt"): Promise<string> {
  if (!config.ai.openaiKey) {
    throw new ApiError(503, "SOURCE_NOT_CONFIGURED", "Transcription requires OPENAI_API_KEY");
  }
  const form = new FormData();
  form.append("file", file, file.name || "audio");
  form.append("model", config.ai.transcribeModel);
  form.append("response_format", format);
  if (language && language !== "auto") form.append("language", language);
  const meta = { name: "openai", model: config.ai.transcribeModel };
  const t0 = Date.now();
  try {
    const res = await fetch(`${config.ai.openaiBaseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${config.ai.openaiKey}` },
      body: form,
      signal: AbortSignal.timeout(process.env.VERCEL ? 55_000 : 180_000),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      throw new AiProviderError(
        res.status === 401 ? "not_configured" : res.status === 429 ? "rate_limit" : "provider",
        `Transcription failed (${res.status}): ${detail}`,
      );
    }
    const srt = await res.text();
    await log(ctx, meta, { latencyMs: Date.now() - t0 });
    return srt;
  } catch (e) {
    await log(ctx, meta, { latencyMs: Date.now() - t0, error: (e as Error).message });
    throw toApiError(e);
  }
}
