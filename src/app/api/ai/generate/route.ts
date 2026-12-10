import { z } from "zod";
import { ok, parseBody, rateLimit, requireUser, route } from "@/lib/api";
import { toApiError } from "@/lib/ai/run";
import { generateWithTool, prepareTool } from "@/lib/generate";
import { getUsageSummary } from "@/lib/usage";

const Body = z.object({
  toolId: z.string().min(1).max(60),
  inputs: z.record(z.unknown()),
  language: z.enum(["uz", "ru", "en"]).optional(),
  /** Stream Markdown output as it is written. The stream ends with "\u0000DONE:" + JSON, or "\u0000ERR:<CODE>". */
  stream: z.boolean().optional(),
});

export const maxDuration = 300;

export const POST = route(async (req) => {
  rateLimit(req, "generate", 30, 60 * 1000);
  const user = await requireUser();
  const body = await parseBody(req, Body);
  const lang = body.language ?? (user.outputLanguage as "uz" | "ru" | "en");

  const prepared = await prepareTool(user, body.toolId, body.inputs);
  if (!body.stream || prepared.output !== "markdown") {
    const generation = await generateWithTool(user, body.toolId, body.inputs, lang, undefined, prepared);
    return ok({ generation, usage: await getUsageSummary(user) });
  }

  // Plan, quota and input checks already passed above, so failures from here on are AI errors.
  const enc = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const push = (s: string) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          closed = true;
        }
      };
      try {
        const generation = await generateWithTool(user, body.toolId, body.inputs, lang, (delta) => push(delta), prepared);
        const usage = await getUsageSummary(user);
        push(`\u0000DONE:${JSON.stringify({ generation, usage })}`);
      } catch (e) {
        push(`\u0000ERR:${toApiError(e).code}`);
      } finally {
        if (!closed) {
          try {
            controller.close();
          } catch {}
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" },
  });
});
