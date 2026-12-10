import { and, arrayContains, desc, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { resolveScope, scopeWhere } from "@/lib/scope";

const t = schema.savedIdeas;

export const GET = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "save");
  const sp = req.nextUrl.searchParams;
  const { teamId } = await resolveScope(user.id, sp.get("scope"));
  const conds = [scopeWhere(t, user.id, teamId)];
  const q = sp.get("q")?.replace(/[\\%_]/g, (c) => `\\${c}`);
  if (q) conds.push(or(ilike(t.title, `%${q}%`), ilike(t.content, `%${q}%`))!);
  const tag = sp.get("tag");
  if (tag) conds.push(arrayContains(t.tags, [tag]));
  const items = await db.select().from(t).where(and(...conds)).orderBy(desc(t.updatedAt)).limit(200);
  return ok({ items });
});

const IdeaBody = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(20000),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  generationId: z.string().uuid().optional(),
  scope: z.enum(["personal", "team"]).default("personal"),
});

export const POST = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "save");
  const body = await parseBody(req, IdeaBody);
  const { teamId, canEdit } = await resolveScope(user.id, body.scope);
  if (!canEdit) throw new ApiError(403, "FORBIDDEN", "Viewers cannot edit");
  const [item] = await db
    .insert(t)
    .values({
      userId: user.id,
      teamId,
      title: body.title,
      content: body.content,
      tags: [...new Set(body.tags.map((x) => x.toLowerCase()))],
      generationId: body.generationId ?? null,
    })
    .returning();
  return ok({ item }, { status: 201 });
});
