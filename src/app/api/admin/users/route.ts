import { ok, pageParams, requireAdmin, route } from "@/lib/api";
import { listUsers } from "@/lib/admin";

export const GET = route(async (req) => {
  await requireAdmin();
  const sp = req.nextUrl.searchParams;
  const { page, size } = pageParams(req.nextUrl, 25);
  return ok(await listUsers({ q: sp.get("q") ?? undefined, plan: sp.get("plan") ?? undefined, status: sp.get("status") ?? undefined, page, size }));
});
