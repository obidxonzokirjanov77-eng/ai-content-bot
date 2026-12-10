import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireUser, route } from "@/lib/api";
import { buildMe } from "@/lib/me";

export const GET = route(async () => {
  const user = await requireUser();
  return ok(await buildMe(user));
});

const Patch = z.object({
  niche: z.string().trim().max(200).nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  brandVoice: z.string().trim().max(300).nullable().optional(),
  locale: z.enum(["uz", "ru", "en"]).optional(),
  outputLanguage: z.enum(["uz", "ru", "en"]).optional(),
  botReminders: z.boolean().optional(),
});

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const body = await parseBody(req, Patch);
  const clean = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === "string" && v === "" ? null : v]));
  await db.update(schema.users).set(clean).where(eq(schema.users.id, user.id));
  return ok({ ok: true });
});

/** Deletes the account and all its data. Requires typing DELETE as confirmation. */
export const DELETE = route(async (req) => {
  const user = await requireUser();
  await parseBody(req, z.object({ confirm: z.literal("DELETE") }));
  if (user.role === "ADMIN") {
    const [{ n }] = await db.select({ n: count() }).from(schema.users).where(eq(schema.users.role, "ADMIN"));
    if (Number(n) <= 1) throw new ApiError(409, "CONFLICT", "The last admin cannot delete their account");
  }
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  return ok({ ok: true });
});
