"use client";
import { useCallback, useEffect, useState } from "react";
import { Spinner } from "@/components/ui/Feedback";
import { LocalTime } from "@/components/ui/LocalTime";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";

const KINDS = ["generate", "chat", "trend", "competitor", "transcribe", "admin-test"];
type Row = {
  id: string; kind: string; toolId: string | null; provider: string; model: string; inputTokens: number; outputTokens: number;
  latencyMs: number; status: "SUCCESS" | "ERROR"; error: string | null; createdAt: string; userName: string | null; username: string | null;
};

export default function AdminRequests() {
  const { t } = useI18n();
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [data, setData] = useState<{ items: Row[]; total: number } | null>(null);
  const [page, setPage] = useState(1);
  const load = useCallback(
    async (p = 1) => {
      const sp = new URLSearchParams({ page: String(p), size: "50" });
      if (status) sp.set("status", status);
      if (kind) sp.set("kind", kind);
      const r = await api<{ items: Row[]; total: number }>(`/api/admin/requests?${sp}`);
      setData((prev) => (p === 1 ? r : { items: [...(prev?.items ?? []), ...r.items], total: r.total }));
      setPage(p);
    },
    [status, kind],
  );
  useEffect(() => {
    load(1).catch(() => {});
  }, [load]);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2.5">
        <select className="field !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t.common.status}>
          <option value="" className="bg-[#120a24]">{t.common.status}: {t.admin.all}</option>
          <option value="SUCCESS" className="bg-[#120a24]">{t.admin.success}</option>
          <option value="ERROR" className="bg-[#120a24]">{t.admin.failed}</option>
        </select>
        <select className="field !w-auto" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t.admin.kind}>
          <option value="" className="bg-[#120a24]">{t.admin.kind}: {t.admin.all}</option>
          {KINDS.map((k) => <option key={k} value={k} className="bg-[#120a24]">{k}</option>)}
        </select>
        {data && <span className="ml-auto self-center text-[13px] text-haze">{t.common.total}: {data.total}</span>}
      </div>
      {!data ? (
        <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>
      ) : (
        <>
          <ul className="panel divide-y divide-white/[0.06] !rounded-card p-0 text-[13.5px]">
            {data.items.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={r.status === "SUCCESS" ? "font-semibold text-ok" : "font-semibold text-danger"}>
                    {r.status === "SUCCESS" ? t.admin.success : t.admin.failed}
                  </span>
                  <span className="font-semibold">{r.kind}{r.toolId ? ` / ${r.toolId}` : ""}</span>
                  <span className="text-mist">{r.userName ?? "—"}{r.username ? ` (@${r.username})` : ""}</span>
                  <span className="ml-auto text-[12px] text-haze"><LocalTime value={r.createdAt} /></span>
                </div>
                <p className="mt-1 text-[12px] text-haze tabular">
                  {r.provider}/{r.model}, {r.inputTokens}/{r.outputTokens} tok, {(r.latencyMs / 1000).toFixed(1)} s
                </p>
                {r.error && <p className="mt-1 break-words text-[12px] text-danger/90">{r.error.slice(0, 240)}</p>}
              </li>
            ))}
            {data.items.length === 0 && <li className="px-4 py-10 text-center text-mist">{t.common.noResults}</li>}
          </ul>
          {data.items.length < data.total && <button className="btn-ghost mt-4 w-full" onClick={() => load(page + 1)}>{t.common.next}</button>}
        </>
      )}
    </>
  );
}
