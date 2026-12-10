"use client";
import { Check, Clock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { PageHeader, Spinner, useErrorText } from "@/components/ui/Feedback";
import { LocalTime } from "@/components/ui/LocalTime";
import { useToast } from "@/components/ui/Toast";
import { UsageMeter } from "@/components/ui/UsageMeter";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { formatPrice } from "@/lib/plans";
import { confirmAsk, haptic, openInvoice } from "@/lib/tg";
import { cn } from "@/lib/utils";

type Plan = {
  code: string; name: string; description: string; monthlyRequests: number; maxTeamMembers: number; features: string[];
  priceStarsMonthly: number; priceStarsYearly: number; priceMonthly: number; priceYearly: number; currency: string;
};
type Payment = { id: string; planName: string; amount: number; currency: string; period: string; provider: string; status: "PENDING" | "PAID" | "FAILED" | "REJECTED"; createdAt: string };
type Billing = {
  provider: "stars" | "manual";
  plans: Plan[];
  payments: Payment[];
  planExpiresAt: string | null;
  subscription: { canceledAt: string | null; provider: string; period: string; currentPeriodEnd: string | null } | null;
};

const money = (p: Payment) => (p.currency === "XTR" ? `${p.amount} ⭐` : formatPrice(p.amount, p.currency));

export default function BillingPage() {
  const { t } = useI18n();
  const { user, usage, refresh } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [b, setB] = useState<Billing | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => api<Billing>("/api/billing").then(setB).catch(() => {}), []);
  useEffect(() => {
    load();
  }, [load]);

  async function waitForPlan(code: string) {
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const me = await refresh();
      if (me?.user.plan.code === code) return true;
    }
    return false;
  }

  async function buy(code: string, period: "monthly" | "yearly") {
    setBusy(`${code}:${period}`);
    try {
      const r = await api<{ kind: "invoice" | "pending"; url?: string }>("/api/billing/checkout", { body: { planCode: code, period } });
      if (r.kind === "invoice" && r.url) {
        const status = await openInvoice(r.url);
        if (status === "paid") {
          haptic("success");
          toast("ok", t.billing.paidOk);
          await waitForPlan(code);
        } else if (status === "cancelled") toast("info", t.billing.payCancelled);
        else if (status === "failed") {
          haptic("error");
          toast("error", t.billing.payFailed);
        }
      } else {
        toast("info", t.billing.pendingTitle);
      }
      await load();
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    if (!(await confirmAsk(t.billing.cancelConfirm))) return;
    try {
      await api("/api/billing/cancel", { method: "POST" });
      toast("ok", t.billing.cancelDone);
      await load();
    } catch (e) {
      toast("error", errorText(e));
    }
  }

  const pending = b?.payments.find((p) => p.status === "PENDING" && p.provider === "manual");
  const stars = b?.provider === "stars";

  return (
    <>
      <PageHeader title={t.billing.title} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="tile p-4">
          <p className="text-[13px] text-mist">{t.billing.currentPlan}</p>
          <p className="mt-1 font-display text-[24px]">{user.planName}</p>
          <p className="mt-1.5 text-[13.5px] text-mist">
            {t.billing.validUntil}: {user.planExpiresAt ? <LocalTime value={user.planExpiresAt} mode="date" /> : t.billing.noExpiry}
          </p>
          {b?.subscription && !b.subscription.canceledAt && user.planCode !== "FREE" && (
            <button className="btn-quiet btn-sm -ml-2.5 mt-2 text-danger" onClick={cancel}>{t.billing.cancelSub}</button>
          )}
          {b?.subscription?.canceledAt && <p className="mt-2 text-[13px] text-warn">{t.billing.cancelDone}</p>}
        </div>
        <div className="tile p-4">
          <UsageMeter {...usage} />
        </div>
      </div>

      {pending && (
        <div className="mt-5 flex gap-3 rounded-card border border-warn/30 bg-warn/[0.06] p-4">
          <Clock size={18} className="mt-0.5 shrink-0 text-warn" />
          <div>
            <p className="font-semibold">{t.billing.pendingTitle}: {pending.planName}</p>
            <p className="mt-1 text-[14px] text-mist">{t.billing.pendingText}</p>
          </div>
        </div>
      )}

      <section className="mt-8">
        <h2 className="text-[19px]">{t.billing.choosePlan}</h2>
        {stars && <p className="mt-1.5 text-[13.5px] text-mist">{t.billing.starsNote}</p>}
        {!b ? (
          <div className="flex justify-center py-12"><Spinner size={22} className="text-uv-soft" /></div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {b.plans.map((p) => {
              const current = user.planCode === p.code;
              const featured = p.code === "PRO";
              return (
                <div key={p.code} className={cn("flex flex-col rounded-panel border p-5", featured ? "border-uv/50 bg-gradient-to-b from-uv/[0.14] to-transparent" : "border-white/10 bg-white/[0.025]")}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[19px]">{p.name}</h3>
                    {current && <span className="chip border-ok/30 text-ok">{t.landing.current}</span>}
                  </div>
                  <p className="mt-1 text-[13.5px] text-mist">{p.description}</p>
                  <p className="mt-3 text-[14px] font-semibold">{fmt(t.billing.requestsN, { n: p.monthlyRequests })}</p>
                  <ul className="mt-3 flex-1 space-y-2 text-[13.5px]">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <Check size={15} className="mt-0.5 shrink-0 text-uv-soft" />
                        <span className="text-chalk/85">{(t.billing.features as Record<string, string>)[f] ?? f}</span>
                      </li>
                    ))}
                    {p.maxTeamMembers > 0 && (
                      <li className="flex gap-2">
                        <Check size={15} className="mt-0.5 shrink-0 text-uv-soft" />
                        <span className="text-chalk/85">{fmt(t.team.limit, { n: p.maxTeamMembers })}</span>
                      </li>
                    )}
                  </ul>
                  {p.code !== "FREE" && !current && (
                    <div className="mt-5 space-y-2">
                      {(["monthly", "yearly"] as const).map((period) => {
                        const price = stars
                          ? `${period === "monthly" ? p.priceStarsMonthly : p.priceStarsYearly} ⭐`
                          : formatPrice(period === "monthly" ? p.priceMonthly : p.priceYearly, p.currency);
                        const key = `${p.code}:${period}`;
                        return (
                          <button
                            key={period}
                            className={cn(period === "monthly" && featured ? "btn-primary" : "btn-ghost", "w-full justify-between")}
                            disabled={!!busy || !!pending}
                            onClick={() => buy(p.code, period)}
                          >
                            <span>{busy === key ? <Spinner /> : price}</span>
                            <span className="text-[12px] font-medium opacity-80">{period === "monthly" ? t.billing.monthlyAuto : t.billing.yearlyOnce}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {b && b.payments.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-[17px]">{t.billing.history}</h2>
          <ul className="panel divide-y divide-white/[0.06] !rounded-card p-0">
            {b.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-[14px]">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.planName} <span className="font-normal text-mist">({p.period === "yearly" ? t.landing.yearly : t.landing.monthly})</span></p>
                  <p className="text-[12px] text-haze"><LocalTime value={p.createdAt} /></p>
                </div>
                <span className="tabular">{money(p)}</span>
                <span className={cn("chip", p.status === "PAID" ? "border-ok/30 text-ok" : p.status === "PENDING" ? "border-warn/30 text-warn" : "border-danger/30 text-danger")}>
                  {t.billing.payStatus[p.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
