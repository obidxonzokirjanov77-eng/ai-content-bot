import { z } from "zod";
import { ok, parseBody, rateLimit, requireFeature, requireUser, route } from "@/lib/api";
import { getGoogleTrends, getYoutubeTrending } from "@/lib/trends";
import { ideasFromTrends } from "@/lib/trendAi";
import { getUsageSummary } from "@/lib/usage";

export const maxDuration = 120;

const Body = z.object({
  source: z.enum(["google", "youtube"]),
  geo: z.string().max(4).default("UZ"),
  category: z.string().max(4).default("0"),
  niche: z.string().trim().max(200).default(""),
  language: z.enum(["uz", "ru", "en"]).optional(),
});

export const POST = route(async (req) => {
  rateLimit(req, "trend-ideas", 10, 60 * 1000);
  const user = await requireUser();
  requireFeature(user, "trends");
  const b = await parseBody(req, Body);
  const lang = b.language ?? (user.outputLanguage as "uz" | "ru" | "en");
  // Data is fetched server-side (cached), so the AI only ever sees real source data.
  const src =
    b.source === "google"
      ? { ...(await getGoogleTrends(b.geo.toUpperCase())), label: `Google Trends (${b.geo.toUpperCase()})` }
      : { ...(await getYoutubeTrending(b.geo.toUpperCase(), b.category)), label: `YouTube trending (${b.geo.toUpperCase()})` };
  const generation = await ideasFromTrends(
    user,
    { source: b.source, label: src.label, niche: b.niche, lang, fetchedAt: src.fetchedAt },
    src.data,
  );
  return ok({ generation, usage: await getUsageSummary(user) });
});
