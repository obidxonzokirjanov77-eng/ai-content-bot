"use client";
import { useEffect, useState } from "react";
import { FeatureGate } from "@/components/app/FeatureGate";
import { DailyBars, RankBars, StatTile } from "@/components/charts/Charts";
import { PageHeader, Spinner } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { toolName } from "@/lib/tools/names";

type Stats = {
  series: { day: string; n: number }[];
  byCategory: { category: string; n: number }[];
  topTools: { toolId: string; n: number }[];
  totals: { requests: number; tokens: number; generations: number; chatMessages: number; published: number; planned: number };
};

function StatsInner() {
  const { t, locale } = useI18n();
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    api<Stats>("/api/me/stats").then(setS).catch(() => {});
  }, []);
  return (
    <>
      <PageHeader title={t.stats.title} sub={t.stats.sub} />
      {!s ? (
        <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
            <StatTile label={t.stats.requests} value={s.totals.requests} />
            <StatTile label={t.stats.generations} value={s.totals.generations} />
            <StatTile label={t.stats.chatMessages} value={s.totals.chatMessages} />
            <StatTile label={t.stats.tokens} value={s.totals.tokens} />
            <StatTile label={t.stats.published} value={s.totals.published} />
            <StatTile label={t.stats.planned} value={s.totals.planned} />
          </div>
          <section className="panel mt-6 !rounded-card p-5">
            <h2 className="mb-5 text-[16px]">{t.stats.requests}: {t.stats.perDay}</h2>
            <DailyBars data={s.series} label={`${t.stats.requests}, ${t.stats.perDay}`} />
          </section>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="panel !rounded-card p-5">
              <h2 className="mb-5 text-[16px]">{t.stats.byCategory}</h2>
              <RankBars rows={s.byCategory.map((c) => ({ label: (t.categories as Record<string, string>)[c.category] ?? c.category, n: c.n }))} />
            </section>
            <section className="panel !rounded-card p-5">
              <h2 className="mb-5 text-[16px]">{t.stats.topTools}</h2>
              <RankBars rows={s.topTools.map((x) => ({ label: toolName(x.toolId, locale), n: x.n }))} />
            </section>
          </div>
        </>
      )}
    </>
  );
}

export default function StatsPage() {
  const { t } = useI18n();
  return (
    <FeatureGate feature="advanced_stats" title={t.stats.title} sub={t.stats.sub}>
      <StatsInner />
    </FeatureGate>
  );
}
