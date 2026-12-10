import { z } from "zod";
import { ok, parseBody, requireFeature, requireUser, route } from "@/lib/api";
import { createInvite } from "@/lib/team";

/** Creates a shareable invite link: https://t.me/<bot>?start=team_<code> */
export const POST = route(async (req) => {
  const user = await requireUser();
  requireFeature(user, "team");
  const { role } = await parseBody(req, z.object({ role: z.enum(["EDITOR", "VIEWER"]).default("EDITOR") }));
  return ok({ invite: await createInvite(user.id, role) }, { status: 201 });
});
