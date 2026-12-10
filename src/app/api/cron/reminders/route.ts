import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { processDueReminders } from "@/lib/notify";

/**
 * For external schedulers with `Authorization: Bearer <CRON_SECRET>`.
 * On Vercel without CRON_SECRET, the platform's own daily cron is accepted too: the worst a
 * spoofed call can do is send reminders that are already due, which is what the job does anyway.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const bySecret = !!config.cronSecret && auth === `Bearer ${config.cronSecret}`;
  const byVercelCron =
    !config.cronSecret && !!process.env.VERCEL && (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!bySecret && !byVercelCron) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await processDueReminders()) });
}
