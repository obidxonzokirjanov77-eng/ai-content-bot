import "server-only";
import { and, count, desc, eq, gte, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";

export async function getAdminStats() {
  const u = schema.users;
  const a = schema.aiRequests;
  const day = new Date(Date.now() - 86400_000);
  const week = new Date(Date.now() - 7 * 86400_000);
  const month = new Date(Date.now() - 30 * 86400_000);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const [[users], [new7], byPlan, [aiToday], [ai30], [err30], [pending], [activeSubs], signups, [tokens30]] = await Promise.all([
    db.select({ n: count() }).from(u),
    db.select({ n: count() }).from(u).where(gte(u.createdAt, week)),
    db
      .select({ code: schema.plans.code, name: schema.plans.name, n: count(u.id) })
      .from(schema.plans)
      .leftJoin(u, eq(u.planId, schema.plans.id))
      .groupBy(schema.plans.code, schema.plans.name, schema.plans.sortOrder)
      .orderBy(schema.plans.sortOrder),
    db.select({ n: count() }).from(a).where(gte(a.createdAt, today)),
    db.select({ n: count() }).from(a).where(gte(a.createdAt, month)),
    db.select({ n: count() }).from(a).where(and(gte(a.createdAt, month), eq(a.status, "ERROR"))),
    db.select({ n: count() }).from(schema.payments).where(eq(schema.payments.status, "PENDING")),
    db.select({ n: count() }).from(schema.subscriptions).where(eq(schema.subscriptions.status, "ACTIVE")),
    db
      .select({ day: sql<string>`to_char(date_trunc('day', ${u.createdAt}), 'YYYY-MM-DD')`, n: count() })
      .from(u)
      .where(gte(u.createdAt, month))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db.select({ n: sql<number>`coalesce(sum(${a.inputTokens} + ${a.outputTokens}), 0)` }).from(a).where(gte(a.createdAt, month)),
  ]);
  void day;
  const map = new Map(signups.map((s) => [s.day, Number(s.n)]));
  const series = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86400_000).toISOString().slice(0, 10);
    return { day: d, n: map.get(d) ?? 0 };
  });
  const total30 = Number(ai30.n);
  return {
    users: Number(users.n),
    new7: Number(new7.n),
    byPlan: byPlan.map((p) => ({ code: p.code, name: p.name, n: Number(p.n) })),
    aiToday: Number(aiToday.n),
    ai30: total30,
    errorRate: total30 ? Math.round((Number(err30.n) / total30) * 1000) / 10 : 0,
    pendingPayments: Number(pending.n),
    activeSubs: Number(activeSubs.n),
    tokens30: Number(tokens30.n),
    signups: series,
  };
}

export async function listUsers(opts: { q?: string; plan?: string; status?: string; page: number; size: number }) {
  const u = schema.users;
  const conds: SQL[] = [];
  if (opts.q) {
    const raw = opts.q.replace(/^@/, "").trim();
    const q = `%${raw.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const asId = /^\d{3,15}$/.test(raw) ? Number(raw) : null;
    conds.push(or(ilike(u.username, q), ilike(u.name, q), ...(asId ? [eq(u.telegramId, asId)] : []))!);
  }
  if (opts.plan) conds.push(eq(schema.plans.code, opts.plan));
  if (opts.status === "ACTIVE" || opts.status === "BLOCKED") conds.push(eq(u.status, opts.status));
  const where = conds.length ? and(...conds) : undefined;
  const base = db
    .select({
      id: u.id,
      name: u.name,
      username: u.username,
      telegramId: u.telegramId,
      photoUrl: u.photoUrl,
      botBlocked: u.botBlocked,
      role: u.role,
      status: u.status,
      planCode: schema.plans.code,
      planExpiresAt: u.planExpiresAt,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    })
    .from(u)
    .innerJoin(schema.plans, eq(u.planId, schema.plans.id));
  const [items, [{ n }]] = await Promise.all([
    base.where(where).orderBy(desc(u.createdAt)).limit(opts.size).offset((opts.page - 1) * opts.size),
    db.select({ n: count() }).from(u).innerJoin(schema.plans, eq(u.planId, schema.plans.id)).where(where),
  ]);
  return { items, total: Number(n) };
}

export async function listRequests(opts: { status?: string; kind?: string; page: number; size: number }) {
  const a = schema.aiRequests;
  const conds: SQL[] = [];
  if (opts.status === "SUCCESS" || opts.status === "ERROR") conds.push(eq(a.status, opts.status));
  if (opts.kind) conds.push(eq(a.kind, opts.kind));
  const where = conds.length ? and(...conds) : undefined;
  const [items, [{ n }]] = await Promise.all([
    db
      .select({
        id: a.id,
        kind: a.kind,
        toolId: a.toolId,
        provider: a.provider,
        model: a.model,
        inputTokens: a.inputTokens,
        outputTokens: a.outputTokens,
        latencyMs: a.latencyMs,
        status: a.status,
        error: a.error,
        createdAt: a.createdAt,
        userName: schema.users.name,
        username: schema.users.username,
      })
      .from(a)
      .leftJoin(schema.users, eq(a.userId, schema.users.id))
      .where(where)
      .orderBy(desc(a.createdAt))
      .limit(opts.size)
      .offset((opts.page - 1) * opts.size),
    db.select({ n: count() }).from(a).where(where),
  ]);
  return { items, total: Number(n) };
}

export async function listBilling() {
  const payments = await db
    .select({
      id: schema.payments.id,
      amount: schema.payments.amount,
      currency: schema.payments.currency,
      period: schema.payments.period,
      provider: schema.payments.provider,
      status: schema.payments.status,
      createdAt: schema.payments.createdAt,
      userName: schema.users.name,
      username: schema.users.username,
      planName: schema.plans.name,
    })
    .from(schema.payments)
    .innerJoin(schema.users, eq(schema.payments.userId, schema.users.id))
    .innerJoin(schema.plans, eq(schema.payments.planId, schema.plans.id))
    .orderBy(sql`case when ${schema.payments.status} = 'PENDING' then 0 else 1 end`, desc(schema.payments.createdAt))
    .limit(200);
  const subs = await db
    .select({
      id: schema.subscriptions.id,
      status: schema.subscriptions.status,
      provider: schema.subscriptions.provider,
      period: schema.subscriptions.period,
      currentPeriodEnd: schema.subscriptions.currentPeriodEnd,
      canceledAt: schema.subscriptions.canceledAt,
      createdAt: schema.subscriptions.createdAt,
      userName: schema.users.name,
      username: schema.users.username,
      planName: schema.plans.name,
    })
    .from(schema.subscriptions)
    .innerJoin(schema.users, eq(schema.subscriptions.userId, schema.users.id))
    .innerJoin(schema.plans, eq(schema.subscriptions.planId, schema.plans.id))
    .where(eq(schema.subscriptions.status, "ACTIVE"))
    .orderBy(desc(schema.subscriptions.createdAt))
    .limit(200);
  return { payments, subs };
}
