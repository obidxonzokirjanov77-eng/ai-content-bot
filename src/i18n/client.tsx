"use client";
import { createContext, useContext, useMemo, useState } from "react";
import { getDictionary, isLocale, type Dict, type Locale } from ".";

const Ctx = createContext<{ locale: Locale; t: Dict; setLocale: (l: string) => void } | null>(null);

/** Locale lives on the client: it comes from the user's profile (or Telegram language) after sign-in. */
export function I18nProvider({ children, initial = "uz" }: { children: React.ReactNode; initial?: Locale }) {
  const [locale, setL] = useState<Locale>(initial);
  const value = useMemo(
    () => ({
      locale,
      t: getDictionary(locale),
      setLocale: (l: string) => {
        if (isLocale(l)) {
          setL(l);
          document.documentElement.lang = l;
        }
      },
    }),
    [locale],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside I18nProvider");
  return v;
}
