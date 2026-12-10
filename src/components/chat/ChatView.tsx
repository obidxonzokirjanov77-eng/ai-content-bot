"use client";
import { ArrowUp, MessageSquare, Pencil, Plus, Square, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { Markdown } from "@/components/ui/Markdown";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api, authHeaders, ClientError } from "@/lib/client";
import { confirmAsk, haptic } from "@/lib/tg";
import { Modal } from "@/components/ui/Modal";
import { cn, relativeTime } from "@/lib/utils";

type Conv = { id: string; title: string; updatedAt: string };
type Msg = { id: string; role: "user" | "assistant"; content: string };

export function ChatView() {
  const { t, locale } = useI18n();
  const { setUsage } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const router = useRouter();
  const sp = useSearchParams();
  const activeId = sp.get("c");
  const [convs, setConvs] = useState<Conv[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const loadConvs = useCallback(async () => {
    const r = await api<{ items: Conv[] }>("/api/chat");
    setConvs(r.items);
  }, []);

  useEffect(() => {
    loadConvs().catch(() => {});
  }, [loadConvs]);

  useEffect(() => {
    if (!activeId) {
      setMsgs([]);
      return;
    }
    if (streaming) return;
    setLoadingMsgs(true);
    api<{ messages: Msg[] }>(`/api/chat/${activeId}`)
      .then((r) => setMsgs(r.messages))
      .catch(() => router.replace("/chat"))
      .finally(() => setLoadingMsgs(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  async function refreshUsage() {
    try {
      const r = await api<{ usage: { used: number; limit: number; remaining: number; resetsAt: string } }>("/api/me");
      setUsage(r.usage);
    } catch {}
  }

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || streaming) return;
    let convId = activeId;
    try {
      if (!convId) {
        const r = await api<{ item: Conv }>("/api/chat", { body: {} });
        convId = r.item.id;
        setConvs((s) => [r.item, ...s]);
        router.replace(`/chat?c=${convId}`);
      }
    } catch (e) {
      toast("error", errorText(e));
      return;
    }
    setInput("");
    const userMsg: Msg = { id: `u-${Date.now()}`, role: "user", content };
    const botId = `a-${Date.now()}`;
    setMsgs((s) => [...s, userMsg, { id: botId, role: "assistant", content: "" }]);
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch(`/api/chat/${convId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify({ content }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new ClientError(j?.error?.code ?? "INTERNAL", j?.error?.message ?? "error", res.status);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        const errAt = acc.indexOf("\u0000ERR:");
        if (errAt >= 0) {
          const code = acc.slice(errAt + 5).trim();
          acc = acc.slice(0, errAt);
          setMsgs((s) => s.map((m) => (m.id === botId ? { ...m, content: acc } : m)));
          throw new ClientError(code || "AI_ERROR", "stream error", 502);
        }
        setMsgs((s) => s.map((m) => (m.id === botId ? { ...m, content: acc } : m)));
      }
      loadConvs().catch(() => {});
      haptic("light");
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        haptic("error");
        toast("error", errorText(e));
        setMsgs((s) => s.filter((m) => !(m.id === botId && !m.content)));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      refreshUsage();
      taRef.current?.focus();
    }
  }

  async function remove(id: string) {
    if (!(await confirmAsk(t.common.confirmDelete))) return;
    await api(`/api/chat/${id}`, { method: "DELETE" }).catch((e) => toast("error", errorText(e)));
    setConvs((s) => s.filter((c) => c.id !== id));
    if (id === activeId) router.replace("/chat");
  }

  const [renaming, setRenaming] = useState<Conv | null>(null);
  const [newTitle, setNewTitle] = useState("");
  function rename(c: Conv) {
    setNewTitle(c.title);
    setRenaming(c);
  }
  async function saveRename(e: React.FormEvent) {
    e.preventDefault();
    const c = renaming;
    const title = newTitle.trim();
    if (!c || !title) return;
    setRenaming(null);
    await api(`/api/chat/${c.id}`, { method: "PATCH", body: { title } }).catch((err) => toast("error", errorText(err)));
    setConvs((s) => s.map((x) => (x.id === c.id ? { ...x, title } : x)));
  }

  const list = (
    <div className="flex h-full flex-col">
      <button
        className="btn-ghost mb-3 w-full"
        onClick={() => {
          setListOpen(false);
          router.replace("/chat");
        }}
      >
        <Plus size={16} /> {t.chat.newChat}
      </button>
      <p className="mb-2 px-1 text-[12px] font-semibold text-haze">{t.chat.conversations}</p>
      <ul className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1">
        {convs.length === 0 && <li className="px-2 py-3 text-[13px] text-haze">{t.chat.noConversations}</li>}
        {convs.map((c) => (
          <li key={c.id} className="group relative">
            <button
              onClick={() => {
                setListOpen(false);
                router.replace(`/chat?c=${c.id}`);
              }}
              className={cn(
                "w-full rounded-ctl px-3 py-2 pr-16 text-left transition-colors",
                c.id === activeId ? "bg-white/[0.07]" : "hover:bg-white/[0.04]",
              )}
            >
              <span className="block truncate text-[14px]">{c.title}</span>
              <span className="text-[11.5px] text-haze">{relativeTime(c.updatedAt, locale)}</span>
            </button>
            <span className="absolute right-1 top-1.5 flex opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <button className="btn-quiet !p-1.5" onClick={() => rename(c)} aria-label={t.chat.rename}><Pencil size={13} /></button>
              <button className="btn-quiet !p-1.5 hover:!text-danger" onClick={() => remove(c.id)} aria-label={t.common.delete}><Trash2 size={13} /></button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="grid h-[calc(100dvh-10.5rem-var(--tg-safe-area-inset-bottom,0px)-var(--tg-content-safe-area-inset-top,0px))] grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden lg:block">{list}</aside>
      {listOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setListOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[82vw] max-w-[300px] bg-[#07040e] p-4">{list}</div>
        </div>
      )}

      <section className="panel flex min-h-0 flex-col !rounded-card">
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3 lg:hidden">
          <button className="btn-quiet btn-sm" onClick={() => setListOpen(true)}>
            <MessageSquare size={15} /> {t.chat.conversations}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {loadingMsgs ? (
            <div className="flex justify-center py-20"><Spinner size={22} className="text-uv-soft" /></div>
          ) : msgs.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col justify-center">
              <h1 className="text-[24px] leading-tight sm:text-[28px]">{t.chat.emptyTitle}</h1>
              <p className="mt-2 text-mist">{t.chat.emptySub}</p>
              <div className="mt-7 grid grid-cols-1 gap-2">
                {t.chat.suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-card border border-white/[0.08] px-4 py-3 text-left text-[14.5px] text-chalk/90 transition-colors hover:border-uv/40 hover:bg-uv/[0.05]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {msgs.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-white/[0.08] px-4 py-2.5 text-[15px]">
                    {m.content}
                  </div>
                ) : (
                  <div key={m.id} className="flex gap-3">
                    <span className="mt-1 h-6 w-1 shrink-0 rounded-full bg-gradient-to-b from-uv to-uv-deep" aria-hidden />
                    <div className="min-w-0 flex-1">
                      {m.content ? (
                        <Markdown text={m.content} />
                      ) : (
                        <span className="inline-flex items-center gap-2 text-[14px] text-uv-soft">
                          <span className="h-2 w-2 animate-blink rounded-full bg-uv" /> {t.chat.thinking}
                        </span>
                      )}
                    </div>
                  </div>
                ),
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>
        <form
          className="border-t border-white/[0.06] p-3 sm:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-card border border-white/10 bg-white/[0.03] p-2 focus-within:border-uv/60">
            <textarea
              ref={taRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              maxLength={8000}
              placeholder={t.chat.placeholder}
              aria-label={t.chat.placeholder}
              className="max-h-48 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] placeholder:text-haze focus:outline-none"
            />
            {streaming ? (
              <button type="button" className="btn-ghost !p-2.5" onClick={() => abortRef.current?.abort()} aria-label={t.chat.stop}>
                <Square size={16} />
              </button>
            ) : (
              <button type="submit" className="btn-primary !p-2.5" disabled={!input.trim()} aria-label={t.common.send}>
                <ArrowUp size={18} />
              </button>
            )}
          </div>
        </form>
      </section>
      <Modal open={!!renaming} onClose={() => setRenaming(null)} title={t.chat.rename}>
        <form onSubmit={saveRename} className="flex gap-2">
          <input className="field" value={newTitle} maxLength={120} onChange={(e) => setNewTitle(e.target.value)} aria-label={t.chat.rename} />
          <button className="btn-primary">{t.common.save}</button>
        </form>
      </Modal>
    </div>
  );
}
