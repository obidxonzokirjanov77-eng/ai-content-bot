import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { ensureBotUsername } from "@/lib/telegram/api";

export const dynamic = "force-dynamic";

/** Public runtime config for the Mini App bootstrap (no secrets). */
export async function GET() {
  return NextResponse.json({ botUsername: await ensureBotUsername(), devAuth: config.devAuth });
}
