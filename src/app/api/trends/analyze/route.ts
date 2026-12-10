import { z } from "zod";
import { ok, parseBody, rateLimit, requireFeature, requireUser, route } from "@/lib/api";
import { getChannelReport } from "@/lib/trends";
import { analyzeChannel } from "@/lib/trendAi";
import { getUsageSummary } from "@/lib/usage";

export const maxDuration = 120;

const Body = z.object({
  q: z.string().trim().min(2).max(200),
  niche: z.string().trim().max(200).default(""),
  language: z.enum(["uz", "ru", "en"]).optional(),
});

export const POST = route(async (req) => {
  rateLimit(req, "channel-ai", 10, 60 * 1000);
  const user = await requireUser();
  requireFeature(user, "trends");
  const b = await parseBody(req, Body);
  const { data, fetchedAt } = await getChannelReport(b.q);
  const generation = await analyzeChannel(user, data, b.niche, b.language ?? (user.outputLanguage as "uz" | "ru" | "en"), fetchedAt);
  return ok({ generation, usage: await getUsageSummary(user) });
});
