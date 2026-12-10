"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { GenerationList } from "@/components/library/GenerationList";
import { IdeasView } from "@/components/library/IdeasView";
import type { GenerationDTO } from "@/components/tools/OutputView";
import { LockedNotice, PageHeader, Spinner } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { haptic } from "@/lib/tg";
import { cn } from "@/lib/utils";

const CATS = ["content", "script", "trends", "business", "video"] as const;
type Tab = "history" | "ideas" | "favorites";

function Generations({ favorite }: { favorite?: boolean }) {
  const { t } = useI18n();
  const sp = useSearchParams();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [items, setItems] = useState<GenerationDTO[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (p: number) => {
      const params = new URLSearchParams({ page: String(p), size: "20" });
      if (q.trim()) params.set("q", q.trim());
      if (category) params.set("category", category);
      if (favorite) params.set("favorite", "1");
      const r = await api<{ items: GenerationDTO[]; total: number }>(`/api/generations?${params}`);
      setTotal(r.total);
      setItems((prev) => (p === 1 ? r.items : [...(prev ?? []), ...r.items]));
      setPage(p);
    },
    [q, category, favorite],
  );

  useEffect(() => {
    const id = setTimeout(() => load(1).catch(() => setItems([])), 250);
    return () => clearTimeout(id);
  }, [load]);

  return (
    <>
      {!favorite && (
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row">
          <input className="field flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.history.searchPlaceholder} aria-label={t.common.search} />
          <select className="field sm:!w-52" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t.history.filterCategory}>
            <option value="" className="bg-[#120a24]">{t.common.all}</option>
            {CATS.map((c) => <option key={c} value={c} className="bg-[#120a24]">{t.categories[c]}</option>)}
          </select>
        </div>
      )}
      {items === null ? (
        <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>
      ) : (
        <>
          <GenerationList
            items={items}
            emptyText={favorite ? t.favorites.empty : q || category ? t.common.noResults : t.history.empty}
            openId={sp.get("open") ?? undefined}
            onChanged={() => load(1)}
          />
          {items.length < total && (
            <button
              className="btn-ghost mt-4 w-full"
              disabled={loadingMore}
              onClick={async () => {
                setLoadingMore(true);
                await load(page + 1).catch(() => {});
                setLoadingMore(false);
              }}
            >
              {loadingMore && <Spinner />} {t.common.next}
            </button>
          )}
        </>
      )}
    </>
  );
}

function LibraryInner() {
  const { t } = useI18n();
  const { user } = useAppUser();
  const router = useRouter();
  const sp = useSearchParams();
  const tab = (["history", "ideas", "favorites"].includes(sp.get("tab") ?? "") ? sp.get("tab") : "history") as Tab;
  const canSave = user.features.includes("save");
  const tabs: [Tab, string][] = [
    ["history", t.history.title],
    ["ideas", t.nav.saved],
    ["favorites", t.favorites.title],
  ];
  return (
    <>
      <PageHeader title={t.nav.library} sub={tab === "history" ? t.history.sub : tab === "ideas" ? t.ideas.sub : t.favorites.sub} />
      <div className="mb-5 inline-flex rounded-full border border-white/10 p-1 text-[13.5px] font-semibold" role="tablist">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              haptic("select");
              router.replace(`/library?tab=${k}`);
            }}
            className={cn("rounded-full px-3.5 py-1.5", tab === k ? "bg-chalk text-void" : "text-mist")}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "history" && <Generations />}
      {tab !== "history" && !canSave && <LockedNotice plan="PRO" />}
      {tab === "ideas" && canSave && <IdeasView embedded />}
      {tab === "favorites" && canSave && <Generations favorite />}
    </>
  );
}

export default function LibraryPage() {
  return (
    <Suspense>
      <LibraryInner />
    </Suspense>
  );
}
