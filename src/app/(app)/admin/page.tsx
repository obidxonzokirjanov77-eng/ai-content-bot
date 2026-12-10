"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AiStatus } from "@/components/admin/AiStatus";
import { DailyBars, RankBars, StatTile } from "@/components/charts/Charts";
import { Spinner } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";

type Stats = {
  users: number; new7: number; activeSubs: number; pendingPayments: number; aiToday: number; ai30: number; errorRate: number; tokens30: number;
  byPlan: { code: string; name: string; n: number }[];
  signups: { day: string; n: number }[];
};

export default function AdminHome() {
  const { t } = useI18n();
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    api<Stats>("/api/admin/stats").then(setS).catch(() => {});
  }, []);
  if (!s) return <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label={t.admin.totalUsers} value={s.users} />
        <StatTile label={t.admin.new7} value={s.new7} />
        <StatTile label={t.admin.activeSubs} value={s.activeSubs} />
        <StatTile label={t.admin.pendingPayments} value={s.pendingPayments} />
        <StatTile label={t.admin.aiToday} value={s.aiToday} />
        <StatTile label={t.admin.ai30} value={s.ai30} />
        <StatTile label={t.admin.errorRate} value={`${s.errorRate}%`} />
        <StatTile label={t.stats.tokens} value={s.tokens30} />
      </div>
      {s.pendingPayments > 0 && (
        <Link href="/admin/payments" className="block rounded-card border border-warn/30 bg-warn/[0.06] px-4 py-3 text-[14px] font-semibold text-warn">
          {t.admin.pendingPayments}: {s.pendingPayments}
        </Link>
      )}
      <section className="panel !rounded-card p-5">
        <h2 className="mb-5 text-[16px]">{t.admin.signups}</h2>
        <DailyBars data={s.signups} label={t.admin.signups} height={150} />
      </section>
      <section className="panel !rounded-card p-5">
        <h2 className="mb-5 text-[16px]">{t.admin.byPlan}</h2>
        <RankBars rows={s.byPlan.map((p) => ({ label: p.name, n: p.n }))} />
      </section>
      <section className="panel !rounded-card p-5">
        <AiStatus />
        <p className="mt-4 text-[12.5px] text-haze">{t.admin.keysNote}</p>
      </section>
    </div>
  );
}
