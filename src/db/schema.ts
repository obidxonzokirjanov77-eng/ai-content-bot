/**
 * AI CONTENT — database schema (PostgreSQL, Drizzle ORM)
 * After editing: `npm run db:generate` (creates SQL migration) then `npm run db:migrate`.
 */
import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["USER", "ADMIN"]);
export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "BLOCKED"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["ACTIVE", "CANCELED", "EXPIRED"]);
export const paymentStatusEnum = pgEnum("payment_status", ["PENDING", "PAID", "FAILED", "REJECTED"]);
export const calendarStatusEnum = pgEnum("calendar_status", ["IDEA", "PLANNED", "IN_PROGRESS", "DONE"]);
export const teamRoleEnum = pgEnum("team_role", ["OWNER", "EDITOR", "VIEWER"]);
export const aiStatusEnum = pgEnum("ai_status", ["SUCCESS", "ERROR"]);

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").defaultNow().notNull();
const updatedAt = () =>
  ts("updated_at")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date());

export const plans = pgTable("plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(), // FREE | PRO | BUSINESS
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  priceMonthly: integer("price_monthly").notNull().default(0), // minor units (cents)
  priceYearly: integer("price_yearly").notNull().default(0),
  currency: text("currency").notNull().default("USD"),
  priceStarsMonthly: integer("price_stars_monthly").notNull().default(0), // Telegram Stars (XTR)
  priceStarsYearly: integer("price_stars_yearly").notNull().default(0),
  monthlyRequests: integer("monthly_requests").notNull().default(30),
  maxTeamMembers: integer("max_team_members").notNull().default(0),
  features: text("features").array().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    telegramId: bigint("telegram_id", { mode: "number" }).notNull().unique(),
    username: text("username"),
    name: text("name").notNull(),
    photoUrl: text("photo_url"),
    languageCode: text("language_code"),
    isPremium: boolean("is_premium").notNull().default(false),
    botBlocked: boolean("bot_blocked").notNull().default(false),
    botState: jsonb("bot_state").$type<{ mode: "chat" | "tool"; toolId?: string } | null>(),
    botConversationId: uuid("bot_conversation_id"),
    role: roleEnum("role").notNull().default("USER"),
    status: userStatusEnum("status").notNull().default("ACTIVE"),
    sessionVersion: integer("session_version").notNull().default(0),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
    planExpiresAt: ts("plan_expires_at"),
    locale: text("locale").notNull().default("uz"),
    outputLanguage: text("output_language").notNull().default("uz"),
    niche: text("niche"),
    bio: text("bio"),
    brandVoice: text("brand_voice"),
    botReminders: boolean("bot_reminders").notNull().default(true),
    lastLoginAt: ts("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("users_created_idx").on(t.createdAt), index("users_plan_idx").on(t.planId)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
    status: subscriptionStatusEnum("status").notNull().default("ACTIVE"),
    provider: text("provider").notNull(), // manual | stripe | payme | click
    providerRef: text("provider_ref"),
    period: text("period").notNull().default("monthly"),
    currentPeriodEnd: ts("current_period_end"),
    canceledAt: ts("canceled_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("subs_user_status_idx").on(t.userId, t.status)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    period: text("period").notNull().default("monthly"),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref"),
    status: paymentStatusEnum("status").notNull().default("PENDING"),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payments_status_idx").on(t.status, t.createdAt),
    index("payments_user_idx").on(t.userId),
    uniqueIndex("payments_provider_ref_unique").on(t.provider, t.providerRef),
  ],
);

export const generations = pgTable(
  "generations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toolId: text("tool_id").notNull(),
    category: text("category").notNull(),
    title: text("title").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>().notNull(),
    output: text("output").notNull(),
    language: text("language").notNull(),
    isFavorite: boolean("is_favorite").notNull().default(false),
    tokens: integer("tokens").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("gen_user_created_idx").on(t.userId, t.createdAt), index("gen_user_fav_idx").on(t.userId, t.isFavorite)],
);

export const teams = pgTable("teams", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: teamRoleEnum("role").notNull().default("EDITOR"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("team_member_unique").on(t.teamId, t.userId)],
);

