"use client";
import { useI18n } from "@/i18n/client";

/**
 * Signature hero element: a 30-second Reels script laid out as editing tracks.
 * The content is an illustrative sample (labelled as such), not user data.
 */
const SAMPLE = {
  uz: {
    video: [
      { from: 0, to: 3, kind: "hook", text: "Kofe-mashinasiz latte? 30 soniya." },
      { from: 3, to: 19, kind: "main", text: "Sut + banka: 30 soniya chayqating, 30 soniya mikroto‘lqin" },
      { from: 19, to: 25, kind: "facts", text: "To‘liq yog‘li sut ko‘pikni uzoqroq ushlaydi" },
      { from: 25, to: 30, kind: "cta", text: "Saqlab qo‘ying" },
    ],
    text: [
      { from: 0.5, to: 3, text: "Latte. Mashinasiz." },
      { from: 8, to: 15, text: "1. banka  2. sut  3. 30 s" },
      { from: 25, to: 30, text: "Retsept ↓ izohda" },
    ],
  },
  ru: {
    video: [
      { from: 0, to: 3, kind: "hook", text: "Латте без кофемашины? 30 секунд." },
      { from: 3, to: 19, kind: "main", text: "Молоко + банка: 30 секунд трясти, 30 секунд в микроволновку" },
      { from: 19, to: 25, kind: "facts", text: "Цельное молоко дольше держит пену" },
      { from: 25, to: 30, kind: "cta", text: "Сохрани" },
    ],
    text: [
      { from: 0.5, to: 3, text: "Латте. Без машины." },
      { from: 8, to: 15, text: "1. банка  2. молоко  3. 30 с" },
      { from: 25, to: 30, text: "Рецепт ↓ в комментах" },
    ],
  },
  en: {
    video: [
      { from: 0, to: 3, kind: "hook", text: "Latte without a machine? 30 seconds." },
      { from: 3, to: 19, kind: "main", text: "Milk + jar: shake 30 s, microwave 30 s" },
      { from: 19, to: 25, kind: "facts", text: "Whole milk holds foam longer" },
      { from: 25, to: 30, kind: "cta", text: "Save this" },
    ],
    text: [
      { from: 0.5, to: 3, text: "Latte. No machine." },
      { from: 8, to: 15, text: "1. jar  2. milk  3. 30 s" },
      { from: 25, to: 30, text: "Recipe ↓ in comments" },
    ],
  },
};

const TOTAL = 30;
const pct = (s: number) => `${(s / TOTAL) * 100}%`;

const CLIP_STYLE: Record<string, string> = {
  hook: "bg-uv text-white",
  main: "bg-[#3b2275] text-chalk",
  facts: "bg-[#5b3bb0] text-white",
  cta: "bg-chalk text-void",
};

export function Timeline() {
  const { t, locale } = useI18n();
  const s = SAMPLE[locale] ?? SAMPLE.uz;
  const label: Record<string, string> = {
    hook: t.landing.trackHook,
    main: t.landing.trackMain,
    facts: t.landing.trackFacts,
    cta: t.landing.trackCta,
  };
  // Deterministic pseudo-waveform
  const bars = Array.from({ length: 120 }, (_, i) => 0.25 + Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23)) * 0.75);

  return (
    <figure className="panel relative overflow-hidden p-4 sm:p-6">
      {/* Scrolls horizontally on phones, like a real editing timeline */}
      <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="flex min-w-[680px]">
        {/* track headers */}
        <div className="hidden w-24 shrink-0 flex-col pr-3 text-[12px] text-haze sm:flex">
          <div className="h-6" />
          <div className="flex h-14 items-center">V1</div>
          <div className="flex h-9 items-center">{t.landing.trackText}</div>
          <div className="flex h-10 items-center">{t.landing.trackVoice}</div>
        </div>

        <div className="relative min-w-0 flex-1">
          {/* ruler */}
          <div className="relative h-6 border-b border-white/10 text-[10.5px] text-haze tabular">
            {[0, 5, 10, 15, 20, 25, 30].map((sec) => (
              <span
                key={sec}
                className="absolute top-0 -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
                style={{ left: pct(sec) }}
              >
                00:{String(sec).padStart(2, "0")}
              </span>
            ))}
          </div>

          {/* video track */}
          <div className="relative mt-2 h-12">
            {s.video.map((c, i) => (
              <div
                key={i}
                className={`absolute inset-y-0 overflow-hidden rounded-[10px] px-2.5 py-1.5 ${CLIP_STYLE[c.kind]} animate-rise`}
                style={{ left: `calc(${pct(c.from)} + 2px)`, width: `calc(${pct(c.to - c.from)} - 4px)`, animationDelay: `${0.15 + i * 0.12}s` }}
                title={c.text}
              >
                <div className="truncate text-[11px] font-bold opacity-80">{label[c.kind]}</div>
                <div className="truncate text-[12px] font-medium">{c.text}</div>
              </div>
            ))}
          </div>

          {/* text track */}
          <div className="relative mt-2 h-7">
            {s.text.map((c, i) => (
              <div
                key={i}
                className="absolute inset-y-0 flex items-center overflow-hidden rounded-md border border-uv/40 bg-uv/10 px-2 text-[11px] text-uv-soft"
                style={{ left: `calc(${pct(c.from)} + 2px)`, width: `calc(${pct(c.to - c.from)} - 4px)` }}
              >
                <span className="truncate">{c.text}</span>
              </div>
            ))}
          </div>

          {/* voice track: waveform */}
          <div className="mt-2 flex h-8 items-center gap-[2px] rounded-md bg-white/[0.03] px-1">
            {bars.map((h, i) => (
              <span key={i} className="w-full rounded-full bg-mist/40" style={{ height: `${h * 100}%` }} />
            ))}
          </div>

          {/* playhead */}
          <div className="pointer-events-none absolute -top-1 bottom-0 animate-sweep" style={{ left: 0 }} aria-hidden>
            <div className="relative h-full w-px bg-chalk">
              <span className="absolute -left-[5px] -top-0.5 h-2.5 w-[11px] rounded-sm bg-chalk" />
            </div>
          </div>
        </div>
      </div>
      </div>
      <figcaption className="mt-4 text-[12.5px] text-haze">{t.landing.timelineCaption}</figcaption>
    </figure>
  );
}
