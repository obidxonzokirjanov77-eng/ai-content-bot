"use client";
import { CircleCheck, CircleX } from "lucide-react";
import { useEffect, useState } from "react";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";

type Status = {
  ai: { provider: string; model: string; keySet: boolean; transcription: boolean };
  youtube: boolean;
  telegram: { bot: boolean; username: string; webhookSecret: boolean };
  payments: string;
};

export function AiStatus() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [s, setS] = useState<Status | null>(null);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Status>("/api/admin/status").then(setS).catch(() => {});
  }, []);
  async function test() {
    setBusy(true);
    setState(null);
    try {
      const r = await api<{ reply: string; latencyMs: number }>("/api/admin/ai-test", { method: "POST" });
      setState({ ok: true, text: `${t.admin.testOk}: “${r.reply}” (${r.latencyMs} ms)` });
    } catch (e) {
      setState({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  if (!s) return <Spinner className="text-uv-soft" />;
  const Row = ({ label, ok, value }: { label: string; ok: boolean; value: string }) => (
    <div className="flex items-start gap-2 text-[14px]">
      {ok ? <CircleCheck size={16} className="mt-0.5 shrink-0 text-ok" /> : <CircleX size={16} className="mt-0.5 shrink-0 text-danger" />}
      <span><span className="text-mist">{label}:</span> <span className="font-semibold">{value}</span></span>
    </div>
  );
  return (
    <div className="space-y-2.5">
      <Row label={t.admin.telegramBot} ok={s.telegram.bot && s.telegram.webhookSecret} value={s.telegram.bot ? `@${s.telegram.username || "?"}${s.telegram.webhookSecret ? "" : " (TELEGRAM_WEBHOOK_SECRET!)"}` : t.admin.keyMissing} />
      <Row label={t.admin.aiProvider} ok={s.ai.keySet} value={`${s.ai.provider} / ${s.ai.model || "—"}: ${s.ai.keySet ? t.admin.keyOk : t.admin.keyMissing}`} />
      <Row label="YouTube Data API" ok={s.youtube} value={s.youtube ? t.admin.keyOk : t.admin.keyMissing} />
      <Row label="Speech-to-text (OpenAI)" ok={s.ai.transcription} value={s.ai.transcription ? t.admin.keyOk : t.admin.keyMissing} />
      <Row label={t.admin.paymentsMode} ok value={s.payments === "stars" ? "Telegram Stars ⭐" : "manual"} />
      <button className="btn-ghost btn-sm mt-2" onClick={test} disabled={busy}>{busy && <Spinner />} {t.admin.testAi}</button>
      {state && <p className={`text-[13.5px] ${state.ok ? "text-ok" : "text-danger"}`}>{state.text}</p>}
    </div>
  );
}
