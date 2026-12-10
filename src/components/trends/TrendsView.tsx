"use client";
import { ExternalLink, Info, RefreshCw, Search, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppUser, type Usage } from "@/components/app/UserContext";
import { OutputView, type GenerationDTO } from "@/components/tools/OutputView";
import { GeneratingTrack, ToolRunner } from "@/components/tools/ToolRunner";
import { PageHeader, Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api, ClientError } from "@/lib/client";
import { TOOL_MAP } from "@/lib/tools/meta";
import { cn, formatNumber, relativeTime } from "@/lib/utils";

type GTrend = { title: string; traffic: string; pubDate: string; picture?: string; news: { title: string; url: string; source: string }[] };
type YtVideo = {
  id: string;
  title: string;
  channel: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  durationSec: number;
  thumbnail: string;
};
type Report = {
  channel: { id: string; title: string; handle: string; description: string; thumbnail: string; subscribers: number; totalViews: number; videoCount: number };
  videos: YtVideo[];
  metrics: { avgViews: number; medianViews: number; engagementRate: number; uploadsPerWeek: number; shortsShare: number };
};

const GEOS = ["UZ", "KZ", "RU", "TR", "AE", "US", "GB", "DE"];
const YT_CATS: [string, string][] = [
  ["0", "All"], ["10", "Music"], ["17", "Sports"], ["20", "Gaming"], ["22", "People & Blogs"], ["23", "Comedy"],
  ["24", "Entertainment"], ["25", "News"], ["26", "Howto & Style"], ["27", "Education"], ["28", "Science & Tech"],
];

const dur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function SourceLine({ source, fetchedAt }: { source: string; fetchedAt: string }) {
  const { t, locale } = useI18n();
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-haze">
      <span>{t.trends.source}: <span className="text-mist">{source}</span></span>
      <span>{t.trends.updated}: <span className="text-mist">{relativeTime(fetchedAt, locale)}</span></span>
    </p>
  );
}

function Notice({ code }: { code: string }) {
  const { t } = useI18n();
  if (code === "SOURCE_NOT_CONFIGURED") {
    return (
      <div className="tile flex gap-3 p-5">
        <Info size={18} className="mt-0.5 shrink-0 text-uv-soft" />
        <div>
          <p className="font-semibold">{t.trends.notConfiguredTitle}</p>
          <p className="mt-1 text-[14px] text-mist">{t.trends.notConfiguredText}</p>
        </div>
      </div>
    );
  }
  return <p className="rounded-ctl border border-danger/30 bg-danger/10 px-4 py-3 text-[14px] text-danger">{t.trends.sourceError}</p>;
}

