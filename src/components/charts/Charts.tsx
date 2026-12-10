"use client";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { formatDate, formatNumber } from "@/lib/utils";

/**
 * Single-series column chart (magnitude over time). One hue, thin columns with 4px rounded tops
 * anchored to the baseline, 2px gaps, recessive grid, per-column hover tooltip, sr-only table.
 */
export function DailyBars({ data, label, height = 180 }: { data: { day: string; n: number }[]; label: string; height?: number }) {
  const { locale, t } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.n));
  const ticks = [0, Math.ceil(max / 2), max];
  const fmtDay = (d: string) => formatDate(`${d}T00:00:00`, locale, { day: "numeric", month: "short" });
  if (data.every((d) => d.n === 0)) return <p className="py-10 text-center text-[14px] text-haze">{t.stats.noData}</p>;
  return (
    <figure>
      <div className="relative flex gap-3" style={{ height }}>
        <div className="flex flex-col justify-between py-0 text-right text-[11px] text-haze tabular" aria-hidden>
          {[...ticks].reverse().map((v) => <span key={v}>{v}</span>)}
        </div>
        <div className="relative flex-1">
          {ticks.map((v) => (
            <div key={v} className="absolute inset-x-0 border-t border-white/[0.06]" style={{ bottom: `${(v / max) * 100}%` }} aria-hidden />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => (
              <div key={d.day} className="relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${fmtDay(d.day)}: ${d.n}`}>
                <div
                  className={`w-full rounded-t-[4px] transition-opacity ${hover === null || hover === i ? "opacity-100" : "opacity-50"}`}
                  style={{ height: `${(d.n / max) * 100}%`, minHeight: d.n ? 2 : 0, background: "#9B6CFF" }}
                />
                {hover === i && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-ctl border border-white/10 bg-[#140d24] px-2.5 py-1.5 text-[12px] shadow-xl">
                    <span className="text-mist">{fmtDay(d.day)}</span> <span className="font-semibold text-chalk tabular">{d.n}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-8 mt-2 flex justify-between text-[11px] text-haze" aria-hidden>
        <span>{fmtDay(data[0].day)}</span>
        <span>{fmtDay(data[data.length - 1].day)}</span>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}><th>{d.day}</th><td>{d.n}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Ranked horizontal bars with direct labels (text in text inks, value at bar end). */
export function RankBars({ rows }: { rows: { label: string; n: number }[] }) {
  const { locale, t } = useI18n();
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="py-6 text-[14px] text-haze">{t.stats.noData}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${r.n}`}>
          <div className="mb-1 flex justify-between gap-3 text-[13px]">
            <span className="truncate text-chalk/90">{r.label}</span>
            <span className="font-semibold tabular">{formatNumber(r.n, locale)}</span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.05]">
            <div className="h-full rounded-full" style={{ width: `${(r.n / max) * 100}%`, background: "#9B6CFF" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function StatTile({ label, value }: { label: string; value: string | number }) {
  const { locale } = useI18n();
  return (
    <div className="tile p-4 sm:p-5">
      <p className="text-[12.5px] text-mist">{label}</p>
      <p className="mt-2 font-display text-[26px] leading-none tabular">{typeof value === "number" ? formatNumber(value, locale) : value}</p>
    </div>
  );
}
