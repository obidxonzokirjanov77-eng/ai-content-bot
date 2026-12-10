import "server-only";
import { and, count, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { ApiError } from "./api";

/** Quota window: current calendar month (UTC). */
export function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export function nextMonthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
}

/** Kinds that count towards the monthly AI request quota. */
const COUNTED_KINDS = ["generate", "chat", "trend", "competitor", "transcribe"];

export async function getMonthlyUsage(userId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(schema.aiRequests)
    .where(
      and(
        eq(schema.aiRequests.userId, userId),
        eq(schema.aiRequests.status, "SUCCESS"),
        inArray(schema.aiRequests.kind, COUNTED_KINDS),
        gte(schema.aiRequests.createdAt, monthStart()),
      ),
    );
  return row?.n ?? 0;
}

export async function getUsageSummary(user: { id: string; plan: { monthlyRequests: number } }) {
  const used = await getMonthlyUsage(user.id);
  const limit = user.plan.monthlyRequests;
  return { used, limit, remaining: Math.max(0, limit - used), resetsAt: nextMonthStart().toISOString() };
}

export async function assertQuota(user: { id: string; role?: string; plan: { monthlyRequests: number; code: string } }) {
  // Admins (the owner) test without limits.
  if (user.role === "ADMIN") return;
  const { used, limit, resetsAt } = await getUsageSummary(user);
  if (used >= limit) {
    throw new ApiError(402, "QUOTA_EXCEEDED", "Monthly AI request limit reached", { used, limit, resetsAt });
  }
}
