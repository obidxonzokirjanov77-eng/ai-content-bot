"use client";
import { ArrowUpRight, Radar } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { PlatformDot } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";
import { LocalTime } from "@/components/ui/LocalTime";
import { UsageMeter } from "@/components/ui/UsageMeter";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { toolName } from "@/lib/tools/names";
import { TOOL_MAP } from "@/lib/tools/meta";
import { plainPreview } from "@/lib/utils";

const QUICK = ["reels-ideas", "video-script", "hooks", "caption", "content-plan", "ad-copy"];

type Home = {
  recent: { id: string; toolId: string; title: string; output: string; createdAt: string }[];
  upcoming: { id: string; title: string; platform: string; format: string; date: string }[];
};

export default function HomePage() {
  const { t, locale } = useI18n();
  const { user, usage } = useAppUser();
  const [data, setData] = useState<Home | null>(null);
  useEffect(() => {
    api<Home>("/api/home").then(setData).catch(() => setData({ recent: [], upcoming: [] }));
  }, []);
  const canCal = user.features.includes("calendar");

  return (
    <div className="space-y-7">
      <div className="flex items-center gap-4">
        {user.photoUrl ? (
          <img src={user.photoUrl} alt="" className="h-12 w-12 rounded-full bg-white/[0.06] object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-uv to-uv-deep font-display text-[18px] font-semibold">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-[24px] leading-tight">
            {t.dash.hello}, {user.name.split(" ")[0]}
          </h1>
          <p className="text-[14.5px] text-mist">{t.dash.sub}</p>
        </div>
      </div>

      <div className="tile p-4">
        <UsageMeter {...usage} />
      </div>

      <section>
        <h2 className="mb-3 font-sans text-[14px] font-bold tracking-normal text-mist">{t.dash.quick}</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {QUICK.map((id) => {
            const tool = TOOL_MAP[id];
            return (
              <Link
                key={id}
                href={`/tools/${id}`}
                className="flex min-h-[84px] flex-col justify-between rounded-card border border-white/[0.07] bg-white/[0.025] p-3.5 transition-colors active:bg-uv/10"
              >
                <Icon name={tool.icon} className="text-uv-soft" />
                <span className="text-[14px] font-semibold leading-tight">{tool.name[locale]}</span>
              </Link>
            );
          })}
        </div>
        {user.features.includes("trends") && (
          <Link href="/trends" className="mt-2.5 flex items-center gap-3 rounded-card border border-uv/25 bg-uv/[0.06] px-4 py-3.5">
            <Radar size={18} className="text-uv-soft" />
            <span className="flex-1 text-[14.5px] font-semibold">{t.trends.title}</span>
            <ArrowUpRight size={16} className="text-haze" />
          </Link>
        )}
      </section>

      <section className="panel !rounded-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[16px]">{t.dash.upcoming}</h2>
          {canCal && <Link href="/calendar" className="text-[13px] text-uv-soft">{t.dash.openCalendar}</Link>}
        </div>
        {!canCal ? (
          <p className="text-[14px] text-mist">
            {t.billing.features.calendar}. <Link href="/billing" className="text-uv-soft">{t.common.upgrade}</Link>
          </p>
        ) : !data ? (
          <div className="h-16 animate-pulse rounded-ctl bg-white/[0.04]" />
        ) : data.upcoming.length === 0 ? (
          <p className="text-[14px] text-mist">{t.dash.upcomingEmpty}</p>
        ) : (
          <ul className="space-y-2">
            {data.upcoming.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-ctl bg-white/[0.025] px-3 py-2.5">
                <PlatformDot platform={c.platform} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{c.title}</p>
                  <p className="text-[12px] text-haze"><LocalTime value={c.date} /></p>
                </div>
                <span className="chip">{(t.calendar.formats as Record<string, string>)[c.format] ?? c.format}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel !rounded-card p-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[16px]">{t.dash.recent}</h2>
          <Link href="/library" className="text-[13px] text-uv-soft">{t.dash.openHistory}</Link>
        </div>
        {!data ? (
          <div className="h-24 animate-pulse rounded-ctl bg-white/[0.04]" />
        ) : data.recent.length === 0 ? (
          <p className="py-2 text-[14px] text-mist">{t.dash.recentEmpty}</p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {data.recent.map((g) => (
              <li key={g.id}>
                <Link href={TOOL_MAP[g.toolId] ? `/tools/${g.toolId}?g=${g.id}` : `/library?open=${g.id}`} className="block py-3">
                  <div className="flex items-center gap-2 text-[12px] text-haze">
                    <span className="text-uv-soft">{toolName(g.toolId, locale)}</span>
                    <LocalTime value={g.createdAt} mode="relative" />
                  </div>
                  <p className="mt-1 truncate text-[14.5px] font-semibold">{g.title}</p>
                  <p className="mt-0.5 truncate text-[13px] text-mist">{plainPreview(g.output, 120)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
