import { z } from "zod";
import { ok, parseBody, rateLimit, requireUser, route } from "@/lib/api";
import { generateWithTool } from "@/lib/generate";
import { getUsageSummary } from "@/lib/usage";

const Body = z.object({
  toolId: z.string().min(1).max(60),
  inputs: z.record(z.unknown()),
  language: z.enum(["uz", "ru", "en"]).optional(),
});

export const maxDuration = 120;

export const POST = route(async (req) => {
  rateLimit(req, "generate", 30, 60 * 1000);
  const user = await requireUser();
  const body = await parseBody(req, Body);
  const lang = body.language ?? (user.outputLanguage as "uz" | "ru" | "en");
  const generation = await generateWithTool(user, body.toolId, body.inputs, lang);
  return ok({ generation, usage: await getUsageSummary(user) });
});
