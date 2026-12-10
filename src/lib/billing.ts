import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError } from "./api";
import { config } from "./config";
import { nt } from "./notifyText";
import { safeSend, tg, webAppUrl } from "./telegram/api";

export type Period = "monthly" | "yearly";
type PlanRow = typeof schema.plans.$inferSelect;
type UserRow = { id: string; telegramId: number; locale: string };

export type CheckoutResult = { kind: "invoice"; url: string; paymentId: string } | { kind: "pending"; paymentId: string };

/**
 * Payment provider interface. Telegram Stars is the default for digital goods in bots/Mini Apps.
 * To add another gateway (e.g. Click/Payme via a Telegram payment provider token, currency UZS):
 * implement createCheckout and handle its successful_payment in the bot webhook (it calls activatePlan).
 */
export interface PaymentProvider {
  id: string;
  createCheckout(user: UserRow, plan: PlanRow, period: Period, paymentId: string): Promise<CheckoutResult>;
  cancel?(user: UserRow, subscriptionRef: string): Promise<void>;
}

const SUBSCRIPTION_PERIOD = 2592000; // 30 days — the only value Telegram currently accepts

export function starsPrice(plan: PlanRow, period: Period) {
  return period === "yearly" ? plan.priceStarsYearly : plan.priceStarsMonthly;
}

/** Telegram Stars (XTR). Monthly = auto-renewing Star subscription; yearly = one-time payment. */
const starsProvider: PaymentProvider = {
  id: "stars",
  async createCheckout(user, plan, period, paymentId) {
    const amount = starsPrice(plan, period);
    if (amount <= 0) throw new ApiError(409, "PAYMENT_ERROR", "Stars price is not set for this plan");
    const title = `AI CONTENT ${plan.name}`.slice(0, 32);
    const description = nt(user.locale, period === "yearly" ? "invoiceYearly" : "invoiceMonthly", { plan: plan.name }).slice(0, 255);
    const url = await tg<string>("createInvoiceLink", {
      title,
      description,
      payload: paymentId,
      provider_token: "",
      currency: "XTR",
      prices: [{ label: title, amount }],
      ...(period === "monthly" ? { subscription_period: SUBSCRIPTION_PERIOD } : {}),
    });
    return { kind: "invoice", url, paymentId };
  },
  async cancel(user, chargeId) {
    await tg("editUserStarSubscription", {
      user_id: user.telegramId,
      telegram_payment_charge_id: chargeId,
      is_canceled: true,
    });
  },
};

/** Manual: the request appears in Admin → Payments; an admin confirms after receiving the money. */
const manualProvider: PaymentProvider = {
  id: "manual",
  async createCheckout(_u, _p, _period, paymentId) {
    return { kind: "pending", paymentId };
  },
};

export function getPaymentProvider(): PaymentProvider {
  return config.billing.provider === "manual" ? manualProvider : starsProvider;
}

export function addPeriod(from: Date, period: Period) {
  const d = new Date(from);
  if (period === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/** Activates (or extends) a plan after a confirmed payment. Idempotent per payment row. */
export async function activatePlan(opts: {
  userId: string;
  planId: string;
  period: Period;
  provider: string;
  providerRef?: string | null;
  paymentId?: string;
  until?: Date;
}) {
  const result = await db.transaction(async (tx) => {
    if (opts.paymentId) {
      const p = await tx.query.payments.findFirst({ where: eq(schema.payments.id, opts.paymentId) });
      if (p?.status === "PAID") return null;
      await tx
        .update(schema.payments)
        .set({ status: "PAID", providerRef: opts.providerRef ?? p?.providerRef ?? null })
        .where(eq(schema.payments.id, opts.paymentId));
    }
    const user = await tx.query.users.findFirst({ where: eq(schema.users.id, opts.userId) });
    if (!user) return null;
    const base =
      user.planId === opts.planId && user.planExpiresAt && user.planExpiresAt > new Date() ? user.planExpiresAt : new Date();
    const end = opts.until ?? addPeriod(base, opts.period);
    await tx
      .update(schema.subscriptions)
      .set({ status: "CANCELED", canceledAt: new Date() })
      .where(and(eq(schema.subscriptions.userId, opts.userId), eq(schema.subscriptions.status, "ACTIVE")));
    await tx.insert(schema.subscriptions).values({
      userId: opts.userId,
      planId: opts.planId,
      status: "ACTIVE",
      provider: opts.provider,
      providerRef: opts.providerRef ?? null,
      period: opts.period,
      currentPeriodEnd: end,
    });
    await tx.update(schema.users).set({ planId: opts.planId, planExpiresAt: end }).where(eq(schema.users.id, opts.userId));
    const plan = await tx.query.plans.findFirst({ where: eq(schema.plans.id, opts.planId) });
    const title = nt(user.locale, "planActivatedTitle", { plan: plan?.name ?? "Plan" });
    const body = nt(user.locale, "planActivatedBody", { date: end.toISOString().slice(0, 10) });
    await tx.insert(schema.notifications).values({ userId: opts.userId, title, body, link: "/billing" });
    return { telegramId: user.telegramId, title, body, locale: user.locale };
  });
  if (result) {
    await safeSend(result.telegramId, {
      text: `✅ <b>${result.title}</b>\n${result.body}`,
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: nt(result.locale, "openApp"), web_app: { url: webAppUrl("/") } }]] },
    });
  }
}
