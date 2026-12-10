"use client";
import { LockedNotice, PageHeader } from "@/components/ui/Feedback";
import { minPlanFor, type Feature } from "@/lib/plans";
import { useAppUser } from "./UserContext";

/** Shows an upgrade card instead of the page when the plan lacks a feature. */
export function FeatureGate({ feature, title, sub, children }: { feature: Feature; title: string; sub?: string; children: React.ReactNode }) {
  const { user } = useAppUser();
  if (user.features.includes(feature)) return <>{children}</>;
  return (
    <>
      <PageHeader title={title} sub={sub} />
      <LockedNotice plan={minPlanFor(feature)} />
    </>
  );
}
