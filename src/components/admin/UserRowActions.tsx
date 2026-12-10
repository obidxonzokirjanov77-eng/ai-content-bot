"use client";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk } from "@/lib/tg";

type U = { id: string; name: string; username: string | null; role: string; status: string; planCode: string; planExpiresAt: string | null };

export function UserRowActions({ user, plans, onChanged }: { user: U; plans: string[]; onChanged: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(user.planCode);
  const [expires, setExpires] = useState(user.planExpiresAt?.slice(0, 10) ?? "");

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await api(`/api/admin/users/${user.id}`, { method: "PATCH", body });
      toast("ok", t.common.saved);
      onChanged();
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!(await confirmAsk(`${user.name}: ${t.common.confirmDelete}`))) return;
    setBusy(true);
    try {
      await api(`/api/admin/users/${user.id}`, { method: "DELETE" });
      toast("ok", t.common.deleted);
      setOpen(false);
      onChanged();
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="btn-quiet !p-2" onClick={() => setOpen(true)} aria-label={t.common.edit}><Settings2 size={16} /></button>
      <Modal open={open} onClose={() => setOpen(false)} title={user.username ? `${user.name} (@${user.username})` : user.name}>
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="u-plan">{t.admin.plan}</label>
              <select id="u-plan" className="field" value={plan} onChange={(e) => setPlan(e.target.value)}>
                {plans.map((p) => <option key={p} value={p} className="bg-[#120a24]">{p}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="u-exp">{t.admin.expires}</label>
              <input id="u-exp" type="date" className="field" value={expires} onChange={(e) => setExpires(e.target.value)} disabled={plan === "FREE"} />
            </div>
          </div>
          <button
            className="btn-primary btn-sm"
            disabled={busy}
            onClick={() => patch({ planCode: plan, planExpiresAt: plan === "FREE" || !expires ? null : new Date(`${expires}T23:59:59`).toISOString() })}
          >
            {busy && <Spinner />} {t.admin.changePlan}
          </button>
          <div className="flex flex-wrap gap-2 border-t border-white/[0.07] pt-5">
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => patch({ role: user.role === "ADMIN" ? "USER" : "ADMIN" })}>
              {user.role === "ADMIN" ? t.admin.removeAdmin : t.admin.makeAdmin}
            </button>
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => patch({ status: user.status === "BLOCKED" ? "ACTIVE" : "BLOCKED" })}>
              {user.status === "BLOCKED" ? t.admin.unblock : t.admin.block}
            </button>
            <button className="btn-danger btn-sm ml-auto" disabled={busy} onClick={remove}>{t.common.delete}</button>
          </div>
        </div>
      </Modal>
    </>
  );
}
