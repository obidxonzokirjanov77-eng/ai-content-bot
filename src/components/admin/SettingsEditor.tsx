"use client";
import { useState } from "react";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import type { PlatformSettings } from "@/lib/settings";

export function SettingsEditor({ initial }: { initial: PlatformSettings }) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/admin/settings", { method: "PATCH", body: s });
      toast("ok", t.common.saved);
    } catch (err) {
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }
  const Toggle = ({ k, label, hint }: { k: "registrationOpen" | "maintenanceMode"; label: string; hint?: string }) => (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-1 h-4 w-4 accent-[#9B6CFF]" checked={s[k]} onChange={(e) => setS((x) => ({ ...x, [k]: e.target.checked }))} />
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="text-[13px] text-mist">{hint}</span>}
      </span>
    </label>
  );
  return (
    <form onSubmit={save} className="panel max-w-2xl space-y-5 p-6 sm:p-7">
      <Toggle k="registrationOpen" label={t.admin.regOpen} />
      <Toggle k="maintenanceMode" label={t.admin.maintenance} hint={t.admin.maintenanceHint} />
      <div>
        <label className="label" htmlFor="a-ann">{t.admin.announcement}</label>
        <textarea id="a-ann" className="field min-h-[80px]" maxLength={500} value={s.announcement} onChange={(e) => setS((x) => ({ ...x, announcement: e.target.value }))} />
      </div>
      <div>
        <label className="label" htmlFor="a-model">{t.admin.modelOverride}</label>
        <input id="a-model" className="field" maxLength={120} value={s.aiModelOverride} onChange={(e) => setS((x) => ({ ...x, aiModelOverride: e.target.value }))} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="a-mail">{t.admin.supportEmail}</label>
          <input id="a-mail" className="field" value={s.supportEmail} onChange={(e) => setS((x) => ({ ...x, supportEmail: e.target.value }))} />
        </div>
        <div>
          <label className="label" htmlFor="a-tg">{t.admin.supportTelegram}</label>
          <input id="a-tg" className="field" value={s.supportTelegram} onChange={(e) => setS((x) => ({ ...x, supportTelegram: e.target.value }))} />
        </div>
      </div>
      <p className="text-[12.5px] text-haze">{t.admin.keysNote}</p>
      <button className="btn-primary" disabled={busy}>{busy && <Spinner />} {t.common.save}</button>
    </form>
  );
}
