import { z } from "zod";
import { ok, parseBody, requireAdmin, route } from "@/lib/api";
import { getSettings, updateSettings } from "@/lib/settings";

export const GET = route(async () => {
  await requireAdmin();
  return ok({ settings: await getSettings() });
});

const Body = z.object({
  registrationOpen: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  announcement: z.string().max(500).optional(),
  aiModelOverride: z.string().trim().max(120).optional(),
  supportEmail: z.string().trim().max(200).optional(),
  supportTelegram: z.string().trim().max(100).optional(),
});

export const PATCH = route(async (req) => {
  await requireAdmin();
  const body = await parseBody(req, Body);
  return ok({ settings: await updateSettings(body) });
});
