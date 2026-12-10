import { and, count, desc, eq, ilike } from "drizzle-orm";
import { db, schema } from "@/db";
import { ok, pageParams, requireUser, route } from "@/lib/api";

export const GET = route(async (req) => {
  const user = await requireUser();
  const url = req.nextUrl;
  const { page, size, offset } = pageParams(url);
  const g = schema.generations;
  const conds = [eq(g.userId, user.id)];
  const category = url.searchParams.get("category");
  const q = url.searchParams.get("q");
  if (category) conds.push(eq(g.category, category));
  if (q) conds.push(ilike(g.title, `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`));
  if (url.searchParams.get("favorite") === "1") conds.push(eq(g.isFavorite, true));
  const where = and(...conds);
  const [items, [{ n }]] = await Promise.all([
    db.select().from(g).where(where).orderBy(desc(g.createdAt)).limit(size).offset(offset),
    db.select({ n: count() }).from(g).where(where),
  ]);
  return ok({ items, total: Number(n), page, size });
});
