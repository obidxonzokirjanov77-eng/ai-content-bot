"use client";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { relativeTime } from "@/lib/utils";

type N = { id: string; title: string; body: string | null; link: string | null; read: boolean; createdAt: string };

export function NotificationBell() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<N[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: N[]; unread: number }>("/api/notifications");
      setItems(r.items);
      setUnread(r.unread);
    } catch {
      /* offline or signed out — try again next tick */
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function markAll() {
    await api("/api/notifications", { body: { all: true } }).catch(() => {});
    setItems((s) => s.map((n) => ({ ...n, read: true })));
    setUnread(0);
  }

  return (
    <div className="relative" ref={box}>
      <button
        className="btn-quiet relative !p-2"
        aria-label={`${t.notif.title}${unread ? ` (${unread})` : ""}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={19} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-uv px-1 text-[10px] font-bold text-white tabular">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="panel absolute -right-2 top-12 z-50 w-[min(94vw,360px)] animate-pop !rounded-card bg-[#0f0a1c]/95 p-2 shadow-2xl">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-[14px] font-semibold">{t.notif.title}</p>
            {unread > 0 && (
              <button className="text-[12px] text-uv-soft hover:text-chalk" onClick={markAll}>
                {t.notif.markAll}
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 && <p className="px-3 py-8 text-center text-[14px] text-haze">{t.notif.empty}</p>}
            {items.map((n) => {
              const inner = (
                <>
                  <div className="flex items-start gap-2">
                    {!n.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-uv" />}
                    <p className="text-[14px] font-semibold leading-snug">{n.title}</p>
                  </div>
                  {n.body && <p className="mt-0.5 text-[13px] text-mist">{n.body}</p>}
                  <p className="mt-1 text-[11.5px] text-haze">{relativeTime(n.createdAt, locale)}</p>
                </>
              );
              return n.link ? (
                <Link key={n.id} href={n.link} onClick={() => setOpen(false)} className="block rounded-ctl px-3 py-2.5 hover:bg-white/[0.05]">
                  {inner}
                </Link>
              ) : (
                <div key={n.id} className="rounded-ctl px-3 py-2.5">{inner}</div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
