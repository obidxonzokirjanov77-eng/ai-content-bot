"use client";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { EmptyState, PageHeader, Spinner, useErrorText } from "@/components/ui/Feedback";
import { LocalTime } from "@/components/ui/LocalTime";
import { Markdown } from "@/components/ui/Markdown";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk, haptic } from "@/lib/tg";
import { cn } from "@/lib/utils";

type Idea = { id: string; title: string; content: string; tags: string[]; updatedAt: string; teamId: string | null };

function Editor({ idea, scope, onDone }: { idea: Idea | null; scope: string; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [title, setTitle] = useState(idea?.title ?? "");
  const [content, setContent] = useState(idea?.content ?? "");
  const [tags, setTags] = useState(idea?.tags.join(", ") ?? "");
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const body = { title, content, tags: tags.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12) };
    try {
      if (idea) await api(`/api/ideas/${idea.id}`, { method: "PATCH", body });
      else await api("/api/ideas", { body: { ...body, scope } });
      toast("ok", t.common.saved);
      haptic("success");
      onDone();
    } catch (err) {
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="label" htmlFor="i-title">{t.ideas.ideaTitle}</label>
        <input id="i-title" className="field" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="i-content">{t.ideas.content}</label>
        <textarea id="i-content" className="field min-h-[220px]" required maxLength={20000} value={content} onChange={(e) => setContent(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="i-tags">{t.ideas.tags}</label>
        <input id="i-tags" className="field" value={tags} onChange={(e) => setTags(e.target.value)} />
        <p className="mt-1 text-[12px] text-haze">{t.ideas.tagsHint}</p>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onDone}>{t.common.cancel}</button>
        <button className="btn-primary" disabled={busy}>{busy && <Spinner />} {t.common.save}</button>
      </div>
    </form>
  );
}

export function IdeasView({ embedded }: { embedded?: boolean } = {}) {
  const { t } = useI18n();
  const { user } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [scope, setScope] = useState<"personal" | "team">("personal");
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [items, setItems] = useState<Idea[] | null>(null);
  const [editing, setEditing] = useState<Idea | null | "new">(null);
  const [viewing, setViewing] = useState<Idea | null>(null);
  const readOnly = scope === "team" && user.teamRole === "VIEWER";

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ scope });
    if (q.trim()) sp.set("q", q.trim());
    if (tag) sp.set("tag", tag);
    try {
      const r = await api<{ items: Idea[] }>(`/api/ideas?${sp}`);
      setItems(r.items);
    } catch (e) {
      toast("error", errorText(e));
      setItems([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, q, tag]);

  useEffect(() => {
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  async function remove(i: Idea) {
    if (!(await confirmAsk(t.common.confirmDelete))) return;
    try {
      await api(`/api/ideas/${i.id}`, { method: "DELETE" });
      setItems((s) => s?.filter((x) => x.id !== i.id) ?? null);
      toast("ok", t.common.deleted);
    } catch (e) {
      toast("error", errorText(e));
    }
  }

  const allTags = [...new Set((items ?? []).flatMap((i) => i.tags))].slice(0, 20);

  return (
    <>
      {embedded ? (
        !readOnly && (
          <div className="mb-4 flex justify-end">
            <button className="btn-primary btn-sm" onClick={() => setEditing("new")}><Plus size={15} /> {t.ideas.newIdea}</button>
          </div>
        )
      ) : (
        <PageHeader
          title={t.ideas.title}
          sub={t.ideas.sub}
          actions={!readOnly && <button className="btn-primary btn-sm" onClick={() => setEditing("new")}><Plus size={15} /> {t.ideas.newIdea}</button>}
        />
      )}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-haze" />
          <input className="field !pl-10" placeholder={t.ideas.searchPlaceholder} aria-label={t.common.search} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {user.teamId && (
          <div className="inline-flex rounded-full border border-white/10 p-0.5 text-[13px]" role="tablist">
            {(["personal", "team"] as const).map((s) => (
              <button key={s} role="tab" aria-selected={scope === s} onClick={() => setScope(s)} className={cn("rounded-full px-3 py-1", scope === s ? "bg-white/10 text-chalk" : "text-mist")}>
                {s === "personal" ? t.calendar.personal : t.calendar.teamScope}
              </button>
            ))}
          </div>
        )}
      </div>
      {allTags.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {allTags.map((tg) => (
            <button key={tg} onClick={() => setTag(tag === tg ? null : tg)} className={cn("chip", tag === tg && "border-uv bg-uv/15 text-chalk")}>
              #{tg}
            </button>
          ))}
        </div>
      )}
      {items === null ? (
        <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>
      ) : items.length === 0 ? (
        <EmptyState title={q || tag ? t.common.noResults : t.ideas.empty} />
      ) : (
        <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
          {items.map((i) => (
            <article key={i.id} className="tile mb-4 break-inside-avoid p-5">
              <button className="block w-full text-left" onClick={() => setViewing(i)}>
                <h3 className="font-sans text-[15.5px] font-bold tracking-normal">{i.title}</h3>
                <p className="mt-2 line-clamp-6 whitespace-pre-line text-[13.5px] leading-relaxed text-mist">{i.content.replace(/[#*_`>|]/g, "")}</p>
              </button>
              <div className="mt-4 flex items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {i.tags.map((tg) => <span key={tg} className="text-[12px] text-uv-soft">#{tg}</span>)}
                </div>
                <span className="text-[11.5px] text-haze"><LocalTime value={i.updatedAt} mode="date" /></span>
                {!readOnly && (
                  <>
                    <button className="btn-quiet !p-1.5" onClick={() => setEditing(i)} aria-label={t.common.edit}><Pencil size={14} /></button>
                    <button className="btn-quiet !p-1.5 hover:!text-danger" onClick={() => remove(i)} aria-label={t.common.delete}><Trash2 size={14} /></button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? t.ideas.newIdea : t.common.edit} wide>
        {editing !== null && (
          <Editor idea={editing === "new" ? null : editing} scope={scope} onDone={() => { setEditing(null); load(); }} />
        )}
      </Modal>
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.title ?? ""} wide>
        {viewing && <Markdown text={viewing.content} />}
      </Modal>
    </>
  );
}
