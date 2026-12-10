import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ok, requireUser, route } from "@/lib/api";
import { config } from "@/lib/config";

export const GET = route(async () => {
  const user = await requireUser();
  const [plans, payments, sub] = await Promise.all([
    db.select().from(schema.plans).where(eq(schema.plans.isActive, true)).orderBy(asc(schema.plans.sortOrder)),
    db
      .select({
        id: schema.payments.id,
        planName: schema.plans.name,
        amount: schema.payments.amount,
        currency: schema.payments.currency,
        period: schema.payments.period,
        provider: schema.payments.provider,
        status: schema.payments.status,
        createdAt: schema.payments.createdAt,
      })
      .from(schema.payments)
      .innerJoin(schema.plans, eq(schema.payments.planId, schema.plans.id))
      .where(eq(schema.payments.userId, user.id))
      .orderBy(desc(schema.payments.createdAt))
      .limit(50),
    db.query.subscriptions.findFirst({ where: and(eq(schema.subscriptions.userId, user.id), eq(schema.subscriptions.status, "ACTIVE")) }),
  ]);
  return ok({
    provider: config.billing.provider,
    plans: plans.map((p) => ({
      code: p.code, name: p.name, description: p.description, monthlyRequests: p.monthlyRequests, maxTeamMembers: p.maxTeamMembers,
      features: p.features, priceStarsMonthly: p.priceStarsMonthly, priceStarsYearly: p.priceStarsYearly,
      priceMonthly: p.priceMonthly, priceYearly: p.priceYearly, currency: p.currency,
    })),
    payments,
    planExpiresAt: user.planExpiresAt,
    subscription: sub ? { canceledAt: sub.canceledAt, provider: sub.provider, period: sub.period, currentPeriodEnd: sub.currentPeriodEnd } : null,
  });
});
