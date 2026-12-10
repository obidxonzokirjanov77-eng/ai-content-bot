"use client";
import { Bookmark, CalendarPlus, Check, Copy, Send, Star } from "lucide-react";
import { useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { Markdown } from "@/components/ui/Markdown";
import { PlatformDot, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/utils";
import { haptic } from "@/lib/tg";
import { TOOL_MAP } from "@/lib/tools/meta";

export type GenerationDTO = {
  id: string;
  toolId: string;
  category: string;
  title: string;
  output: string;
  isFavorite: boolean;
  createdAt: string | Date;
};

type PlanItem = { date: string; time: string; platform: string; format: string; title: string; hook: string; description: string };
type Plan = { summary: string; pillars: string[]; items: PlanItem[] };

function parsePlan(s: string): Plan | null {
  try {
    const p = JSON.parse(s);
    return Array.isArray(p?.items) ? p : null;
  } catch {
    return null;
  }
}

function planToText(p: Plan) {
  return [p.summary, "", ...p.items.map((i) => `${i.date} ${i.time} — ${i.platform}/${i.format}: ${i.title}\n  ${i.hook}\n  ${i.description}`)].join("\n");
}

function toCalendarItem(i: PlanItem) {
  const local = new Date(`${i.date}T${i.time.padStart(5, "0")}:00`);
  return {
    title: i.title,
    description: [i.hook, i.description].filter(Boolean).join("\n\n"),
    platform: i.platform,
    format: i.format,
    date: (Number.isNaN(local.getTime()) ? new Date() : local).toISOString(),
    status: "PLANNED",
    reminder: "1h",
  };
}

function PlanView({ plan }: { plan: Plan }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const scope = "personal";

  async function add(indexes: number[]) {
    setBusy(true);
    try {
      const r = await api<{ created: number }>("/api/calendar/bulk", {
        body: { items: indexes.map((i) => toCalendarItem(plan.items[i])), scope },
      });
      setAdded((s) => new Set([...s, ...indexes]));
      haptic("success");
      toast("ok", indexes.length > 1 ? fmt(t.plan.addedN, { n: r.created }) : t.plan.added);
    } catch (e) {
      toast("error", errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const remaining = plan.items.map((_, i) => i).filter((i) => !added.has(i));
  return (
    <div>
      {plan.summary && (
        <div className="mb-5">
          <h3 className="mb-1.5 text-[13px] font-semibold text-haze">{t.plan.summary}</h3>
          <p className="text-[15px] leading-relaxed text-chalk/90">{plan.summary}</p>
        </div>
      )}
      {plan.pillars?.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {plan.pillars.map((p) => (
            <span key={p} className="chip">{p}</span>
          ))}
        </div>
      )}
      <div className="mb-4 flex justify-end">
        <button className="btn-primary btn-sm" disabled={busy || remaining.length === 0} onClick={() => add(remaining)}>
          <CalendarPlus size={15} /> {t.plan.addAll}
        </button>
      </div>
      <ol className="relative space-y-3 border-l border-white/10 pl-5">
        {plan.items.map((it, i) => (
          <li key={i} className="relative">
            <span className="absolute -left-[25px] top-4 h-2.5 w-2.5 rounded-full border-2 border-void bg-uv" aria-hidden />
            <div className="tile p-4">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-mist">
                <span className="font-semibold text-chalk tabular">{formatDate(`${it.date}T12:00:00`, locale, { weekday: "short", day: "numeric", month: "long" })}</span>
                <span className="tabular">{it.time}</span>
                <span className="inline-flex items-center gap-1.5">
                  <PlatformDot platform={it.platform} /> {it.platform}
                </span>
                <span className="chip !py-0.5">{(t.calendar.formats as Record<string, string>)[it.format] ?? it.format}</span>
                <button
                  className="btn-quiet btn-sm ml-auto !py-1"
                  disabled={busy || added.has(i)}
                  onClick={() => add([i])}
                >
                  {added.has(i) ? <Check size={14} className="text-ok" /> : <CalendarPlus size={14} />}
                  {added.has(i) ? t.plan.added : t.plan.addOne}
                </button>
              </div>
              <p className="mt-2 text-[15px] font-semibold">{it.title}</p>
              {it.hook && <p className="mt-1 text-[14px] text-uv-soft">“{it.hook}”</p>}
              {it.description && <p className="mt-1.5 text-[14px] text-mist">{it.description}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function OutputView({ gen, onChange }: { gen: GenerationDTO; onChange?: (g: GenerationDTO) => void }) {
  const { t } = useI18n();
  const { user } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const tool = TOOL_MAP[gen.toolId];
  const kind = tool?.output ?? (gen.toolId === "subtitles" ? "srt" : "markdown");
  const plan = kind === "plan" ? parsePlan(gen.output) : null;
  const canSave = user.features.includes("save");
  const [fav, setFav] = useState(gen.isFavorite);
  const [copied, setCopied] = useState(false);

  const plainText = plan ? planToText(plan) : gen.output;

  async function copy() {
    await navigator.clipboard.writeText(plainText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  async function toggleFav() {
    try {
      await api(`/api/generations/${gen.id}`, { method: "PATCH", body: { isFavorite: !fav } });
      setFav(!fav);
      onChange?.({ ...gen, isFavorite: !fav });
    } catch (e) {
      toast("error", errorText(e));
    }
  }
  async function saveIdea() {
    try {
      await api("/api/ideas", {
        body: { title: gen.title, content: plainText.slice(0, 20000), tags: [gen.category], generationId: gen.id },
      });
      toast("ok", t.tool.ideaSaved);
    } catch (e) {
      toast("error", errorText(e));
    }
  }
  async function sendToChat() {
    try {
      await api(`/api/generations/${gen.id}/send`, { method: "POST" });
      haptic("success");
      toast("ok", t.tool.sentToChat);
    } catch (e) {
      toast("error", errorText(e));
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <button className="btn-quiet btn-sm" onClick={copy}>
          {copied ? <Check size={15} className="text-ok" /> : <Copy size={15} />} {copied ? t.common.copied : t.common.copy}
        </button>
        <button className="btn-quiet btn-sm" onClick={sendToChat}>
          <Send size={15} /> {t.tool.sendToChat}
        </button>
        {canSave && (
          <>
            <button className="btn-quiet btn-sm" onClick={toggleFav} aria-pressed={fav}>
              <Star size={15} className={fav ? "fill-uv text-uv" : ""} /> {fav ? t.tool.unfavorite : t.tool.favorite}
            </button>
            <button className="btn-quiet btn-sm" onClick={saveIdea}>
              <Bookmark size={15} /> {t.tool.saveIdea}
            </button>
          </>
        )}
      </div>
      {kind === "plan" ? (
        plan ? <PlanView plan={plan} /> : <p className="text-danger">{t.plan.parseError}</p>
      ) : kind === "srt" ? (
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-ctl bg-white/[0.03] p-4 text-[13px] leading-relaxed text-chalk/90 tabular">
          {gen.output}
        </pre>
      ) : (
        <Markdown text={gen.output} />
      )}
    </div>
  );
}
