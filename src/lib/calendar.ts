import { z } from "zod";

export const PLATFORMS = ["instagram", "tiktok", "youtube", "telegram", "facebook", "other"] as const;
export const FORMATS = ["reels", "post", "story", "carousel", "short", "video", "live"] as const;
export const REMINDERS = ["none", "at", "1h", "1d"] as const;

export const CalendarInput = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  platform: z.enum(PLATFORMS).catch("other"),
  format: z.enum(FORMATS).catch("post"),
  date: z.string().datetime({ offset: true }),
  status: z.enum(["IDEA", "PLANNED", "IN_PROGRESS", "DONE"]).default("PLANNED"),
  reminder: z.enum(REMINDERS).default("none"),
});

export function reminderAt(date: Date, reminder: (typeof REMINDERS)[number]) {
  if (reminder === "none") return null;
  const offset = reminder === "1h" ? 3600_000 : reminder === "1d" ? 86400_000 : 0;
  return new Date(date.getTime() - offset);
}

export function reminderKind(date: Date, at: Date | null): (typeof REMINDERS)[number] {
  if (!at) return "none";
  const diff = date.getTime() - at.getTime();
  if (diff >= 86400_000 - 1000) return "1d";
  if (diff >= 3600_000 - 1000) return "1h";
  return "at";
}
