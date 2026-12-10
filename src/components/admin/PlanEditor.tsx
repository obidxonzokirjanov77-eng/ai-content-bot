"use client";
import { useState } from "react";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { FEATURES } from "@/lib/plans";

type Plan = {
  id: string; code: string; name: string; description: string; priceMonthly: number; priceYearly: number;
  priceStarsMonthly: number; priceStarsYearly: number;
  currency: string; monthlyRequests: number; maxTeamMembers: number; features: string[]; isActive: boolean; users: number;
};

export function PlanEditor({ plan, onSaved }: { plan: Plan; onSaved?: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [f, setF] = useState(plan);
  const [busy, setBusy] = useState(false);
  const num = (k: keyof Plan) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { id, code, users, ...body } = f;
      void code; void users;
      await api(`/api/admin/plans/${id}`, { method: "PATCH", body });
      toast("ok", t.common.saved);
      onSaved?.();
    } catch (err) {
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="panel space-y-4 p-5 sm:p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[18px]">{plan.code}</h2>
        {plan.users >= 0 && <span className="text-[13px] text-haze">{t.admin.users}: {plan.users}</span>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label">{t.admin.name}</label>
          <input className="field" required value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} />
        </div>
        <div>
          <label className="label">{t.admin.currency}</label>
          <input className="field" maxLength={3} value={f.currency} onChange={(e) => setF((s) => ({ ...s, currency: e.target.value.toUpperCase() }))} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">{t.admin.description}</label>
          <input className="field" value={f.description} onChange={(e) => setF((s) => ({ ...s, description: e.target.value }))} />
        </div>
        <div>
          <label className="label">{t.admin.priceStarsMonthly}</label>
          <input type="number" min={0} className="field" value={f.priceStarsMonthly} onChange={num("priceStarsMonthly")} />
        </div>
        <div>
          <label className="label">{t.admin.priceStarsYearly}</label>
          <input type="number" min={0} className="field" value={f.priceStarsYearly} onChange={num("priceStarsYearly")} />
        </div>
        <div>
          <label className="label">{t.admin.priceMonthly}</label>
          <input type="number" min={0} className="field" value={f.priceMonthly} onChange={num("priceMonthly")} />
        </div>
        <div>
          <label className="label">{t.admin.priceYearly}</label>
          <input type="number" min={0} className="field" value={f.priceYearly} onChange={num("priceYearly")} />
        </div>
        <div>
          <label className="label">{t.admin.monthlyRequests}</label>
          <input type="number" min={0} className="field" value={f.monthlyRequests} onChange={num("monthlyRequests")} />
        </div>
        <div>
          <label className="label">{t.admin.maxTeam}</label>
          <input type="number" min={0} className="field" value={f.maxTeamMembers} onChange={num("maxTeamMembers")} />
        </div>
      </div>
      <fieldset>
        <legend className="label">{t.admin.features}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FEATURES.map((ft) => (
            <label key={ft} className="flex items-start gap-2 text-[13.5px]">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[#9B6CFF]"
                checked={f.features.includes(ft)}
                onChange={(e) => setF((s) => ({ ...s, features: e.target.checked ? [...s.features, ft] : s.features.filter((x) => x !== ft) }))}
              />
              <span>{(t.billing.features as Record<string, string>)[ft]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[14px]">
          <input type="checkbox" className="h-4 w-4 accent-[#9B6CFF]" checked={f.isActive} disabled={plan.code === "FREE"} onChange={(e) => setF((s) => ({ ...s, isActive: e.target.checked }))} />
          {t.admin.active}
        </label>
        <button className="btn-primary btn-sm" disabled={busy}>{busy && <Spinner />} {t.common.save}</button>
      </div>
    </form>
  );
}
