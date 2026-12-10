import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireAdmin, route } from "@/lib/api";
import { activatePlan, type Period } from "@/lib/billing";
import { nt } from "@/lib/notifyText";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  await requireAdmin();
  const { action, note } = await parseBody(
    req,
    z.object({ action: z.enum(["approve", "reject"]), note: z.string().max(300).optional() }),
  );
  const p = await db.query.payments.findFirst({ where: eq(schema.payments.id, params.id) });
  if (!p) throw new ApiError(404, "NOT_FOUND");
  if (p.status !== "PENDING") throw new ApiError(409, "CONFLICT", "Payment is not pending");
  if (action === "reject") {
    await db.update(schema.payments).set({ status: "REJECTED", note: note ?? null }).where(eq(schema.payments.id, p.id));
    const u = await db.query.users.findFirst({ where: eq(schema.users.id, p.userId), columns: { locale: true } });
    await db.insert(schema.notifications).values({
      userId: p.userId,
      title: nt(u?.locale, "paymentRejectedTitle"),
      body: note ?? nt(u?.locale, "paymentRejectedBody"),
      link: "/billing",
    });
    return ok({ ok: true });
  }
  await activatePlan({ userId: p.userId, planId: p.planId, period: p.period as Period, provider: p.provider, paymentId: p.id });
  if (note) await db.update(schema.payments).set({ note }).where(eq(schema.payments.id, p.id));
  return ok({ ok: true });
});
