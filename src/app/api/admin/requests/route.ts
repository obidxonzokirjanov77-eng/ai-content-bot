import { ok, pageParams, requireAdmin, route } from "@/lib/api";
import { listRequests } from "@/lib/admin";

export const GET = route(async (req) => {
  await requireAdmin();
  const sp = req.nextUrl.searchParams;
  const { page, size } = pageParams(req.nextUrl, 50);
  return ok(await listRequests({ status: sp.get("status") ?? undefined, kind: sp.get("kind") ?? undefined, page, size }));
});
