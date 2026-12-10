"use client";
import { ChevronLeft, ChevronRight, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { PageHeader, PlatformDot, Spinner, platformColor, useErrorText } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk, haptic } from "@/lib/tg";
import { cn, formatDate, formatTime } from "@/lib/utils";

type Item = {
  id: string;
  title: string;
  description: string | null;
  platform: string;
  format: string;
  date: string;
  status: "IDEA" | "PLANNED" | "IN_PROGRESS" | "DONE";
  reminderAt: string | null;
  teamId: string | null;
};
type View = "month" | "week" | "day";

const PLATFORMS = ["instagram", "tiktok", "youtube", "telegram", "facebook", "other"];
const FORMATS = ["reels", "post", "story", "carousel", "short", "video", "live"];
const STATUSES = ["IDEA", "PLANNED", "IN_PROGRESS", "DONE"] as const;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mondayOf = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toLocalInput = (d: Date) => `${ymd(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

function reminderOf(item: Item): string {
  if (!item.reminderAt) return "none";
  const diff = new Date(item.date).getTime() - new Date(item.reminderAt).getTime();
  if (diff >= 86400_000 - 1000) return "1d";
  if (diff >= 3600_000 - 1000) return "1h";
  return "at";
}

function ItemEditor({
  item,
  defaultDate,
  readOnly,
  onSaved,
  onDeleted,
  onClose,
  scope,
}: {
  item: Item | null;
  defaultDate: Date;
  readOnly: boolean;
  onSaved: () => void;
  onDeleted: () => void;
  onClose: () => void;
  scope: "personal" | "team";
}) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(() => ({
    title: item?.title ?? "",
    description: item?.description ?? "",
    platform: item?.platform ?? "instagram",
    format: item?.format ?? "reels",
    date: toLocalInput(item ? new Date(item.date) : defaultDate),
    status: item?.status ?? "PLANNED",
    reminder: item ? reminderOf(item) : "1h",
  }));
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...form, date: new Date(form.date).toISOString(), description: form.description || null };
      if (item) await api(`/api/calendar/${item.id}`, { method: "PATCH", body });
      else await api("/api/calendar", { body: { ...body, scope } });
      toast("ok", t.common.saved);
      haptic("success");
      onSaved();
    } catch (err) {
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!item || !(await confirmAsk(t.common.confirmDelete))) return;
    setBusy(true);
    try {
      await api(`/api/calendar/${item.id}`, { method: "DELETE" });
      toast("ok", t.common.deleted);
      onDeleted();
    } catch (err) {
      toast("error", errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset disabled={readOnly || busy} className="space-y-4">
        <div>
          <label className="label" htmlFor="c-title">{t.calendar.itemTitle}</label>
          <input id="c-title" className="field" required maxLength={200} value={form.title} onChange={set("title")} />
        </div>
        <div>
          <label className="label" htmlFor="c-desc">{t.calendar.description}</label>
          <textarea id="c-desc" className="field min-h-[90px]" maxLength={5000} value={form.description} onChange={set("description")} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="c-platform">{t.calendar.platform}</label>
            <select id="c-platform" className="field" value={form.platform} onChange={set("platform")}>
              {PLATFORMS.map((p) => (
                <option key={p} value={p} className="bg-[#120a24]">{(t.platforms as Record<string, string>)[p]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="c-format">{t.calendar.format}</label>
            <select id="c-format" className="field" value={form.format} onChange={set("format")}>
              {FORMATS.map((f) => (
                <option key={f} value={f} className="bg-[#120a24]">{(t.calendar.formats as Record<string, string>)[f]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="c-date">{t.calendar.dateTime}</label>
            <input id="c-date" type="datetime-local" className="field" required value={form.date} onChange={set("date")} />
          </div>
          <div>
            <label className="label" htmlFor="c-status">{t.calendar.status}</label>
            <select id="c-status" className="field" value={form.status} onChange={set("status")}>
              {STATUSES.map((s) => (
                <option key={s} value={s} className="bg-[#120a24]">{t.calendar.statuses[s]}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="c-rem">{t.calendar.reminder}</label>
            <select id="c-rem" className="field" value={form.reminder} onChange={set("reminder")}>
              <option value="none" className="bg-[#120a24]">{t.calendar.reminderNone}</option>
              <option value="at" className="bg-[#120a24]">{t.calendar.reminderAt}</option>
              <option value="1h" className="bg-[#120a24]">{t.calendar.reminder1h}</option>
              <option value="1d" className="bg-[#120a24]">{t.calendar.reminder1d}</option>
            </select>
          </div>
        </div>
      </fieldset>
      {readOnly ? (
        <p className="text-[13px] text-haze">{t.calendar.readOnly}</p>
      ) : (
        <div className="flex items-center gap-2 pt-2">
          {item && (
            <button type="button" className="btn-danger btn-sm" onClick={remove} disabled={busy}>
              <Trash2 size={15} /> {t.common.delete}
            </button>
          )}
          <button type="button" className="btn-ghost ml-auto" onClick={onClose}>{t.common.cancel}</button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Spinner />} {t.common.save}
          </button>
        </div>
      )}
    </form>
  );
}

function Pill({ item, onClick, locale }: { item: Item; onClick: () => void; locale: string }) {
  const d = new Date(item.date);
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-left text-[11.5px] transition-colors hover:bg-white/10",
        item.status === "DONE" ? "text-haze line-through" : "text-chalk",
      )}
      style={{ background: `${platformColor(item.platform)}14` }}
      title={item.title}
    >
      <PlatformDot platform={item.platform} />
      <span className="tabular text-mist">{formatTime(d, locale)}</span>
      <span className="truncate">{item.title}</span>
    </button>
  );
}

export function CalendarView({ initialDate }: { initialDate?: string }) {
  const { t, locale } = useI18n();
  const { user } = useAppUser();
  const errorText = useErrorText();
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState(() => (initialDate ? new Date(`${initialDate}T00:00:00`) : startOfDay(new Date())));
  const [scope, setScope] = useState<"personal" | "team">("personal");
  const [items, setItems] = useState<Item[]>([]);
  const [canEdit, setCanEdit] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ item: Item | null; date: Date } | null>(null);

  const range = useMemo(() => {
    if (view === "day") return { from: startOfDay(cursor), to: addDays(startOfDay(cursor), 1) };
    if (view === "week") return { from: mondayOf(cursor), to: addDays(mondayOf(cursor), 7) };
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const from = mondayOf(first);
    return { from, to: addDays(from, 42) };
  }, [view, cursor]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await api<{ items: Item[]; canEdit: boolean }>(
        `/api/calendar?from=${range.from.toISOString()}&to=${range.to.toISOString()}&scope=${scope}`,
      );
      setItems(r.items);
      setCanEdit(r.canEdit);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from.getTime(), range.to.getTime(), scope]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const it of items) {
      const k = ymd(new Date(it.date));
      m.set(k, [...(m.get(k) ?? []), it]);
    }
    return m;
  }, [items]);

  function move(dir: number) {
    if (view === "day") setCursor((c) => addDays(c, dir));
    else if (view === "week") setCursor((c) => addDays(c, dir * 7));
    else setCursor((c) => new Date(c.getFullYear(), c.getMonth() + dir, 1));
  }

  const title =
    view === "month"
      ? `${t.calendar.months[cursor.getMonth()]} ${cursor.getFullYear()}`
      : view === "week"
        ? `${formatDate(range.from, locale, { day: "numeric", month: "short" })} – ${formatDate(addDays(range.to, -1), locale, { day: "numeric", month: "short", year: "numeric" })}`
        : formatDate(cursor, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const today = startOfDay(new Date());
  const openNew = (d: Date) => {
    if (!canEdit) return;
    const at = new Date(d);
    at.setHours(18, 0, 0, 0);
    setEditor({ item: null, date: at });
  };

  async function toggleDone(it: Item) {
    if (!canEdit) return;
    const status = it.status === "DONE" ? "PLANNED" : "DONE";
    setItems((s) => s.map((x) => (x.id === it.id ? { ...x, status } : x)));
    await api(`/api/calendar/${it.id}`, { method: "PATCH", body: { status } }).catch(() => load());
  }

  const dayList = (d: Date) => {
    const list = byDay.get(ymd(d)) ?? [];
    if (!list.length) return <p className="py-3 text-[13.5px] text-haze">{t.calendar.emptyDay}</p>;
    return (
      <ul className="space-y-2">
        {list.map((it) => (
          <li key={it.id} className="tile flex items-start gap-3 p-3.5">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-[#9B6CFF]"
              checked={it.status === "DONE"}
              onChange={() => toggleDone(it)}
              disabled={!canEdit}
              aria-label={t.calendar.statuses.DONE}
            />
            <button className="min-w-0 flex-1 text-left" onClick={() => setEditor({ item: it, date: new Date(it.date) })}>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-mist">
                <span className="tabular font-semibold text-chalk">
                  {formatTime(it.date, locale)}
                </span>
                <span className="inline-flex items-center gap-1.5"><PlatformDot platform={it.platform} /> {(t.platforms as Record<string, string>)[it.platform] ?? it.platform}</span>
                <span className="chip !py-0">{(t.calendar.formats as Record<string, string>)[it.format] ?? it.format}</span>
                <span className="chip !py-0">{t.calendar.statuses[it.status]}</span>
              </div>
              <p className={cn("mt-1 text-[15px] font-semibold", it.status === "DONE" && "text-mist line-through")}>{it.title}</p>
              {it.description && <p className="mt-1 line-clamp-2 text-[13.5px] text-mist">{it.description}</p>}
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      <PageHeader
        title={t.calendar.title}
        actions={
          <>
            <Link href="/tools/content-plan" className="btn-ghost btn-sm">
              <Sparkles size={15} /> {t.calendar.generatePlan}
            </Link>
            {canEdit && (
              <button className="btn-primary btn-sm" onClick={() => openNew(view === "month" ? (sameDay(cursor, today) || cursor < today ? today : cursor) : cursor)}>
                <Plus size={15} /> {t.calendar.newItem}
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button className="btn-quiet !p-2" onClick={() => move(-1)} aria-label={t.common.prev}><ChevronLeft size={18} /></button>
          <button className="btn-quiet !p-2" onClick={() => move(1)} aria-label={t.common.next}><ChevronRight size={18} /></button>
          <button className="btn-ghost btn-sm" onClick={() => setCursor(startOfDay(new Date()))}>{t.common.today}</button>
        </div>
        <h2 className="font-sans text-[17px] font-bold capitalize tracking-normal">{title}</h2>
        {loading && <Spinner className="text-uv-soft" />}
        <div className="ml-auto flex flex-wrap gap-2">
          {user.teamId && (
            <div className="inline-flex rounded-full border border-white/10 p-0.5 text-[13px]" role="tablist">
              {(["personal", "team"] as const).map((s) => (
                <button
                  key={s}
                  role="tab"
                  aria-selected={scope === s}
                  onClick={() => setScope(s)}
                  className={cn("rounded-full px-3 py-1", scope === s ? "bg-white/10 text-chalk" : "text-mist")}
                >
                  {s === "personal" ? t.calendar.personal : t.calendar.teamScope}
                </button>
              ))}
            </div>
          )}
          <div className="inline-flex rounded-full border border-white/10 p-0.5 text-[13px]" role="tablist">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={cn("rounded-full px-3 py-1", view === v ? "bg-chalk text-void" : "text-mist hover:text-chalk")}
              >
                {t.calendar[v]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="mb-4 rounded-ctl border border-danger/30 bg-danger/10 px-4 py-3 text-[14px] text-danger">{error}</p>}

      {view === "month" && (
        <div className="panel overflow-hidden !rounded-card p-0">
          <div className="grid grid-cols-7 border-b border-white/[0.06] text-center text-[12px] font-semibold text-haze">
            {t.calendar.weekdays.map((w) => (
              <div key={w} className="py-2.5">{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 42 }, (_, i) => addDays(range.from, i)).map((d, i) => {
              const list = byDay.get(ymd(d)) ?? [];
              const inMonth = d.getMonth() === cursor.getMonth();
              const isToday = sameDay(d, today);
              return (
                <div
                  key={i}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (list.length) {
                      setCursor(d);
                      setView("day");
                    } else openNew(d);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && (list.length ? (setCursor(d), setView("day")) : openNew(d))}
                  className={cn(
                    "min-h-[74px] cursor-pointer border-b border-r border-white/[0.05] p-1 transition-colors hover:bg-white/[0.03] sm:min-h-[112px] sm:p-1.5",
                    (i + 1) % 7 === 0 && "border-r-0",
                    !inMonth && "bg-black/40",
                  )}
                >
                  <div
                    className={cn(
                      "mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[12px] tabular",
                      isToday ? "bg-uv font-bold text-white" : inMonth ? "text-chalk" : "text-haze/60",
                    )}
                  >
                    {d.getDate()}
                  </div>
                  {/* Mobile: dots; desktop: pills */}
                  <div className="flex flex-wrap gap-1 sm:hidden">
                    {list.slice(0, 4).map((it) => (
                      <PlatformDot key={it.id} platform={it.platform} />
                    ))}
                  </div>
                  <div className="hidden space-y-0.5 sm:block">
                    {list.slice(0, 3).map((it) => (
                      <Pill key={it.id} item={it} locale={locale} onClick={() => setEditor({ item: it, date: new Date(it.date) })} />
                    ))}
                    {list.length > 3 && <p className="px-1.5 text-[11px] text-uv-soft">{fmt(t.calendar.more, { n: list.length - 3 })}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === "week" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d) => (
            <div key={d.toISOString()} className={cn("tile min-h-[120px] p-3", sameDay(d, today) && "border-uv/40")}>
              <button className="mb-2 flex w-full items-baseline justify-between text-left" onClick={() => { setCursor(d); setView("day"); }}>
                <span className="text-[12px] font-semibold text-haze">{t.calendar.weekdays[(d.getDay() + 6) % 7]}</span>
                <span className={cn("text-[18px] font-display tabular", sameDay(d, today) && "text-uv-soft")}>{d.getDate()}</span>
              </button>
              <div className="space-y-1">
                {(byDay.get(ymd(d)) ?? []).map((it) => (
                  <Pill key={it.id} item={it} locale={locale} onClick={() => setEditor({ item: it, date: new Date(it.date) })} />
                ))}
              </div>
              {canEdit && (
                <button className="mt-2 text-[12px] text-haze hover:text-chalk" onClick={() => openNew(d)}>
                  + {t.common.add}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {view === "day" && (
        <div className="panel p-5 sm:p-6">
          {dayList(cursor)}
          {canEdit && (
            <button className="btn-ghost btn-sm mt-4" onClick={() => openNew(cursor)}>
              <Plus size={15} /> {t.calendar.newItem}
            </button>
          )}
        </div>
      )}

      <Modal open={!!editor} onClose={() => setEditor(null)} title={editor?.item ? t.calendar.editItem : t.calendar.newItem}>
        {editor && (
          <ItemEditor
            key={editor.item?.id ?? editor.date.toISOString()}
            item={editor.item}
            defaultDate={editor.date}
            readOnly={!canEdit}
            scope={scope}
            onClose={() => setEditor(null)}
            onSaved={() => {
              setEditor(null);
              load();
            }}
            onDeleted={() => {
              setEditor(null);
              load();
            }}
          />
        )}
      </Modal>
    </>
  );
}
