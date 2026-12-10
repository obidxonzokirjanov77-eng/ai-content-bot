import "server-only";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { db, schema } from "@/db";

export async function getUserStats(userId: string, days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  const g = schema.generations;
  const a = schema.aiRequests;

  const perDay = await db
    .select({ day: sql<string>`to_char(date_trunc('day', ${a.createdAt}), 'YYYY-MM-DD')`, n: count() })
    .from(a)
    .where(and(eq(a.userId, userId), eq(a.status, "SUCCESS"), gte(a.createdAt, since)))
    .groupBy(sql`1`)
    .orderBy(sql`1`);

  const byCategory = await db
    .select({ category: g.category, n: count() })
    .from(g)
    .where(and(eq(g.userId, userId), gte(g.createdAt, since)))
    .groupBy(g.category)
    .orderBy(desc(count()));

  const topTools = await db
    .select({ toolId: g.toolId, n: count() })
    .from(g)
    .where(and(eq(g.userId, userId), gte(g.createdAt, since)))
    .groupBy(g.toolId)
    .orderBy(desc(count()))
    .limit(6);

  const [totals] = await db
    .select({
      requests: count(),
      tokens: sum(sql`${a.inputTokens} + ${a.outputTokens}`),
    })
    .from(a)
    .where(and(eq(a.userId, userId), eq(a.status, "SUCCESS"), gte(a.createdAt, since)));

  const [gens] = await db
    .select({ n: count() })
    .from(g)
    .where(and(eq(g.userId, userId), gte(g.createdAt, since)));

  const [chat] = await db
    .select({ n: count() })
    .from(schema.messages)
    .innerJoin(schema.conversations, eq(schema.messages.conversationId, schema.conversations.id))
    .where(and(eq(schema.conversations.userId, userId), eq(schema.messages.role, "user"), gte(schema.messages.createdAt, since)));

  const cal = await db
    .select({ status: schema.calendarItems.status, n: count() })
    .from(schema.calendarItems)
    .where(and(eq(schema.calendarItems.userId, userId), gte(schema.calendarItems.date, since)))
    .groupBy(schema.calendarItems.status);

  // Fill missing days so charts have a continuous axis.
  const map = new Map(perDay.map((r) => [r.day, Number(r.n)]));
  const series: { day: string; n: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    series.push({ day: d, n: map.get(d) ?? 0 });
  }

  return {
    days,
    series,
    byCategory: byCategory.map((r) => ({ category: r.category, n: Number(r.n) })),
    topTools: topTools.map((r) => ({ toolId: r.toolId, n: Number(r.n) })),
    totals: {
      requests: Number(totals?.requests ?? 0),
      tokens: Number(totals?.tokens ?? 0),
      generations: Number(gens?.n ?? 0),
      chatMessages: Number(chat?.n ?? 0),
      published: Number(cal.find((c) => c.status === "DONE")?.n ?? 0),
      planned: cal.filter((c) => c.status !== "DONE").reduce((s, c) => s + Number(c.n), 0),
    },
  };
}