/** Invite links: https://t.me/<bot>?start=team_<code> */
export const teamInvites = pgTable("team_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  teamId: uuid("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  role: teamRoleEnum("role").notNull().default("EDITOR"),
  revoked: boolean("revoked").notNull().default(false),
  uses: integer("uses").notNull().default(0),
  createdById: uuid("created_by_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const savedIdeas = pgTable(
  "saved_ideas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    tags: text("tags").array().notNull().default([]),
    generationId: uuid("generation_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("ideas_user_idx").on(t.userId, t.createdAt), index("ideas_team_idx").on(t.teamId)],
);

export const calendarItems = pgTable(
  "calendar_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    platform: text("platform").notNull(), // instagram | tiktok | youtube | telegram | facebook | other
    format: text("format").notNull(), // reels | post | story | short | video | carousel | live
    date: ts("date").notNull(),
    status: calendarStatusEnum("status").notNull().default("PLANNED"),
    reminderAt: ts("reminder_at"),
    reminded: boolean("reminded").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("cal_user_date_idx").on(t.userId, t.date),
    index("cal_team_date_idx").on(t.teamId, t.date),
    index("cal_reminder_idx").on(t.reminderAt, t.reminded),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    read: boolean("read").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("notif_user_idx").on(t.userId, t.read, t.createdAt)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Yangi suhbat"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("conv_user_idx").on(t.userId, t.updatedAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("msg_conv_idx").on(t.conversationId, t.createdAt)],
);

export const aiRequests = pgTable(
  "ai_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(), // generate | chat | trend | competitor | transcribe
    toolId: text("tool_id"),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    latencyMs: integer("latency_ms").notNull().default(0),
    status: aiStatusEnum("status").notNull(),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    index("ai_user_created_idx").on(t.userId, t.createdAt),
    index("ai_created_idx").on(t.createdAt),
    index("ai_status_idx").on(t.status, t.createdAt),
  ],
);

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

/** Processed Telegram update ids (webhook retries are ignored). */
export const botUpdates = pgTable("bot_updates", {
  updateId: bigint("update_id", { mode: "number" }).primaryKey(),
  createdAt: createdAt(),
});

export const trendCache = pgTable("trend_cache", {
  key: text("key").primaryKey(),
  data: jsonb("data").notNull(),
  fetchedAt: ts("fetched_at").defaultNow().notNull(),
});

/* ───────────── relations ───────────── */

export const plansRelations = relations(plans, ({ many }) => ({ users: many(users) }));

export const usersRelations = relations(users, ({ one, many }) => ({
  plan: one(plans, { fields: [users.planId], references: [plans.id] }),
  generations: many(generations),
  memberships: many(teamMembers),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, { fields: [subscriptions.userId], references: [users.id] }),
  plan: one(plans, { fields: [subscriptions.planId], references: [plans.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(users, { fields: [payments.userId], references: [users.id] }),
  plan: one(plans, { fields: [payments.planId], references: [plans.id] }),
}));

export const generationsRelations = relations(generations, ({ one }) => ({
  user: one(users, { fields: [generations.userId], references: [users.id] }),
}));

export const teamsRelations = relations(teams, ({ one, many }) => ({
  owner: one(users, { fields: [teams.ownerId], references: [users.id] }),
  members: many(teamMembers),
  invites: many(teamInvites),
}));

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  team: one(teams, { fields: [teamMembers.teamId], references: [teams.id] }),
  user: one(users, { fields: [teamMembers.userId], references: [users.id] }),
}));

export const teamInvitesRelations = relations(teamInvites, ({ one }) => ({
  team: one(teams, { fields: [teamInvites.teamId], references: [teams.id] }),
  createdBy: one(users, { fields: [teamInvites.createdById], references: [users.id] }),
}));

export const conversationsRelations = relations(conversations, ({ many }) => ({ messages: many(messages) }));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
}));

export const aiRequestsRelations = relations(aiRequests, ({ one }) => ({
  user: one(users, { fields: [aiRequests.userId], references: [users.id] }),
}));

export type User = typeof users.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Generation = typeof generations.$inferSelect;
export type SavedIdea = typeof savedIdeas.$inferSelect;
export type CalendarItem = typeof calendarItems.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
