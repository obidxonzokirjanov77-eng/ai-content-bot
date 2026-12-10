import { ok, requireFeature, requireUser, route } from "@/lib/api";
import { getGoogleTrends } from "@/lib/trends";

export const GET = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "trends");
  const geo = (req.nextUrl.searchParams.get("geo") ?? "UZ").toUpperCase();
  const { data, fetchedAt } = await getGoogleTrends(geo);
  return ok({ items: data, fetchedAt, source: "Google Trends — Daily Search Trends (RSS)", geo });
});
