"use client";
import { useCallback, useEffect, useState } from "react";
import { UserRowActions } from "@/components/admin/UserRowActions";
import { Spinner } from "@/components/ui/Feedback";
import { LocalTime } from "@/components/ui/LocalTime";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";

type Row = {
  id: string; name: string; username: string | null; telegramId: number; photoUrl: string | null; botBlocked: boolean;
  role: string; status: string; planCode: string; planExpiresAt: string | null; createdAt: string; lastLoginAt: string | null;
};

export default function AdminUsers() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState("");
  const [status, setStatus] = useState("");
  const [data, setData] = useState<{ items: Row[]; total: number } | null>(null);
  const [page, setPage] = useState(1);
  const [plans, setPlans] = useState<string[]>([]);

  useEffect(() => {
    api<{ items: { code: string }[] }>("/api/admin/plans").then((r) => setPlans(r.items.map((p) => p.code))).catch(() => {});
  }, []);
  const load = useCallback(
    async (p = 1) => {
      const sp = new URLSearchParams({ page: String(p), size: "25" });
      if (q.trim()) sp.set("q", q.trim());
      if (plan) sp.set("plan", plan);
      if (status) sp.set("status", status);
      const r = await api<{ items: Row[]; total: number }>(`/api/admin/users?${sp}`);
      setData((prev) => (p === 1 ? r : { items: [...(prev?.items ?? []), ...r.items], total: r.total }));
      setPage(p);
    },
    [q, plan, status],
  );
  useEffect(() => {
    const id = setTimeout(() => load(1).catch(() => {}), 250);
    return () => clearTimeout(id);
  }, [load]);

  return (
    <>
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row">
        <input className="field flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.admin.searchUsersTg} aria-label={t.common.search} />
        <select className="field sm:!w-36" value={plan} onChange={(e) => setPlan(e.target.value)} aria-label={t.admin.plan}>
          <option value="" className="bg-[#120a24]">{t.admin.plan}: {t.admin.all}</option>
          {plans.map((c) => <option key={c} value={c} className="bg-[#120a24]">{c}</option>)}
        </select>
        <select className="field sm:!w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t.common.status}>
          <option value="" className="bg-[#120a24]">{t.common.status}: {t.admin.all}</option>
          <option value="ACTIVE" className="bg-[#120a24]">ACTIVE</option>
          <option value="BLOCKED" className="bg-[#120a24]">BLOCKED</option>
        </select>
      </div>
      {!data ? (
        <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>
      ) : (
        <>
          <p className="mb-2 text-[13px] text-haze">{t.common.total}: {data.total}</p>
          <ul className="panel divide-y divide-white/[0.06] !rounded-card p-0">
            {data.items.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-4 py-3">
                {u.photoUrl ? (
                  <img src={u.photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-full bg-white/[0.06] object-cover" />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[13px] font-semibold">{u.name.slice(0, 1)}</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold">
                    {u.name}
                    {u.role === "ADMIN" && <span className="chip ml-2 !py-0 border-uv/40 text-uv-soft">ADMIN</span>}
                    {u.status === "BLOCKED" && <span className="chip ml-2 !py-0 border-danger/30 text-danger">BLOCKED</span>}
                  </p>
                  <p className="truncate text-[12.5px] text-mist">
                    {u.username ? `@${u.username}, ` : ""}ID {u.telegramId}{u.botBlocked ? `, ${t.admin.botBlocked}` : ""}
                  </p>
                  <p className="text-[12px] text-haze">
                    {u.planCode}
                    {u.planExpiresAt && <> → <LocalTime value={u.planExpiresAt} mode="date" /></>}, {t.admin.lastLogin}: {u.lastLoginAt ? <LocalTime value={u.lastLoginAt} mode="relative" /> : "—"}
                  </p>
                </div>
                <UserRowActions plans={plans} user={u} onChanged={() => load(1)} />
              </li>
            ))}
            {data.items.length === 0 && <li className="px-4 py-10 text-center text-mist">{t.common.noResults}</li>}
          </ul>
          {data.items.length < data.total && (
            <button className="btn-ghost mt-4 w-full" onClick={() => load(page + 1)}>{t.common.next}</button>
          )}
        </>
      )}
    </>
  );
}
