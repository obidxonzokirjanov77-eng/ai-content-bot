"use client";
import { useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { PageHeader, Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk, haptic, tgApp } from "@/lib/tg";

export default function SettingsPage() {
  const { t, setLocale } = useI18n();
  const { user, refresh } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [del, setDel] = useState("");
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>) {
    try {
      await api("/api/me", { method: "PATCH", body });
      if (typeof body.locale === "string") setLocale(body.locale);
      await refresh();
      haptic("success");
    } catch (e) {
      toast("error", errorText(e));
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!(await confirmAsk(t.common.confirmDelete))) return;
    setBusy(true);
    try {
      await api("/api/me", { method: "DELETE", body: { confirm: del } });
      const wa = tgApp() as unknown as { close?: () => void } | null;
      if (wa?.close) wa.close();
      else window.location.href = "/";
    } catch (err) {
      toast("error", errorText(err));
      setBusy(false);
    }
  }

  const langs = (
    <>
      <option value="uz" className="bg-[#120a24]">O‘zbekcha</option>
      <option value="ru" className="bg-[#120a24]">Русский</option>
      <option value="en" className="bg-[#120a24]">English</option>
    </>
  );
  return (
    <>
      <PageHeader title={t.settings.title} />
      <div className="space-y-6">
        <section className="panel space-y-5 !rounded-card p-5">
          <div>
            <label className="label" htmlFor="s-ui">{t.settings.interfaceLang}</label>
            <select id="s-ui" className="field" value={user.locale} onChange={(e) => patch({ locale: e.target.value })}>{langs}</select>
          </div>
          <div>
            <label className="label" htmlFor="s-out">{t.settings.outputLang}</label>
            <select id="s-out" className="field" value={user.outputLanguage} onChange={(e) => patch({ outputLanguage: e.target.value })}>{langs}</select>
          </div>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#9B6CFF]" checked={user.botReminders} onChange={(e) => patch({ botReminders: e.target.checked })} />
            <span>
              <span className="block text-[15px] font-semibold">{t.settings.botReminders}</span>
              <span className="text-[13px] text-mist">{t.settings.botRemindersHint}</span>
            </span>
          </label>
        </section>

        <form onSubmit={deleteAccount} className="space-y-4 rounded-card border border-danger/25 p-5">
          <h2 className="text-[17px] text-danger">{t.settings.dangerTitle}</h2>
          <p className="text-[14px] text-mist">{t.settings.dangerText}</p>
          <div>
            <label className="label" htmlFor="del">{t.settings.deleteHint}</label>
            <input id="del" className="field" value={del} onChange={(e) => setDel(e.target.value)} autoComplete="off" />
          </div>
          <button className="btn-danger" disabled={busy || del !== "DELETE"}>{busy && <Spinner />} {t.settings.deleteAccount}</button>
        </form>
      </div>
    </>
  );
}
