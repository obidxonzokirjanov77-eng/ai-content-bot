import { ok, requireFeature, requireUser, route } from "@/lib/api";
import { getUserStats } from "@/lib/stats";

export const GET = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "advanced_stats");
  const days = Math.min(90, Math.max(7, Number(req.nextUrl.searchParams.get("days") ?? 30) || 30));
  return ok(await getUserStats(user.id, days));
});
