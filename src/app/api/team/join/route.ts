import { z } from "zod";
import { ok, parseBody, requireUser, route } from "@/lib/api";
import { joinTeam } from "@/lib/team";

/** Join a team with an invite code (from the bot deep link or pasted in the Mini App). */
export const POST = route(async (req) => {
  const user = await requireUser();
  const { code } = await parseBody(req, z.object({ code: z.string().trim().min(6).max(40) }));
  const team = await joinTeam(user.id, code.replace(/^team_/, ""));
  return ok({ team: { id: team.id, name: team.name } });
});
