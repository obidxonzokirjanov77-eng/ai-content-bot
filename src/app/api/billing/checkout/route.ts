import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, rateLimit, requireUser, route } from "@/lib/api";
import { getPaymentProvider, starsPrice } from "@/lib/billing";
import { notifyAdminsOfPayment } from "@/lib/telegram/bot";

const Body = z.object({ planCode: z.enum(["PRO", "BUSINESS"]), period: z.enum(["monthly", "yearly"]) });

/** Returns a Telegram Stars invoice link (opened with WebApp.openInvoice) or a pending manual request. */
export const POST = route(async (req) => {
  rateLimit(req, "checkout", 10, 60 * 1000);
  const user = await requireUser();
  const body = await parseBody(req, Body);
  const plan = await db.query.plans.findFirst({ where: eq(schema.plans.code, body.planCode) });
  if (!plan || !plan.isActive) throw new ApiError(404, "NOT_FOUND", "Plan not available");
  const provider = getPaymentProvider();

  if (provider.id === "manual") {
    const existing = await db.query.payments.findFirst({
      where: and(eq(schema.payments.userId, user.id), eq(schema.payments.status, "PENDING"), eq(schema.payments.provider, "manual")),
    });
    if (existing) return ok({ kind: "pending", paymentId: existing.id, existing: true });
  }

  const stars = provider.id === "stars";
  const amount = stars ? starsPrice(plan, body.period) : body.period === "yearly" ? plan.priceYearly : plan.priceMonthly;
  const [payment] = await db
    .insert(schema.payments)
    .values({ userId: user.id, planId: plan.id, amount, currency: stars ? "XTR" : plan.currency, period: body.period, provider: provider.id })
    .returning();
  const result = await provider.createCheckout(user, plan, body.period, payment.id);
  if (result.kind === "pending") await notifyAdminsOfPayment(user, plan.name, body.period);
  return ok(result);
});
