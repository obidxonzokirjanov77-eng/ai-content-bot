"use client";
import { Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { ClientError } from "@/lib/client";

export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`animate-spin ${className}`} aria-hidden />;
}

export function EmptyState({ icon, title, action }: { icon?: React.ReactNode; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-card border border-dashed border-white/10 px-6 py-14 text-center">
      {icon && <div className="text-uv-soft">{icon}</div>}
      <p className="max-w-md text-[15px] text-mist">{title}</p>
      {action}
    </div>
  );
}

/** Maps an error (ClientError code) to a localized message. */
export function useErrorText() {
  const { t } = useI18n();
  return (e: unknown) => {
    if (e instanceof ClientError) {
      const msg = (t.errors as Record<string, string>)[e.code];
      if (e.code === "VALIDATION" && e.message) return `${t.errors.VALIDATION}: ${e.message}`;
      return msg ?? e.message;
    }
    return t.errors.INTERNAL;
  };
}

export function LockedNotice({ plan, compact }: { plan: string; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`tile flex ${compact ? "items-center" : "flex-col items-start"} gap-3 border-uv/30 bg-uv/[0.06] p-5`}>
      <Lock size={18} className="shrink-0 text-uv-soft" />
      <div className="flex-1">
        <p className="font-semibold">{fmt(t.tool.lockedTitle, { plan })}</p>
        {!compact && <p className="mt-1 text-[14px] text-mist">{t.tool.lockedText}</p>}
      </div>
      <Link href="/billing" className="btn-primary btn-sm">
        {t.common.upgrade}
      </Link>
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[26px] leading-tight sm:text-[30px]">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[15px] text-mist">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const PLATFORM_COLORS: Record<string, string> = {
  instagram: "#E879F9",
  tiktok: "#5EEAD4",
  youtube: "#FB7185",
  telegram: "#7DD3FC",
  facebook: "#93C5FD",
  other: "#A29FB5",
};

export function PlatformDot({ platform }: { platform: string }) {
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ background: PLATFORM_COLORS[platform] ?? PLATFORM_COLORS.other }}
      aria-hidden
    />
  );
}

export function platformColor(p: string) {
  return PLATFORM_COLORS[p] ?? PLATFORM_COLORS.other;
}
