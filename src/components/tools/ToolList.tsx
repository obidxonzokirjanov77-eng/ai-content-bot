"use client";
import { Lock } from "lucide-react";
import Link from "next/link";
import { useAppUser } from "@/components/app/UserContext";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/client";
import type { ToolDef } from "@/lib/tools/meta";

/** Tools rendered as rows on a track rather than a grid of identical cards. */
export function ToolList({ tools }: { tools: ToolDef[] }) {
  const { locale } = useI18n();
  const { user } = useAppUser();
  return (
    <ul className="panel divide-y divide-white/[0.06] overflow-hidden !rounded-card p-0">
      {tools.map((tool) => {
        const locked = !user.features.includes(tool.feature);
        return (
          <li key={tool.id}>
            <Link
              href={`/tools/${tool.id}`}
              className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.035] sm:px-6"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ctl bg-uv/10 text-uv-soft ring-1 ring-inset ring-uv/20">
                <Icon name={tool.icon} size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[15px] font-semibold">
                  {tool.name[locale]}
                  {locked && <Lock size={13} className="text-haze" aria-label="locked" />}
                </span>
                <span className="mt-0.5 block text-[13.5px] text-mist">{tool.description[locale]}</span>
              </span>
              <span className="hidden h-px w-10 bg-white/15 transition-all group-hover:w-16 group-hover:bg-uv sm:block" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
