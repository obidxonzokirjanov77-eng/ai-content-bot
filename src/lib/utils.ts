export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const LOCALE_TAG: Record<string, string> = { uz: "uz-Latn-UZ", ru: "ru-RU", en: "en-GB" };

export function localeTag(locale: string) {
  return LOCALE_TAG[locale] ?? "en-GB";
}

/*
 * Browsers ship limited ICU data for Uzbek (Chrome renders "2027 M01 1"), so Uzbek dates,
 * relative times and compact numbers are formatted by hand. Other locales use Intl.
 */
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_MONTHS_SHORT = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const UZ_WEEKDAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];

const toDate = (d: Date | string) => (typeof d === "string" ? new Date(d) : d);
const pad = (n: number) => String(n).padStart(2, "0");

export function formatTime(d: Date | string, locale: string) {
  const date = toDate(d);
  if (locale === "en") return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(date);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDate(
  d: Date | string,
  locale: string,
  opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return "";
  if (locale === "uz") {
    const withTime = !!opts.timeStyle || !!opts.hour;
    const isStyle = !!opts.dateStyle;
    const showDay = isStyle || !!opts.day;
    const showMonth = isStyle || !!opts.month;
    const showYear = isStyle || !!opts.year;
    const monthName = opts.month === "short" ? UZ_MONTHS_SHORT[date.getMonth()] : UZ_MONTHS[date.getMonth()];
    const parts: string[] = [];
    if (opts.weekday) parts.push(UZ_WEEKDAYS[date.getDay()] + ",");
    if (showDay && showMonth) parts.push(`${date.getDate()}-${monthName}`);
    else if (showMonth) parts.push(monthName);
    if (showYear) parts.push(String(date.getFullYear()));
    let out = parts.join(" ");
    if (withTime) out += `, ${formatTime(date, locale)}`;
    return out;
  }
  try {
    return new Intl.DateTimeFormat(localeTag(locale), opts).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTime(d: Date | string, locale: string) {
  return formatDate(d, locale, { dateStyle: "medium", timeStyle: "short" });
}

export function formatNumber(n: number, locale: string, compact = false) {
  if (locale === "uz" && compact) {
    const f = (v: number) => (Math.round(v * 10) / 10).toString().replace(".", ",");
    if (Math.abs(n) >= 1e9) return `${f(n / 1e9)} mlrd`;
    if (Math.abs(n) >= 1e6) return `${f(n / 1e6)} mln`;
    if (Math.abs(n) >= 1e3) return `${f(n / 1e3)} ming`;
  }
  try {
    return new Intl.NumberFormat(locale === "uz" ? "ru-RU" : localeTag(locale), compact ? { notation: "compact", maximumFractionDigits: 1 } : {}).format(n);
  } catch {
    return String(n);
  }
}

export function relativeTime(d: Date | string, locale: string) {
  const date = toDate(d);
  const diff = (date.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (locale === "uz") {
    const fut = diff > 0;
    const u = (n: number, w: string) => (fut ? `${n} ${w}dan keyin` : `${n} ${w} oldin`);
    if (abs < 60) return fut ? "hozir" : "hozirgina";
    if (abs < 3600) return u(Math.round(abs / 60), "daqiqa");
    if (abs < 86400) return u(Math.round(abs / 3600), "soat");
    if (abs < 86400 * 2 && !fut) return "kecha";
    if (abs < 86400 * 30) return u(Math.round(abs / 86400), "kun");
    return formatDate(date, locale);
  }
  const rtf = new Intl.RelativeTimeFormat(localeTag(locale), { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return formatDate(date, locale);
}

export function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}

/** Strips Markdown to a short plain-text preview. */
export function plainPreview(md: string, n = 160) {
  return truncate(
    md
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`|~-]+/g, " ")
      .replace(/\[(.*?)\]\(.*?\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim(),
    n,
  );
}

/** Escapes a user string for SQL LIKE/ILIKE (backslash is Postgres' default escape character). */
export function likeEscape(s: string) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
