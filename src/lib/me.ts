import "server-only";
import { getUserTeam, type CurrentUser } from "./auth";
import { getUsageSummary } from "./usage";

/** Profile + plan + usage for the Mini App (GET /api/me, and returned right away by sign-in). */
export async function buildMe(user: CurrentUser & {}) {
  const [usage, team] = await Promise.all([getUsageSummary(user), getUserTeam(user.id)]);
  return {
    user: {
      id: user.id,
      telegramId: user.telegramId,
      name: user.name,
      username: user.username,
      photoUrl: user.photoUrl,
      role: user.role,
      locale: user.locale,
      outputLanguage: user.outputLanguage,
      niche: user.niche,
      bio: user.bio,
      brandVoice: user.brandVoice,
      botReminders: user.botReminders,
      createdAt: user.createdAt,
      plan: { code: user.plan.code, name: user.plan.name, features: user.plan.features },
      planExpiresAt: user.planExpiresAt,
      teamId: team?.team.id ?? null,
      teamRole: team?.role ?? null,
    },
    usage,
  };
}
