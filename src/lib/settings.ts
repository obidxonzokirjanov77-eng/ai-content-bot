import "server-only";
import { db, schema } from "@/db";

export type PlatformSettings = {
  registrationOpen: boolean;
  maintenanceMode: boolean;
  announcement: string;
  aiModelOverride: string;
  supportEmail: string;
  supportTelegram: string;
};

export const DEFAULT_SETTINGS: PlatformSettings = {
  registrationOpen: true,
  maintenanceMode: false,
  announcement: "",
  aiModelOverride: "",
  supportEmail: "",
  supportTelegram: "",
};

let cached: { at: number; value: PlatformSettings } | null = null;
const TTL = 60_000; // admin changes clear it on the instance that saved them

export async function getSettings(): Promise<PlatformSettings> {
  if (cached && Date.now() - cached.at < TTL) return cached.value;
  const rows = await db.select().from(schema.platformSettings);
  const value = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in value) (value as Record<string, unknown>)[r.key] = r.value;
  }
  cached = { at: Date.now(), value };
  return value;
}

export async function updateSettings(patch: Partial<PlatformSettings>) {
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS) || value === undefined) continue;
    await db
      .insert(schema.platformSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value } });
  }
  cached = null;
  return getSettings();
}
