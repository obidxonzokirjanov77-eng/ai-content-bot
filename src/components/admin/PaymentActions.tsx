"use client";
import { useState } from "react";
import { useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk } from "@/lib/tg";

export function PaymentActions({ id, onDone }: { id: string; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  async function act(action: "approve" | "reject") {
    if (!(await confirmAsk(`${action === "approve" ? t.admin.approve : t.admin.reject}?`))) return;
    setBusy(true);
    try {
      await api(`/api/admin/payments/${id}`, { method: "PATCH", body: { action } });
      toast("ok", action === "approve" ? t.admin.approved : t.admin.rejected);
      onDone();
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex justify-end gap-2">
      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act("reject")}>{t.admin.reject}</button>
      <button className="btn-primary btn-sm" disabled={busy} onClick={() => act("approve")}>{t.admin.approve}</button>
    </div>
  );
}
