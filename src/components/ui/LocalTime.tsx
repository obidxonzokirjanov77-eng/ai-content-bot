"use client";
import { useI18n } from "@/i18n/client";
import { formatDate, formatDateTime, relativeTime } from "@/lib/utils";

/** Formats dates in the viewer's timezone (server renders may differ, so hydration warnings are suppressed). */
export function LocalTime({ value, mode = "datetime" }: { value: string | Date; mode?: "datetime" | "date" | "relative" }) {
  const { locale } = useI18n();
  const text = mode === "relative" ? relativeTime(value, locale) : mode === "date" ? formatDate(value, locale) : formatDateTime(value, locale);
  return (
    <time dateTime={new Date(value).toISOString()} suppressHydrationWarning>
      {text}
    </time>
  );
}
