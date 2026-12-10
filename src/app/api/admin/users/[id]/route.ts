import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireAdmin, route } from "@/lib/api";
import { ownerPlan } from "@/lib/planRows";

const Body = z.object({
  role: z.enum(["USER", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
  planCode: z.string().optional(),
  planExpiresAt: z.string().datetime({ offset: true }).nullable().optional(),
});

async function adminCount() {
  const [{ n }] = await db.select({ n: count() }).from(schema.users).where(eq(schema.users.role, "ADMIN"));
  return Number(n);
}

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const me = await requireAdmin();
  const body = await parseBody(req, Body);
  const target = await db.query.users.findFirst({ where: eq(schema.users.id, params.id) });
  if (!target) throw new ApiError(404, "NOT_FOUND");
  if (target.id === me.id && (body.role === "USER" || body.status === "BLOCKED")) {
    throw new ApiError(409, "CONFLICT", "You cannot demote or block yourself");
  }
  if (target.role === "ADMIN" && body.role === "USER" && (await adminCount()) <= 1) {
    throw new ApiError(409, "CONFLICT", "At least one admin is required");
  }
  const patch: Partial<typeof schema.users.$inferInsert> = {};
  if (body.role) patch.role = body.role;
  if (body.role === "ADMIN" && target.role !== "ADMIN" && !body.planCode) {
    // New admins get the top plan for free, like the owner.
    const owner = await ownerPlan();
    if (owner) {
      patch.planId = owner.id;
      patch.planExpiresAt = null;
    }
  }
  if (body.status) {
    patch.status = body.status;
    if (body.status === "BLOCKED") patch.sessionVersion = target.sessionVersion + 1; // force sign-out
  }
  if (body.planCode) {
    const plan = await db.query.plans.findFirst({ where: eq(schema.plans.code, body.planCode) });
    if (!plan) throw new ApiError(422, "VALIDATION", "Unknown plan");
    patch.planId = plan.id;
    if (plan.code === "FREE") patch.planExpiresAt = null;
  }
  if (body.planExpiresAt !== undefined) patch.planExpiresAt = body.planExpiresAt ? new Date(body.planExpiresAt) : null;
  if (Object.keys(patch).length) await db.update(schema.users).set(patch).where(eq(schema.users.id, target.id));
  return ok({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const me = await requireAdmin();
  if (params.id === me.id) throw new ApiError(409, "CONFLICT", "Use account settings to delete yourself");
  const [row] = await db.delete(schema.users).where(eq(schema.users.id, params.id)).returning({ id: schema.users.id });
  if (!row) throw new ApiError(404, "NOT_FOUND");
  return ok({ ok: true });
});
