"use client";
import { Eye, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { OutputView, type GenerationDTO } from "@/components/tools/OutputView";
import { EmptyState, useErrorText } from "@/components/ui/Feedback";
import { LocalTime } from "@/components/ui/LocalTime";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk } from "@/lib/tg";
import { toolName } from "@/lib/tools/names";
import { plainPreview } from "@/lib/utils";

function previewOf(output: string) {
  if (output.startsWith("{")) {
    try {
      return String(JSON.parse(output)?.summary ?? "");
    } catch {
      return output;
    }
  }
  return output;
}


export function GenerationList({ items: initial, emptyText, openId, onChanged }: { items: GenerationDTO[]; emptyText: string; openId?: string; onChanged?: () => void }) {
  const { t, locale } = useI18n();
  const { user } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState<GenerationDTO | null>(null);
  const canSave = user.features.includes("save");

  useEffect(() => setItems(initial), [initial]);
  useEffect(() => {
    if (!openId) return;
    const found = initial.find((g) => g.id === openId);
    if (found) setOpen(found);
    else api<{ item: GenerationDTO }>(`/api/generations/${openId}`).then((r) => setOpen(r.item)).catch(() => {});
  }, [openId, initial]);

  async function remove(g: GenerationDTO) {
    if (!(await confirmAsk(t.common.confirmDelete))) return;
    try {
      await api(`/api/generations/${g.id}`, { method: "DELETE" });
      setItems((s) => s.filter((x) => x.id !== g.id));
      toast("ok", t.common.deleted);
      onChanged?.();
    } catch (e) {
      toast("error", errorText(e));
    }
  }
  async function toggleFav(g: GenerationDTO) {
    try {
      await api(`/api/generations/${g.id}`, { method: "PATCH", body: { isFavorite: !g.isFavorite } });
      setItems((s) => s.map((x) => (x.id === g.id ? { ...x, isFavorite: !g.isFavorite } : x)));
    } catch (e) {
      toast("error", errorText(e));
    }
  }

  if (items.length === 0) return <EmptyState title={emptyText} action={<Link href="/create" className="btn-primary btn-sm">{t.tool.generate}</Link>} />;

  return (
    <>
      <ul className="panel divide-y divide-white/[0.06] !rounded-card p-0">
        {items.map((g) => (
          <li key={g.id} className="flex items-start gap-3 px-4 py-4 sm:px-6">
            <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(g)}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-haze">
                <span className="font-semibold text-uv-soft">{toolName(g.toolId, locale)}</span>
                <LocalTime value={g.createdAt} />
              </div>
              <p className="mt-1 truncate text-[15px] font-semibold">{g.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[13.5px] text-mist">{plainPreview(previewOf(g.output), 220)}</p>
            </button>
            <div className="flex shrink-0 items-center">
              <button className="btn-quiet !p-2" onClick={() => setOpen(g)} aria-label={t.common.open}><Eye size={16} /></button>
              {canSave && (
                <button className="btn-quiet !p-2" onClick={() => toggleFav(g)} aria-label={g.isFavorite ? t.tool.unfavorite : t.tool.favorite} aria-pressed={g.isFavorite}>
                  <Star size={16} className={g.isFavorite ? "fill-uv text-uv" : ""} />
                </button>
              )}
              <button className="btn-quiet !p-2 hover:!text-danger" onClick={() => remove(g)} aria-label={t.common.delete}><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
      </ul>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ""} wide>
        {open && (
          <>
            <p className="-mt-3 mb-5 text-[13px] text-uv-soft">{toolName(open.toolId, locale)}</p>
            <OutputView gen={open} onChange={(g) => setItems((s) => s.map((x) => (x.id === g.id ? g : x)))} />
          </>
        )}
      </Modal>
    </>
  );
}
