import { ApiError, ok, requireFeature, requireUser, route } from "@/lib/api";
import { getChannelReport } from "@/lib/trends";

export const GET = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "trends");
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (!q || q.length > 200) throw new ApiError(422, "VALIDATION", "q is required");
  const { data, fetchedAt } = await getChannelReport(q);
  return ok({ report: data, fetchedAt, source: "YouTube Data API v3" });
});
