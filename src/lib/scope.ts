import "server-only";
import { and, eq, isNull, type SQL } from "drizzle-orm";
import { schema } from "@/db";
import { ApiError } from "./api";
import { getUserTeam } from "./auth";

type Scoped = { userId: string; teamId: string | null };

/** Resolves "personal" | "team" scope for shared resources (ideas, calendar). */
export async function resolveScope(userId: string, scope: string | null | undefined) {
  if (scope !== "team") return { teamId: null as string | null, canEdit: true };
  const t = await getUserTeam(userId);
  if (!t) throw new ApiError(403, "FORBIDDEN", "You are not in a team");
  return { teamId: t.team.id as string | null, canEdit: t.role !== "VIEWER" };
}

export function scopeWhere(
  table: typeof schema.savedIdeas | typeof schema.calendarItems,
  userId: string,
  teamId: string | null,
): SQL {
  return teamId ? eq(table.teamId, teamId) : (and(eq(table.userId, userId), isNull(table.teamId)) as SQL);
}

/** Checks the user may read/edit an existing scoped row. */
export async function assertAccess(row: Scoped | undefined, userId: string, write: boolean) {
  if (!row) throw new ApiError(404, "NOT_FOUND");
  if (!row.teamId) {
    if (row.userId !== userId) throw new ApiError(404, "NOT_FOUND");
    return;
  }
  const t = await getUserTeam(userId);
  if (!t || t.team.id !== row.teamId) throw new ApiError(404, "NOT_FOUND");
  if (write && t.role === "VIEWER") throw new ApiError(403, "FORBIDDEN", "Viewers cannot edit");
}
