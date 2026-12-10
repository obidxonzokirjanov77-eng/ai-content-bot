"use client";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { useAppUser } from "@/components/app/UserContext";
import { EmptyState } from "@/components/ui/Feedback";
import { useI18n } from "@/i18n/client";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { user } = useAppUser();
  if (user.role !== "ADMIN") return <EmptyState title={t.errors.FORBIDDEN} />;
  return (
    <>
      <AdminTabs />
      {children}
    </>
  );
}
