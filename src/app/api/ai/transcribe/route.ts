import { db, schema } from "@/db";
import { ApiError, ok, rateLimit, requireFeature, requireUser, route } from "@/lib/api";
import { transcribeToSrt } from "@/lib/ai/run";
import { assertQuota, getUsageSummary } from "@/lib/usage";

export const maxDuration = 300;
const MAX_BYTES = 25 * 1024 * 1024;
const OK_TYPES = /^(audio|video)\//;

export const POST = route(async (req) => {
  rateLimit(req, "transcribe", 10, 60 * 1000);
  const user = await requireUser();
  requireFeature(user, "transcribe");
  await assertQuota(user);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError(422, "VALIDATION", "file is required");
  if (file.size > MAX_BYTES) throw new ApiError(413, "VALIDATION", "File is larger than 25 MB");
  if (file.type && !OK_TYPES.test(file.type)) throw new ApiError(422, "VALIDATION", "Audio or video file expected");
  const language = String(form?.get("language") ?? "auto");
  const srt = await transcribeToSrt({ userId: user.id, kind: "transcribe", toolId: "subtitles" }, file, language);
  const [generation] = await db
    .insert(schema.generations)
    .values({
      userId: user.id,
      toolId: "subtitles",
      category: "video",
      title: file.name.slice(0, 80) || "audio",
      input: { file: file.name, size: file.size, language },
      output: srt,
      language: language === "auto" ? user.outputLanguage : language,
    })
    .returning();
  return ok({ generation, usage: await getUsageSummary(user) });
});
