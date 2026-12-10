import { ok, requireAdmin, route } from "@/lib/api";
import { listBilling } from "@/lib/admin";

export const GET = route(async () => {
  await requireAdmin();
  return ok(await listBilling());
});
