"use client";
import { Megaphone } from "lucide-react";
import { useEffect, useState } from "react";
import { SettingsEditor } from "@/components/admin/SettingsEditor";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import type { PlatformSettings } from "@/lib/settings";
import { confirmAsk, haptic } from "@/lib/tg";

function Broadcast() {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [text, setText] = useState("");
  const [audience, setAudience] = useState("all");
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!(await confirmAsk(t.admin.broadcastConfirm))) return;
    setBusy(true);
    try {
      const r = await api<{ queued: number }>("/api/admin/broadcast", { body: { text, audience } });
      haptic("success");
      toast("ok", fmt(t.admin.queued, { n: r.queued }));
      setText("");
    } catch (err) {
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send} className="panel space-y-4 !rounded-card p-5">
      <h2 className="flex items-center gap-2 text-[17px]"><Megaphone size={18} className="text-uv-soft" /> {t.admin.broadcast}</h2>
      <div>
        <label className="label" htmlFor="b-text">{t.admin.broadcastText}</label>
        <textarea id="b-text" className="field min-h-[110px]" maxLength={3500} required value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="b-aud">{t.admin.audience}</label>
        <select id="b-aud" className="field" value={audience} onChange={(e) => setAudience(e.target.value)}>
          <option value="all" className="bg-[#120a24]">{t.admin.allUsers}</option>
          <option value="FREE" className="bg-[#120a24]">Free</option>
          <option value="PRO" className="bg-[#120a24]">Pro</option>
          <option value="BUSINESS" className="bg-[#120a24]">Business</option>
        </select>
      </div>
      <button className="btn-primary" disabled={busy || !text.trim()}>{busy && <Spinner />} {t.admin.sendNow}</button>
    </form>
  );
}

export default function AdminSettings() {
  const [s, setS] = useState<PlatformSettings | null>(null);
  useEffect(() => {
    api<{ settings: PlatformSettings }>("/api/admin/settings").then((r) => setS(r.settings)).catch(() => {});
  }, []);
  return (
    <div className="space-y-6">
      {s ? <SettingsEditor initial={s} /> : <Spinner className="text-uv-soft" />}
      <Broadcast />
    </div>
  );
}
