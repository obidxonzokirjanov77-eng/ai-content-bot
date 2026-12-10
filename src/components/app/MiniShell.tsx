"use client";
import { CalendarRange, LayoutDashboard, MessageSquare, Sparkles, User, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark } from "@/components/ui/Logo";
import { UsageMeter } from "@/components/ui/UsageMeter";
import type { Dict } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { haptic, tgApp } from "@/lib/tg";
import { cn } from "@/lib/utils";
import { NotificationBell } from "./NotificationBell";
import { useAppUser } from "./UserContext";

const TABS: { href: string; icon: LucideIcon; label: (t: Dict) => string; match: (p: string) => boolean }[] = [
  { href: "/", icon: LayoutDashboard, label: (t) => t.nav.dashboard, match: (p) => p === "/" },
  { href: "/create", icon: Sparkles, label: (t) => t.nav.create, match: (p) => p.startsWith("/create") || p.startsWith("/tools") || p.startsWith("/trends") },
  { href: "/chat", icon: MessageSquare, label: (t) => t.nav.chat, match: (p) => p.startsWith("/chat") },
  { href: "/calendar", icon: CalendarRange, label: (t) => t.nav.calendar, match: (p) => p.startsWith("/calendar") },
  { href: "/profile", icon: User, label: (t) => t.nav.profile, match: (p) => ["/profile", "/library", "/billing", "/team", "/stats", "/settings", "/admin"].some((x) => p.startsWith(x)) },
];

const ROOTS = new Set(TABS.map((t) => t.href));

/** Mini App chrome: compact top bar, bottom tabs and Telegram's native Back button on inner pages. */
export function MiniShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { usage } = useAppUser();
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    const bb = tgApp()?.BackButton;
    if (!bb) return;
    const back = () => router.back();
    if (ROOTS.has(path)) bb.hide();
    else {
      bb.show();
      bb.onClick(back);
    }
    return () => bb.offClick(back);
  }, [path, router]);

  return (
    <div className="min-h-dvh pt-[var(--tg-content-safe-area-inset-top,0px)]">
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-black/75 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          <Link href="/" aria-label="AI CONTENT" className="flex items-center gap-2">
            <LogoMark size={26} />
            <span className="hidden font-display text-[14px] font-semibold min-[380px]:inline">AI CONTENT</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <UsageMeter {...usage} compact />
            <NotificationBell />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-[calc(5.5rem+var(--tg-safe-area-inset-bottom,env(safe-area-inset-bottom)))] pt-6">
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-black/90 pb-[var(--tg-safe-area-inset-bottom,env(safe-area-inset-bottom))] backdrop-blur-xl"
        aria-label="Main"
      >
        <div className="mx-auto grid max-w-5xl grid-cols-5">
          {TABS.map((tab) => {
            const active = tab.match(path);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={() => !active && haptic("select")}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex min-w-0 flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-[11px] font-medium", active ? "text-chalk" : "text-haze")}
              >
                {active && <span className="absolute inset-x-6 top-0 h-[2px] rounded-full bg-uv" aria-hidden />}
                <tab.icon size={21} strokeWidth={1.75} className={active ? "text-uv-soft" : ""} />
                <span className="max-w-full truncate">{tab.label(t)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
