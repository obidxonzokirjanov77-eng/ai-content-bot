import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { processDueReminders } from "@/lib/notify";

/** For external schedulers (e.g. Vercel Cron) with `Authorization: Bearer <CRON_SECRET>`. */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (!config.cronSecret || auth !== `Bearer ${config.cronSecret}`) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await processDueReminders()) });
}
