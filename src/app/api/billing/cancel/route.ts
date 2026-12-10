import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError, ok, requireUser, route } from "@/lib/api";
import { getPaymentProvider } from "@/lib/billing";

/** Stops auto-renewal. The plan stays active until the paid period ends, then expiry downgrades to Free. */
export const POST = route(async () => {
  const user = await requireUser();
  const sub = await db.query.subscriptions.findFirst({
    where: and(eq(schema.subscriptions.userId, user.id), eq(schema.subscriptions.status, "ACTIVE")),
  });
  if (!sub) throw new ApiError(404, "NOT_FOUND", "No active subscription");
  const provider = getPaymentProvider();
  if (sub.provider === "stars" && sub.providerRef && sub.period === "monthly" && provider.cancel) {
    await provider.cancel(user, sub.providerRef).catch((e) => {
      throw new ApiError(502, "PAYMENT_ERROR", (e as Error).message);
    });
  }
  await db.update(schema.subscriptions).set({ canceledAt: new Date() }).where(eq(schema.subscriptions.id, sub.id));
  return ok({ ok: true, activeUntil: sub.currentPeriodEnd });
});
