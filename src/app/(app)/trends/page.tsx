"use client";
import { FeatureGate } from "@/components/app/FeatureGate";
import { TrendsView } from "@/components/trends/TrendsView";
import { useI18n } from "@/i18n/client";

export default function TrendsPage() {
  const { t } = useI18n();
  return (
    <FeatureGate feature="trends" title={t.trends.title} sub={t.trends.sub}>
      <TrendsView />
    </FeatureGate>
  );
}
