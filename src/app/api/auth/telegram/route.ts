import { z } from "zod";
import { ApiError, ok, parseBody, rateLimit, route } from "@/lib/api";
import { getUserByTelegramId, issueToken } from "@/lib/auth";
import { buildMe } from "@/lib/me";
import { config } from "@/lib/config";
import { validateInitData } from "@/lib/telegram/initData";
import { upsertTelegramUser } from "@/lib/telegram/users";

const Body = z.object({ initData: z.string().min(10).max(8192) });

/** Exchanges signed Telegram initData for an app session token. */
export const POST = route(async (req) => {
  rateLimit(req, "tg-auth", 30, 60 * 1000);
  const { initData } = await parseBody(req, Body);
  const data = validateInitData(initData, config.telegram.botToken, config.telegram.initDataMaxAgeSec);
  if (!data) throw new ApiError(401, "UNAUTHORIZED", "Invalid or expired Telegram data");
  const { user, created } = await upsertTelegramUser(data.user);
  if (user.status === "BLOCKED") throw new ApiError(403, "FORBIDDEN", "Account is blocked");
  // The profile comes back with the token, so the app opens without a second round trip to /api/me.
  const full = await getUserByTelegramId(data.user.id);
  const [token, me] = await Promise.all([issueToken(user), full ? buildMe(full) : null]);
  return ok({ token, created, startParam: data.startParam ?? null, me });
});
