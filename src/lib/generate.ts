import "server-only";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError } from "./api";
import { extractJson, type Lang } from "./ai/prompts";
import { runAi, runAiLive } from "./ai/run";
import { hasFeature, type CurrentUser } from "./auth";
import { minPlanFor } from "./plans";
import { TOOL_MAP, type ToolDef } from "./tools/meta";
import { buildToolPrompt } from "./tools/prompts";
import { assertQuota } from "./usage";

export const PlanSchema = z.object({
  summary: z.string().default(""),
  pillars: z.array(z.string()).default([]),
  items: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{1,2}:\d{2}$/).catch("18:00"),
        platform: z.string().catch("instagram"),
        format: z.string().catch("reels"),
        title: z.string().min(1),
        hook: z.string().catch(""),
        description: z.string().catch(""),
      }),
    )
    .min(1),
});
export type ContentPlan = z.infer<typeof PlanSchema>;

/** Validates raw inputs against the tool's field definitions. */
export function validateInputs(tool: ToolDef, raw: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const f of tool.fields) {
    let v = raw[f.name];
    if (v === undefined || v === null || v === "") v = f.default ?? "";
    const s = String(v).trim();
    if (f.required && !s) throw new ApiError(422, "VALIDATION", `${f.name}: required`, { fields: [f.name] });
    if (s.length > (f.maxLength ?? 4000)) throw new ApiError(422, "VALIDATION", `${f.name}: too long`, { fields: [f.name] });
    if (f.type === "select" && s && f.options && !f.options.some((o) => o.value === s)) {
      throw new ApiError(422, "VALIDATION", `${f.name}: invalid option`, { fields: [f.name] });
    }
    if (f.type === "number" && s && Number.isNaN(Number(s))) {
      throw new ApiError(422, "VALIDATION", `${f.name}: must be a number`, { fields: [f.name] });
    }
    out[f.name] = s;
  }
  return out;
}

function titleFor(tool: ToolDef, inputs: Record<string, string>, lang: Lang) {
  const main =
    inputs.topic || inputs.product || inputs.business || inputs.account || inputs.details || tool.name[lang];
  const t = main.replace(/\s+/g, " ").trim();
  return t.length > 80 ? t.slice(0, 79) + "…" : t;
}

function cleanSrt(text: string) {
  return text.replace(/^```(?:srt)?\s*/i, "").replace(/```\s*$/, "").trim() + "\n";
}

/** Plan, input and quota checks for a tool run. Throws the same errors the API returns. */
export async function prepareTool(user: CurrentUser & {}, toolId: string, rawInputs: Record<string, unknown>) {
  const tool = TOOL_MAP[toolId];
  if (!tool) throw new ApiError(404, "NOT_FOUND", "Unknown tool");
  if (!hasFeature(user, tool.feature)) {
    throw new ApiError(403, "FEATURE_LOCKED", `Requires ${minPlanFor(tool.feature)}`, {
      feature: tool.feature,
      requiredPlan: minPlanFor(tool.feature),
    });
  }
  const inputs = validateInputs(tool, rawInputs);
  await assertQuota(user);
  return { tool, inputs, output: tool.output };
}

export type PreparedTool = Awaited<ReturnType<typeof prepareTool>>;

/**
 * Runs an AI tool and stores the result. With `onText`, Markdown tools stream their text as it is written
 * (the bot shows it as a live draft, the Mini App renders it progressively); JSON/SRT tools always wait for the end.
 * Pass `prepared` when prepareTool already ran for this request.
 */
export async function generateWithTool(
  user: CurrentUser & {},
  toolId: string,
  rawInputs: Record<string, unknown>,
  lang: Lang,
  onText?: (delta: string, full: string) => void,
  prepared?: PreparedTool,
) {
  const { tool, inputs } = prepared ?? (await prepareTool(user, toolId, rawInputs));

  const built = buildToolPrompt(tool, inputs, { lang, niche: user.niche, brandVoice: user.brandVoice });
  const validate =
    tool.output === "plan"
      ? (text: string) => (PlanSchema.safeParse(extractJson(text)).success ? null : "content plan JSON did not match schema")
      : tool.output === "srt"
        ? (text: string) => (text.includes("-->") ? null : "no SRT cues")
        : undefined;

  const ctx = { userId: user.id, kind: "generate", toolId: tool.id };
  const params = {
    system: built.system,
    messages: [{ role: "user" as const, content: built.user }],
    maxTokens: built.maxTokens ?? 2500,
    temperature: built.temperature,
  };
  const r = onText && tool.output === "markdown" ? await runAiLive(ctx, params, onText, validate) : await runAi(ctx, params, validate);

  let output = r.text.trim();
  if (tool.output === "plan") output = JSON.stringify(PlanSchema.parse(extractJson(r.text)));
  if (tool.output === "srt") output = cleanSrt(r.text);

  const [gen] = await db
    .insert(schema.generations)
    .values({
      userId: user.id,
      toolId: tool.id,
      category: tool.category,
      title: titleFor(tool, inputs, lang),
      input: inputs,
      output,
      language: lang,
      tokens: r.inputTokens + r.outputTokens,
    })
    .returning();
  return gen;
}
