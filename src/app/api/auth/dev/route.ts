import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api";
import { issueToken } from "@/lib/auth";
import { config } from "@/lib/config";
import { upsertTelegramUser } from "@/lib/telegram/users";

/** Local development only (NODE_ENV=development and DEV_AUTH=true): sign in without Telegram. */
export const POST = route(async (req) => {
  if (!config.devAuth) throw new ApiError(404, "NOT_FOUND");
  const b = await parseBody(req, z.object({ id: z.number().int().positive(), first_name: z.string().min(1).max(64) }));
  const { user } = await upsertTelegramUser({ id: b.id, first_name: b.first_name, language_code: "uz" });
  return ok({ token: await issueToken(user) });
});
