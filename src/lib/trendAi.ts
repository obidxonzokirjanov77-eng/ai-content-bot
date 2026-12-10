import "server-only";
import { db, schema } from "@/db";
import { baseSystem, type Lang } from "./ai/prompts";
import { runAi } from "./ai/run";
import type { CurrentUser } from "./auth";
import type { ChannelReport, GoogleTrend, YtVideo } from "./trends";
import { assertQuota } from "./usage";

type U = CurrentUser & {};

async function save(user: U, toolId: string, title: string, input: Record<string, unknown>, output: string, lang: Lang, tokens: number) {
  const [gen] = await db
    .insert(schema.generations)
    .values({ userId: user.id, toolId, category: "trends", title: title.slice(0, 80), input, output, language: lang, tokens })
    .returning();
  return gen;
}

export async function ideasFromTrends(
  user: U,
  opts: { source: "google" | "youtube"; label: string; niche: string; lang: Lang; fetchedAt: string },
  items: GoogleTrend[] | YtVideo[],
) {
  await assertQuota(user);
  const lines =
    opts.source === "google"
      ? (items as GoogleTrend[]).slice(0, 20).map((t, i) => `${i + 1}. ${t.title} (searches: ${t.traffic})${t.news[0] ? ` — news: ${t.news[0].title}` : ""}`)
      : (items as YtVideo[]).slice(0, 20).map((v, i) => `${i + 1}. "${v.title}" — ${v.channel}, ${v.views} views, ${Math.round(v.durationSec)}s`);
  const r = await runAi(
    { userId: user.id, kind: "trend", toolId: "trend-ideas" },
    {
      system: baseSystem({ lang: opts.lang, niche: user.niche, brandVoice: user.brandVoice }, "a trend strategist for short-form video"),
      maxTokens: 3500,
      messages: [
        {
          role: "user",
          content: `Below is REAL trend data fetched at ${opts.fetchedAt} from ${opts.label}. Use only this data as the trend source; do not invent other trends.
${lines.join("\n")}

The creator's niche: ${opts.niche || "general"}.
Tasks:
## Relevant trends
Pick the 5–8 trends most usable for this niche (skip tragedies, politics and sensitive news; say briefly why you skipped any category). For each: why it fits.
## Reels / TikTok / Shorts ideas
8 ideas that connect the trends to the niche. For each: title, hook (first 3 seconds), format, what to film, caption first line.
## Timing
How fast to act (trends fade within days) and a suggested posting order.`,
        },
      ],
    },
  );
  return save(user, "trend-ideas", `${opts.label}: ${opts.niche || "ideas"}`, { source: opts.source, niche: opts.niche, fetchedAt: opts.fetchedAt }, r.text.trim(), opts.lang, r.inputTokens + r.outputTokens);
}

export async function analyzeChannel(user: U, report: ChannelReport, niche: string, lang: Lang, fetchedAt: string) {
  await assertQuota(user);
  const v = report.videos
    .slice(0, 20)
    .map((x, i) => `${i + 1}. "${x.title}" — ${x.views} views, ${x.likes} likes, ${x.comments} comments, ${x.durationSec}s, ${x.publishedAt.slice(0, 10)}`)
    .join("\n");
  const r = await runAi(
    { userId: user.id, kind: "competitor", toolId: "competitor-youtube" },
    {
      system: baseSystem({ lang, niche: user.niche, brandVoice: user.brandVoice }, "a YouTube growth analyst"),
      maxTokens: 3500,
      messages: [
        {
          role: "user",
          content: `Analyse this YouTube channel using ONLY the real data below (fetched ${fetchedAt} via YouTube Data API).
Channel: ${report.channel.title} (${report.channel.handle}), subscribers: ${report.channel.subscribers}, total views: ${report.channel.totalViews}, videos: ${report.channel.videoCount}.
Computed metrics (last ${report.videos.length} uploads): avg views ${report.metrics.avgViews}, median ${report.metrics.medianViews}, engagement ${report.metrics.engagementRate}%, ~${report.metrics.uploadsPerWeek} uploads/week, ${report.metrics.shortsShare}% short videos.
Recent uploads:
${v}

The user's niche: ${niche || "same as the channel"}.
Return: ## Positioning, ## What performs best (reference specific videos and numbers above), ## Title & hook patterns, ## Format and cadence, ## Weak spots / gaps, ## 10 ideas to compete (with titles).`,
        },
      ],
    },
  );
  return save(user, "competitor-youtube", `YouTube: ${report.channel.title}`, { channel: report.channel.id, niche, fetchedAt }, r.text.trim(), lang, r.inputTokens + r.outputTokens);
}
