import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireAdmin, route } from "@/lib/api";
import { FEATURES } from "@/lib/plans";
import { forgetPlans } from "@/lib/planRows";

const Body = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  priceMonthly: z.number().int().min(0).max(100_000_000).optional(),
  priceYearly: z.number().int().min(0).max(1_000_000_000).optional(),
  priceStarsMonthly: z.number().int().min(0).max(1_000_000).optional(),
  priceStarsYearly: z.number().int().min(0).max(10_000_000).optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  monthlyRequests: z.number().int().min(0).max(1_000_000).optional(),
  maxTeamMembers: z.number().int().min(0).max(1000).optional(),
  features: z.array(z.enum(FEATURES)).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  await requireAdmin();
  const body = await parseBody(req, Body);
  const plan = await db.query.plans.findFirst({ where: eq(schema.plans.id, params.id) });
  if (!plan) throw new ApiError(404, "NOT_FOUND");
  if (plan.code === "FREE" && body.isActive === false) throw new ApiError(409, "CONFLICT", "Free plan cannot be disabled");
  const [item] = await db.update(schema.plans).set(body).where(eq(schema.plans.id, plan.id)).returning();
  forgetPlans();
  return ok({ item });
});
