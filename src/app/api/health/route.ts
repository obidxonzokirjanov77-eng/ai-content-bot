import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { providerStatus } from "@/lib/ai/providers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    const ai = providerStatus();
    return NextResponse.json({ ok: true, db: "up", ai: { provider: ai.provider, configured: ai.keySet } });
  } catch {
    return NextResponse.json({ ok: false, db: "down" }, { status: 503 });
  }
}
