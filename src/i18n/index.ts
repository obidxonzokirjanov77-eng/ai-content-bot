import en from "./en";
import ru from "./ru";
import uz, { type Dict } from "./uz";

export const LOCALES = ["uz", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "uz";

const DICTS: Record<Locale, Dict> = { uz, ru, en };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function getDictionary(locale: Locale): Dict {
  return DICTS[locale] ?? uz;
}

/** Simple "{name}" interpolation. */
export function fmt(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

export type { Dict };
