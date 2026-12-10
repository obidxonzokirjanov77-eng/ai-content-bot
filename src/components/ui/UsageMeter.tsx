"use client";
import { useI18n } from "@/i18n/client";
import { formatDate } from "@/lib/utils";

/** Usage rendered as a timeline track: filled clip = used requests, playhead = current position. */
export function UsageMeter({
  used,
  limit,
  resetsAt,
  compact,
}: {
  used: number;
  limit: number;
  resetsAt: string;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 100;
  const danger = pct >= 90;
  return (
    <div className={compact ? "w-40" : "w-full"}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[12px]">
        <span className="text-mist">{compact ? "AI" : t.dash.usage}</span>
        <span className="tabular font-semibold">
          <span className={danger ? "text-danger" : "text-chalk"}>{used}</span>
          <span className="text-haze"> / {limit}</span>
        </span>
      </div>
      <div className="relative h-2.5 rounded-full bg-white/[0.06]" role="meter" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={t.dash.usage}>
        <div
          className={`absolute inset-y-0 left-0 origin-left animate-grow rounded-full ${danger ? "bg-danger" : "bg-gradient-to-r from-uv-deep to-uv"}`}
          style={{ width: `${pct}%` }}
        />
        <div className="absolute -top-1 bottom-[-4px] w-[2px] rounded bg-chalk" style={{ left: `calc(${pct}% - 1px)` }} />
      </div>
      {!compact && (
        <p className="mt-2 text-[12px] text-haze">
          {t.dash.resets} {formatDate(resetsAt, locale)}
        </p>
      )}
    </div>
  );
}
