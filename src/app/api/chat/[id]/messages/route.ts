import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, parseBody, rateLimit, requireUser, route } from "@/lib/api";
import { CHAT_SYSTEM, type Lang } from "@/lib/ai/prompts";
import { resolveProvider, streamAi } from "@/lib/ai/run";
import { assertQuota } from "@/lib/usage";

export const maxDuration = 300;

const Body = z.object({ content: z.string().trim().min(1).max(8000) });

export const POST = route<{ id: string }>(async (req, { params }) => {
  rateLimit(req, "chat", 20, 60 * 1000);
  const user = await requireUser();
  const { content } = await parseBody(req, Body);
  // Independent checks run together: conversation, quota, AI configured (fails fast with 503), history.
  const [conv, , , recent] = await Promise.all([
    db.query.conversations.findFirst({
      where: and(eq(schema.conversations.id, params.id), eq(schema.conversations.userId, user.id)),
    }),
    assertQuota(user),
    resolveProvider(),
    // Last 20 messages as context.
    db
      .select({ role: schema.messages.role, content: schema.messages.content })
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, params.id))
      .orderBy(desc(schema.messages.createdAt))
      .limit(20),
  ]);
  if (!conv) throw new ApiError(404, "NOT_FOUND");
  const history = recent.reverse(); // oldest first

  const isFirst = history.length === 0;
  await db.insert(schema.messages).values({ conversationId: conv.id, role: "user", content });

  const stream = await streamAi(
    { userId: user.id, kind: "chat" },
    {
      system: CHAT_SYSTEM({ lang: user.outputLanguage as Lang, niche: user.niche, brandVoice: user.brandVoice }),
      messages: [
        ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
        { role: "user" as const, content },
      ],
      maxTokens: 3000,
      temperature: 0.7,
    },
    async (full) => {
      await db.insert(schema.messages).values({ conversationId: conv.id, role: "assistant", content: full });
      await db
        .update(schema.conversations)
        .set({
          updatedAt: new Date(),
          ...(isFirst ? { title: content.replace(/\s+/g, " ").slice(0, 60) } : {}),
        })
        .where(eq(schema.conversations.id, conv.id));
    },
  );

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
});

