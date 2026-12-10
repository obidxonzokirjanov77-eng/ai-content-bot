"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FeatureGate } from "@/components/app/FeatureGate";
import { CalendarView } from "@/components/calendar/CalendarView";
import { useI18n } from "@/i18n/client";

function Inner() {
  const { t } = useI18n();
  const date = useSearchParams().get("date");
  return (
    <FeatureGate feature="calendar" title={t.calendar.title}>
      <CalendarView initialDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined} />
    </FeatureGate>
  );
}

export default function CalendarPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
