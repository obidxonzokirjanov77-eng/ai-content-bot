"use client";
import { useCallback, useEffect, useState } from "react";
import { PaymentActions } from "@/components/admin/PaymentActions";
import { Spinner } from "@/components/ui/Feedback";
import { LocalTime } from "@/components/ui/LocalTime";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { formatPrice } from "@/lib/plans";

type Payment = { id: string; amount: number; currency: string; period: string; provider: string; status: "PENDING" | "PAID" | "FAILED" | "REJECTED"; createdAt: string; userName: string; username: string | null; planName: string };
type Sub = { id: string; status: string; provider: string; period: string; currentPeriodEnd: string | null; canceledAt: string | null; userName: string; username: string | null; planName: string };

export default function AdminPayments() {
  const { t } = useI18n();
  const [d, setD] = useState<{ payments: Payment[]; subs: Sub[] } | null>(null);
  const load = useCallback(() => api<{ payments: Payment[]; subs: Sub[] }>("/api/admin/billing").then(setD), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  if (!d) return <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>;
  const who = (x: { userName: string; username: string | null }) => `${x.userName}${x.username ? ` (@${x.username})` : ""}`;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-[17px]">{t.admin.paymentsTitle}</h2>
        <ul className="panel divide-y divide-white/[0.06] !rounded-card p-0 text-[14px]">
          {d.payments.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">{who(p)}</span>
                <span className="text-mist">{p.planName}, {p.period}</span>
                <span className="ml-auto tabular">{p.currency === "XTR" ? `${p.amount} ⭐` : formatPrice(p.amount, p.currency)}</span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[12.5px] text-haze">
                <span>{p.provider}</span>
                <span>{t.billing.payStatus[p.status]}</span>
                <LocalTime value={p.createdAt} />
              </div>
              {p.status === "PENDING" && p.provider === "manual" && <div className="mt-2"><PaymentActions id={p.id} onDone={load} /></div>}
            </li>
          ))}
          {d.payments.length === 0 && <li className="px-4 py-10 text-center text-mist">{t.billing.noPayments}</li>}
        </ul>
      </section>
      <section>
        <h2 className="mb-3 text-[17px]">{t.admin.subsTitle}</h2>
        <ul className="panel divide-y divide-white/[0.06] !rounded-card p-0 text-[14px]">
          {d.subs.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="font-semibold">{who(s)}</span>
              <span className="text-mist">{s.planName}, {s.period}, {s.provider}</span>
              <span className="ml-auto text-[12.5px] text-haze">{s.currentPeriodEnd ? <LocalTime value={s.currentPeriodEnd} mode="date" /> : "—"}</span>
              {s.canceledAt && <span className="text-[12.5px] text-warn">{t.billing.cancelDone}</span>}
            </li>
          ))}
          {d.subs.length === 0 && <li className="px-4 py-10 text-center text-mist">{t.common.noResults}</li>}
        </ul>
      </section>
    </div>
  );
}
