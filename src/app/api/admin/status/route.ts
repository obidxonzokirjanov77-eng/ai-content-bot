import { ok, requireAdmin, route } from "@/lib/api";
import { providerStatus } from "@/lib/ai/providers";
import { config } from "@/lib/config";
import { ensureBotUsername } from "@/lib/telegram/api";

/** Which integrations are configured (never returns secrets). */
export const GET = route(async () => {
  await requireAdmin();
  const ai = providerStatus();
  return ok({
    ai,
    youtube: !!config.youtubeKey,
    telegram: { bot: !!config.telegram.botToken, username: await ensureBotUsername(), webhookSecret: !!config.telegram.webhookSecret },
    payments: config.billing.provider,
  });
});