function IdeasBox({ source, geo, category }: { source: "google" | "youtube"; geo: string; category: string }) {
  const { t } = useI18n();
  const { user, setUsage } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [niche, setNiche] = useState("");
  const [busy, setBusy] = useState(false);
  const [gen, setGen] = useState<GenerationDTO | null>(null);
  async function run() {
    setBusy(true);
    try {
      const r = await api<{ generation: GenerationDTO; usage: Usage }>(
        "/api/trends/ideas",
        { body: { source, geo, category, niche, language: user.outputLanguage } },
      );
      setGen(r.generation);
      setUsage(r.usage);
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel mt-6 p-5 sm:p-6">
      <h3 className="flex items-center gap-2 font-sans text-[16px] font-bold tracking-normal">
        <Sparkles size={17} className="text-uv-soft" /> {t.trends.ideasTitle}
      </h3>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          className="field flex-1"
          placeholder={t.trends.ideasNiche}
          aria-label={t.trends.ideasNiche}
          value={niche}
          maxLength={200}
          onChange={(e) => setNiche(e.target.value)}
        />
        <button className="btn-primary" onClick={run} disabled={busy}>
          {busy && <Spinner />} {t.trends.ideasBtn}
        </button>
      </div>
      {busy && <GeneratingTrack label={t.tool.generating} />}
      {gen && !busy && (
        <div className="mt-6 border-t border-white/[0.06] pt-6">
          <OutputView gen={gen} />
        </div>
      )}
    </div>
  );
}

function GoogleTab() {
  const { t, locale } = useI18n();
  const [geo, setGeo] = useState("UZ");
  const [data, setData] = useState<{ items: GTrend[]; fetchedAt: string; source: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setData(await api(`/api/trends/google?geo=${geo}`));
    } catch (e) {
      setData(null);
      setErr(e instanceof ClientError ? e.code : "SOURCE_ERROR");
    } finally {
      setLoading(false);
    }
  }, [geo]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="g-geo">{t.trends.country}</label>
          <select id="g-geo" className="field !w-auto" value={geo} onChange={(e) => setGeo(e.target.value)}>
            {GEOS.map((g) => <option key={g} value={g} className="bg-[#120a24]">{g}</option>)}
          </select>
        </div>
        <button className="btn-ghost btn-sm mb-0.5" onClick={load} disabled={loading}>
          {loading ? <Spinner /> : <RefreshCw size={15} />} {t.trends.refresh}
        </button>
        {data && <div className="mb-1.5 ml-auto"><SourceLine source={data.source} fetchedAt={data.fetchedAt} /></div>}
      </div>
      {err && <Notice code={err} />}
      {data && data.items.length === 0 && <p className="text-mist">{t.trends.empty}</p>}
      {data && data.items.length > 0 && (
        <>
          <ol className="panel divide-y divide-white/[0.06] !rounded-card p-0">
            {data.items.map((it, i) => (
              <li key={it.title + i} className="flex gap-4 px-5 py-4">
                <span className="w-6 shrink-0 pt-0.5 text-right font-display text-[15px] text-haze tabular">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="text-[16px] font-semibold">{it.title}</p>
                    {it.traffic && <span className="chip !py-0">{it.traffic} {t.trends.traffic.toLowerCase()}</span>}
                    {it.pubDate && <span className="text-[12px] text-haze">{relativeTime(it.pubDate, locale)}</span>}
                  </div>
                  {it.news.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {it.news.map((n) => (
                        <li key={n.url} className="text-[13.5px]">
                          <a href={n.url} target="_blank" rel="noopener noreferrer" className="group inline-flex items-start gap-1.5 text-mist hover:text-chalk">
                            <span>{n.title}</span>
                            <span className="shrink-0 text-haze">— {n.source}</span>
                            <ExternalLink size={12} className="mt-1 shrink-0 opacity-60" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <IdeasBox source="google" geo={geo} category="0" />
        </>
      )}
    </div>
  );
}

function YoutubeTab() {
  const { t, locale } = useI18n();
  const [region, setRegion] = useState("UZ");
  const [cat, setCat] = useState("0");
  const [shorts, setShorts] = useState(false);
  const [data, setData] = useState<{ items: YtVideo[]; fetchedAt: string; source: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setData(await api(`/api/trends/youtube?region=${region}&category=${cat}`));
    } catch (e) {
      setData(null);
      setErr(e instanceof ClientError ? e.code : "SOURCE_ERROR");
    } finally {
      setLoading(false);
    }
  }, [region, cat]);
  useEffect(() => {
    load();
  }, [load]);
  const items = (data?.items ?? []).filter((v) => !shorts || (v.durationSec > 0 && v.durationSec <= 180));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="y-geo">{t.trends.country}</label>
          <select id="y-geo" className="field !w-auto" value={region} onChange={(e) => setRegion(e.target.value)}>
            {GEOS.map((g) => <option key={g} value={g} className="bg-[#120a24]">{g}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="y-cat">{t.trends.category}</label>
          <select id="y-cat" className="field !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
            {YT_CATS.map(([v, n]) => <option key={v} value={v} className="bg-[#120a24]">{n}</option>)}
          </select>
        </div>
        <label className="mb-2.5 inline-flex items-center gap-2 text-[13.5px] text-mist">
          <input type="checkbox" className="h-4 w-4 accent-[#9B6CFF]" checked={shorts} onChange={(e) => setShorts(e.target.checked)} />
          {t.trends.shortsOnly}
        </label>
        <button className="btn-ghost btn-sm mb-0.5" onClick={load} disabled={loading}>
          {loading ? <Spinner /> : <RefreshCw size={15} />} {t.trends.refresh}
        </button>
        {data && <div className="mb-1.5 ml-auto"><SourceLine source={data.source} fetchedAt={data.fetchedAt} /></div>}
      </div>
      {err && <Notice code={err} />}
      {data && items.length === 0 && <p className="text-mist">{t.trends.empty}</p>}
      {items.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((v) => (
              <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer" className="group tile overflow-hidden">
                <div className="relative aspect-video bg-white/[0.04]">
                  {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
                  {v.durationSec > 0 && (
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold tabular">{dur(v.durationSec)}</span>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="line-clamp-2 text-[14px] font-semibold group-hover:text-uv-soft">{v.title}</p>
                  <p className="mt-1 text-[12.5px] text-mist">{v.channel}</p>
                  <p className="mt-2 flex flex-wrap gap-x-3 text-[12px] text-haze tabular">
                    <span>{formatNumber(v.views, locale, true)} {t.trends.views}</span>
                    <span>{formatNumber(v.likes, locale, true)} {t.trends.likes}</span>
                    <span>{formatNumber(v.comments, locale, true)} {t.trends.comments}</span>
                  </p>
                </div>
              </a>
            ))}
          </div>
          <IdeasBox source="youtube" geo={region} category={cat} />
        </>
      )}
    </div>
  );
}

function CompetitorTab() {
  const { t, locale } = useI18n();
  const { user, setUsage } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [q, setQ] = useState("");
  const [niche, setNiche] = useState("");
  const [data, setData] = useState<{ report: Report; fetchedAt: string; source: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [gen, setGen] = useState<GenerationDTO | null>(null);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setLoading(true);
    setErr(null);
    setGen(null);
    try {
      setData(await api(`/api/trends/channel?q=${encodeURIComponent(q.trim())}`));
    } catch (e2) {
      setData(null);
      if (e2 instanceof ClientError && (e2.code === "SOURCE_NOT_CONFIGURED" || e2.code === "SOURCE_ERROR")) setErr(e2.code);
      else toast("error", errorText(e2));
    } finally {
      setLoading(false);
    }
  }
  async function analyze() {
    setAiBusy(true);
    try {
      const r = await api<{ generation: GenerationDTO; usage: Usage }>("/api/trends/analyze", {
        body: { q: q.trim(), niche, language: user.outputLanguage },
      });
      setGen(r.generation);
      setUsage(r.usage);
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setAiBusy(false);
    }
  }
  const m = data?.report.metrics;
  return (
    <div>
      <form onSubmit={lookup} className="mb-5 flex flex-col gap-3 sm:flex-row">
        <input className="field flex-1" placeholder={t.trends.channelInput} aria-label={t.trends.channelInput} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn-primary" disabled={loading || !q.trim()}>
          {loading ? <Spinner /> : <Search size={16} />} {t.trends.analyze}
        </button>
      </form>
      {err && <Notice code={err} />}
      {data && m && (
        <div className="space-y-6">
          <div className="panel p-5 sm:p-6">
            <div className="flex items-center gap-4">
              {data.report.channel.thumbnail && <img src={data.report.channel.thumbnail} alt="" className="h-14 w-14 rounded-full bg-white/[0.06]" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />}
              <div className="min-w-0">
                <p className="truncate text-[18px] font-semibold">{data.report.channel.title}</p>
                <p className="text-[13px] text-mist">{data.report.channel.handle}</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {[
                [t.trends.subscribers, formatNumber(data.report.channel.subscribers, locale, true)],
                [t.trends.avgViews, formatNumber(m.avgViews, locale, true)],
                [t.trends.medianViews, formatNumber(m.medianViews, locale, true)],
                [t.trends.engagement, `${m.engagementRate}%`],
                [t.trends.perWeek, String(m.uploadsPerWeek)],
                [t.trends.shortsShare, `${m.shortsShare}%`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[12px] text-haze">{k}</dt>
                  <dd className="mt-1 font-display text-[20px] tabular">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4"><SourceLine source={data.source} fetchedAt={data.fetchedAt} /></div>
          </div>
          <div className="panel overflow-x-auto p-2 sm:p-4">
            <p className="px-3 pb-2 pt-1 text-[14px] font-semibold">{t.trends.recentVideos}</p>
            <table className="table-clean min-w-[640px]">
              <thead>
                <tr>
                  <th>{t.history.title}</th>
                  <th className="text-right">{t.trends.views}</th>
                  <th className="text-right">{t.trends.likes}</th>
                  <th className="text-right">{t.trends.comments}</th>
                  <th className="text-right">⏱</th>
                  <th>{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {data.report.videos.map((v) => (
                  <tr key={v.id}>
                    <td className="max-w-[340px]">
                      <a className="line-clamp-2 hover:text-uv-soft" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">{v.title}</a>
                    </td>
                    <td className="text-right tabular">{formatNumber(v.views, locale)}</td>
                    <td className="text-right tabular">{formatNumber(v.likes, locale)}</td>
                    <td className="text-right tabular">{formatNumber(v.comments, locale)}</td>
                    <td className="text-right tabular">{dur(v.durationSec)}</td>
                    <td className="whitespace-nowrap text-mist">{v.publishedAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel p-5 sm:p-6">
            <h3 className="font-sans text-[16px] font-bold tracking-normal">{t.trends.aiAnalysis}</h3>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input className="field flex-1" placeholder={t.trends.ideasNiche} aria-label={t.trends.ideasNiche} value={niche} onChange={(e) => setNiche(e.target.value)} />
              <button className="btn-primary" onClick={analyze} disabled={aiBusy}>
                {aiBusy && <Spinner />} {t.trends.runAi}
              </button>
            </div>
            {aiBusy && <GeneratingTrack label={t.tool.generating} />}
            {gen && !aiBusy && <div className="mt-6 border-t border-white/[0.06] pt-6"><OutputView gen={gen} /></div>}
          </div>
        </div>
      )}
    </div>
  );
}

export function TrendsView() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"google" | "youtube" | "competitor" | "manual">("google");
  const tabs = [
    ["google", t.trends.tabGoogle],
    ["youtube", t.trends.tabYoutube],
    ["competitor", t.trends.tabCompetitor],
    ["manual", t.trends.tabManual],
  ] as const;
  return (
    <>
      <PageHeader title={t.trends.title} sub={t.trends.sub} />
      <div className="scrollbar-none -mx-4 mb-6 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              "whitespace-nowrap rounded-full border px-4 py-2 text-[13.5px] font-semibold transition-colors",
              tab === k ? "border-chalk bg-chalk text-void" : "border-white/10 text-mist hover:text-chalk",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "google" && <GoogleTab />}
      {tab === "youtube" && <YoutubeTab />}
      {tab === "competitor" && <CompetitorTab />}
      {tab === "manual" && (
        <div>
          <p className="tile mb-6 flex gap-3 p-4 text-[14px] text-mist">
            <Info size={18} className="mt-0.5 shrink-0 text-uv-soft" /> {t.trends.manualNote}
          </p>
          <ToolRunner tool={TOOL_MAP["competitor-manual"]} />
        </div>
      )}
    </>
  );
}
