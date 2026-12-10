"use client";
import { useCallback, useEffect, useState } from "react";
import { PlanEditor } from "@/components/admin/PlanEditor";
import { Spinner } from "@/components/ui/Feedback";
import { api } from "@/lib/client";

type Plan = Parameters<typeof PlanEditor>[0]["plan"];

export default function AdminPlans() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const load = useCallback(() => api<{ items: Omit<Plan, "users">[] }>("/api/admin/plans").then((r) => setPlans(r.items.map((p) => ({ ...p, users: -1 })))), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  if (!plans) return <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>;
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      {plans.map((p) => <PlanEditor key={p.id} plan={p} onSaved={load} />)}
    </div>
  );
}
