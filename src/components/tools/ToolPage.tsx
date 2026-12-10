"use client";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { GenerationDTO } from "@/components/tools/OutputView";
import { ToolRunner } from "@/components/tools/ToolRunner";
import { EmptyState, Spinner } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { TOOL_MAP } from "@/lib/tools/meta";

function ToolPageInner() {
  const { t } = useI18n();
  const { toolId } = useParams<{ toolId: string }>();
  const g = useSearchParams().get("g");
  const tool = TOOL_MAP[toolId];
  const [initial, setInitial] = useState<GenerationDTO | null | undefined>(g ? undefined : null);
  useEffect(() => {
    if (!g) return;
    api<{ item: GenerationDTO }>(`/api/generations/${g}`)
      .then((r) => setInitial(r.item.toolId === toolId ? r.item : null))
      .catch(() => setInitial(null));
  }, [g, toolId]);
  if (!tool) return <EmptyState title={t.errors.NOT_FOUND} />;
  if (initial === undefined) return <div className="flex justify-center py-20"><Spinner size={22} className="text-uv-soft" /></div>;
  return <ToolRunner key={toolId} tool={tool} initial={initial} />;
}

/** Client part of /tools/[toolId]; the page itself is prerendered for every tool. */
export function ToolPageClient() {
  return (
    <Suspense>
      <ToolPageInner />
    </Suspense>
  );
}
