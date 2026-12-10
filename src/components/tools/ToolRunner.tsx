"use client";
import { FileAudio, RefreshCw, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { LockedNotice, Spinner, useErrorText } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api, authHeaders } from "@/lib/client";
import { haptic } from "@/lib/tg";
import { minPlanFor, type Feature } from "@/lib/plans";
import type { FieldDef, ToolDef } from "@/lib/tools/meta";
import { OutputView, type GenerationDTO } from "./OutputView";

type GenResponse = { generation: GenerationDTO; usage: { used: number; limit: number; remaining: number; resetsAt: string } };

export function GeneratingTrack({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 py-16" role="status" aria-live="polite">
      <div className="relative h-10 w-full max-w-sm overflow-hidden rounded-ctl bg-white/[0.04]">
        <div className="absolute inset-y-2 left-2 w-1/4 rounded-md bg-uv/70" />
        <div className="absolute inset-y-2 left-[calc(25%+12px)] w-2/5 rounded-md bg-uv/30" />
        <div className="absolute inset-y-0 w-px animate-sweep bg-chalk [animation-delay:0s] [animation-duration:2.2s]" />
      </div>
      <p className="text-[14px] text-mist">{label}</p>
    </div>
  );
}

function Field({ f, value, onChange, disabled }: { f: FieldDef; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const { locale, t } = useI18n();
  const id = `f-${f.name}`;
  const label = (
    <label htmlFor={id} className="label">
      {f.label[locale]} {!f.required && f.type !== "select" && !f.label[locale].includes("(") && <span className="text-haze">({t.common.optional})</span>}
    </label>
  );
  if (f.type === "select") {
    if ((f.options?.length ?? 0) <= 1) return null; // fixed value, nothing to choose
    return (
      <div>
        {label}
        <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
          {f.options!.map((o) => (
            <option key={o.value} value={o.value} className="bg-[#120a24]">{o.label[locale]}</option>
          ))}
        </select>
      </div>
    );
  }
  if (f.type === "textarea") {
    return (
      <div className="sm:col-span-2">
        {label}
        <textarea
          id={id}
          className="field min-h-[120px] resize-y"
          value={value}
          required={f.required}
          maxLength={f.maxLength}
          placeholder={f.placeholder?.[locale]}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      </div>
    );
  }
  return (
    <div className={f.name === "topic" || f.name === "product" || f.name === "business" ? "sm:col-span-2" : ""}>
      {label}
      <input
        id={id}
        type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
        className="field"
        value={value}
        required={f.required}
        maxLength={f.maxLength}
        placeholder={f.placeholder?.[locale]}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
    </div>
  );
}

function Transcribe({ onDone }: { onDone: (r: GenResponse) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const errorText = useErrorText();
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState("auto");
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return toast("error", t.tool.fileTooBig);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("language", lang);
      const res = await fetch("/api/ai/transcribe", { method: "POST", body: fd, headers: authHeaders() });
      const j = await res.json();
      if (!res.ok) throw Object.assign(new Error(j?.error?.message), { code: j?.error?.code });
      onDone(j);
    } catch (e) {
      const code = (e as { code?: string }).code;
      toast("error", code ? ((t.errors as Record<string, string>)[code] ?? (e as Error).message) : errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="tile mt-6 p-5">
      <p className="flex items-center gap-2 font-semibold"><FileAudio size={17} className="text-uv-soft" /> {t.tool.fromFile}</p>
      <p className="mt-1.5 text-[13.5px] text-mist">{t.tool.fromFileText}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input ref={ref} type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button type="button" className="btn-ghost btn-sm" onClick={() => ref.current?.click()}>{t.tool.chooseFile}</button>
        <span className="max-w-[200px] truncate text-[13px] text-mist">{file?.name}</span>
        <select className="field !w-auto !py-1.5 text-[13px]" value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t.tool.spokenLanguage}>
          <option value="auto" className="bg-[#120a24]">{t.tool.spokenLanguage}: {t.tool.auto}</option>
          <option value="uz" className="bg-[#120a24]">O‘zbekcha</option>
          <option value="ru" className="bg-[#120a24]">Русский</option>
          <option value="en" className="bg-[#120a24]">English</option>
        </select>
        <button type="button" className="btn-primary btn-sm ml-auto" disabled={!file || busy} onClick={run}>
          {busy && <Spinner />} {busy ? t.tool.transcribing : t.tool.transcribe}
        </button>
      </div>
    </div>
  );
}

export function ToolRunner({ tool, initial }: { tool: ToolDef; initial?: GenerationDTO | null }) {
  const { t, locale } = useI18n();
  const { user, setUsage } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const locked = !user.features.includes(tool.feature);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    for (const f of tool.fields) v[f.name] = f.default ?? (f.type === "date" ? localToday : "");
    return v;
  });
  const [lang, setLang] = useState(user.outputLanguage);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GenerationDTO | null>(initial ?? null);
  const resultRef = useRef<HTMLDivElement>(null);

  function handle(r: GenResponse) {
    setResult(r.generation);
    setUsage(r.usage);
    haptic("success");
    toast("ok", t.tool.savedToHistory);
    if (window.innerWidth < 1024) setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    try {
      handle(await api<GenResponse>("/api/ai/generate", { body: { toolId: tool.id, inputs: values, language: lang } }));
    } catch (err) {
      haptic("error");
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
      <div className="lg:sticky lg:top-24">
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl bg-uv/10 text-uv-soft ring-1 ring-inset ring-uv/20">
            <Icon name={tool.icon} size={20} />
          </span>
          <div>
            <h1 className="text-[22px] leading-tight">{tool.name[locale]}</h1>
            <p className="mt-1 text-[14px] text-mist">{tool.description[locale]}</p>
          </div>
        </div>
        {locked && (
          <div className="mb-4">
            <LockedNotice plan={minPlanFor(tool.feature as Feature)} />
          </div>
        )}
        <form onSubmit={submit} className="panel space-y-4 !rounded-card p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {tool.fields.map((f) => (
              <Field key={f.name} f={f} value={values[f.name] ?? ""} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} disabled={locked || busy} />
            ))}
            <div>
              <label htmlFor="out-lang" className="label">{t.tool.outputLanguage}</label>
              <select id="out-lang" className="field" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} disabled={locked || busy}>
                <option value="uz" className="bg-[#120a24]">O‘zbekcha</option>
                <option value="ru" className="bg-[#120a24]">Русский</option>
                <option value="en" className="bg-[#120a24]">English</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn-primary w-full py-3" disabled={locked || busy}>
            {busy ? <Spinner /> : result ? <RefreshCw size={16} /> : <Sparkles size={16} />}
            {busy ? t.tool.generating : result ? t.tool.regenerate : t.tool.generate}
          </button>
        </form>
        {tool.id === "subtitles" && user.features.includes("transcribe") && <Transcribe onDone={handle} />}
      </div>

      <section ref={resultRef} className="panel min-h-[420px] scroll-mt-20 p-5 sm:p-7" aria-label={t.tool.result}>
        {busy ? (
          <GeneratingTrack label={t.tool.generating} />
        ) : result ? (
          <div className="animate-rise">
            <OutputView key={result.id} gen={result} />
          </div>
        ) : (
          <div className="flex h-full min-h-[360px] items-center justify-center text-center">
            <p className="max-w-sm text-[15px] text-mist">{t.tool.resultEmpty}</p>
          </div>
        )}
      </section>
    </div>
  );
}
