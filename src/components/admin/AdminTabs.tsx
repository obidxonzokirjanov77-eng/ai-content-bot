"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

export function AdminTabs() {
  const { t } = useI18n();
  const path = usePathname();
  const tabs = [
    ["/admin", t.admin.overview],
    ["/admin/users", t.admin.users],
    ["/admin/plans", t.admin.plans],
    ["/admin/requests", t.admin.requests],
    ["/admin/payments", t.admin.payments],
    ["/admin/settings", t.admin.settings],
  ] as const;
  return (
    <div className="mb-6">
      <p className="mb-3 text-[13px] font-semibold text-uv-soft">{t.admin.title}</p>
      <nav className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto border-b border-white/[0.07] px-4 sm:mx-0 sm:px-0" aria-label={t.admin.title}>
        {tabs.map(([href, label]) => {
          const active = href === "/admin" ? path === href : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[14px] font-semibold transition-colors",
                active ? "border-uv text-chalk" : "border-transparent text-mist hover:text-chalk",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
