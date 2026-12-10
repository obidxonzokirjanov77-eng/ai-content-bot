import { lt } from "drizzle-orm";
import { after, NextRequest, NextResponse } from "next/server";
import { db, schema } from "@/db";
import { config } from "@/lib/config";
import { maybeProcessReminders } from "@/lib/notify";
import { handleUpdate, type TgUpdate } from "@/lib/telegram/bot";

export const maxDuration = 300;

let lastCleanup = 0;

/**
 * Telegram webhook. Verifies the secret header, de-duplicates retries by update_id,
 * acknowledges immediately and processes the update after the response is sent.
 */
export async function POST(req: NextRequest) {
  if (config.telegram.webhookSecret && req.headers.get("x-telegram-bot-api-secret-token") !== config.telegram.webhookSecret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let update: TgUpdate;
  try {
    update = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof update?.update_id !== "number") return NextResponse.json({ ok: true });

  const fresh = await db
    .insert(schema.botUpdates)
    .values({ updateId: update.update_id })
    .onConflictDoNothing()
    .returning({ id: schema.botUpdates.updateId });
  if (!fresh.length) return NextResponse.json({ ok: true, duplicate: true });

  after(async () => {
    try {
      await handleUpdate(update);
    } catch (e) {
      console.error("[webhook] update failed", update.update_id, e);
    }
    await maybeProcessReminders();
    if (Date.now() - lastCleanup > 6 * 3600_000) {
      lastCleanup = Date.now();
      await db.delete(schema.botUpdates).where(lt(schema.botUpdates.createdAt, new Date(Date.now() - 3 * 86400_000))).catch(() => {});
    }
  });
  return NextResponse.json({ ok: true });
}
