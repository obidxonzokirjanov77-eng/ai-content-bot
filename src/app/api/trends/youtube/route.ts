import { ok, requireFeature, requireUser, route } from "@/lib/api";
import { getYoutubeTrending } from "@/lib/trends";

export const GET = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "trends");
  const sp = req.nextUrl.searchParams;
  const region = (sp.get("region") ?? "UZ").toUpperCase();
  const category = sp.get("category") ?? "0";
  const { data, fetchedAt } = await getYoutubeTrending(region, category);
  return ok({ items: data, fetchedAt, source: "YouTube Data API v3 — mostPopular", region, category });
});
