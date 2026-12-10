"use client";
import { ArrowUpRight, MessageSquare, Radar } from "lucide-react";
import Link from "next/link";
import { ToolList } from "@/components/tools/ToolList";
import { PageHeader } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";
import { CATEGORY_META, toolsByCategory, type Category } from "@/lib/tools/meta";

const ORDER: Category[] = ["content", "script", "video", "business"];

export default function CreatePage() {
  const { t, locale } = useI18n();
  return (
    <>
      <PageHeader title={t.nav.create} />
      <div className="mb-8 grid grid-cols-2 gap-2.5">
        <Link href="/chat" className="flex items-center gap-2.5 rounded-card border border-white/[0.07] bg-white/[0.025] px-4 py-3.5">
          <MessageSquare size={18} className="text-uv-soft" />
          <span className="flex-1 text-[14px] font-semibold">{t.nav.chat}</span>
          <ArrowUpRight size={15} className="text-haze" />
        </Link>
        <Link href="/trends" className="flex items-center gap-2.5 rounded-card border border-white/[0.07] bg-white/[0.025] px-4 py-3.5">
          <Radar size={18} className="text-uv-soft" />
          <span className="flex-1 text-[14px] font-semibold">{t.nav.trends}</span>
          <ArrowUpRight size={15} className="text-haze" />
        </Link>
      </div>
      <div className="space-y-9">
        {ORDER.map((c) => (
          <section key={c} id={c} className="scroll-mt-20">
            <h2 className="text-[18px]">{CATEGORY_META[c].name[locale]}</h2>
            <p className="mb-3 mt-1 text-[13.5px] text-mist">{CATEGORY_META[c].description[locale]}</p>
            <ToolList tools={toolsByCategory(c)} />
          </section>
        ))}
      </div>
    </>
  );
}
