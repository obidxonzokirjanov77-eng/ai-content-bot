import { ok, requireAdmin, route } from "@/lib/api";
import { getAdminStats } from "@/lib/admin";

export const GET = route(async () => {
  await requireAdmin();
  return ok(await getAdminStats());
});
