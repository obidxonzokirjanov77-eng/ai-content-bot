import "server-only";
import { baseSystem, type UserContext } from "../ai/prompts";
import { TOOL_MAP, type ToolDef } from "./meta";

type Inputs = Record<string, string>;
type Built = { system: string; user: string; maxTokens?: number; temperature?: number };

const v = (i: Inputs, k: string, fallback = "—") => (i[k] && String(i[k]).trim()) || fallback;

const DURATION: Record<string, string> = {
  "15s": "15 seconds",
  "30s": "30 seconds",
  "60s": "60 seconds",
  "3m": "about 3 minutes",
  "10m": "8–12 minutes (long-form YouTube)",
};

const ideaPrompt = (platform: string, extra: string) => (i: Inputs, ctx: UserContext): Built => ({
  system: baseSystem(ctx, `a short-form video strategist specialised in ${platform}`),
  user: `Create ${v(i, "count", "10")} original ${platform} video ideas.
Topic/niche: ${v(i, "topic")}
Audience: ${v(i, "audience")}
Goal: ${v(i, "goal")}
Tone: ${v(i, "tone")}
${extra}
For EACH idea give:
### N. <catchy working title>
- **Hook (0–3s):** exact words on screen/voice + what is shown
- **Plot:** 3–5 beats of what happens
- **Format:** (talking head / POV / tutorial / before-after / skit / list / trend template)
- **On-screen text:** short overlay text
- **Why it works:** one sentence tied to the goal
End with a short "Production tips" list (3 bullets).`,
});

const PROMPTS: Record<string, (i: Inputs, ctx: UserContext) => Built> = {
  "reels-ideas": ideaPrompt("Instagram Reels", "Reels favour shares and saves; suggest which ideas are 'save-worthy' and which are 'share-worthy'."),
  "tiktok-ideas": ideaPrompt(
    "TikTok",
    "TikTok favours watch time, rewatches and comments; include at least 2 ideas using a reusable trend-style template (describe the template generically, don't claim it is trending now).",
  ),
  "shorts-ideas": ideaPrompt(
    "YouTube Shorts",
    "Shorts favour loops and strong titles; add a YouTube title (max 60 chars) for each idea and mark ideas that loop seamlessly.",
  ),

  "ad-copy": (i, ctx) => ({
    system: baseSystem(ctx, "a direct-response copywriter"),
    user: `Write ${v(i, "count", "3")} ad copy variants for ${v(i, "platform")}.
Product/service: ${v(i, "product")}
Offer & benefits: ${v(i, "details")}
Audience: ${v(i, "audience")}
Tone: ${v(i, "tone")}
Use different frameworks (AIDA, PAS, Before-After-Bridge, social-proof style without fake numbers). For each variant:
### Variant N — <framework>
**Headline:** ...
**Primary text:** ... (platform-appropriate length, line breaks, max 2 emojis)
**CTA button / last line:** ...
Then a section "## A/B testing tips" with 3 concrete tests.`,
  }),

  caption: (i, ctx) => ({
    system: baseSystem(ctx, "an Instagram copywriter"),
    user: `Write ${v(i, "count", "3")} Instagram captions.
Post content: ${v(i, "details")}
Tone: ${v(i, "tone")}
Length: ${v(i, "length")} (short ≈ 1–3 lines, medium ≈ 4–8 lines, long ≈ storytelling 10–20 lines)
Hashtags: ${i.hashtags === "no" ? "do not add hashtags" : "add 8–15 relevant hashtags mixing broad, niche and local tags"}
Each caption: first line must stop the scroll; end with a question or CTA that drives comments or saves. Label them "### Caption 1" etc.`,
  }),

  hooks: (i, ctx) => ({
    system: baseSystem(ctx, "a retention specialist for short-form video"),
    user: `Write ${v(i, "count", "10")} hooks for a ${v(i, "platform")} video about: ${v(i, "topic")}
Style: ${v(i, "style")}
Return a Markdown table with columns: # | Spoken/on-screen hook | Visual for the first second | Why it stops the scroll.
Each hook must be under 12 words. After the table, add "## Best 3" with a one-line reason for each.`,
  }),

  cta: (i, ctx) => ({
    system: baseSystem(ctx, "a conversion copywriter for social video"),
    user: `Write ${v(i, "count", "10")} CTAs for a ${v(i, "platform")} video.
Video topic: ${v(i, "topic")}
Desired action: ${v(i, "action")}
Mix soft and direct CTAs. For each give the spoken line and a short on-screen text version, plus where to place it (middle / end / pinned comment). Use a Markdown table: # | Spoken CTA | On-screen text | Placement.`,
  }),

  "content-plan": (i, ctx) => {
    const period = v(i, "period", "week");
    const days = period === "day" ? 1 : period === "month" ? 30 : 7;
    const perWeek = Number(i.perWeek) || 5;
    const total = period === "day" ? Math.min(3, Math.max(1, Math.round(perWeek / 5))) : Math.min(40, Math.round((perWeek * days) / 7));
    const start = /^\d{4}-\d{2}-\d{2}$/.test(i.startDate ?? "") ? i.startDate : new Date().toISOString().slice(0, 10);
    return {
      maxTokens: 6000,
      system: baseSystem(ctx, "a content planner for social media") +
        `\nIMPORTANT: respond with ONLY a valid JSON object, no Markdown, no comments. String values must be in the requested language.`,
      user: `Build a content plan.
Niche/topic: ${v(i, "topic")}
Goal: ${v(i, "goal")}
Platform(s): ${v(i, "platform")}
Period: ${days} day(s) starting ${start} (inclusive). Total posts: ${total}. Spread them sensibly over the period, vary formats.
JSON schema:
{"summary": "2–3 sentence strategy summary",
 "pillars": ["content pillar", "..."],
 "items": [{"date": "YYYY-MM-DD", "time": "HH:MM", "platform": "instagram|tiktok|youtube|telegram|facebook", "format": "reels|post|story|carousel|short|video|live", "title": "short title", "hook": "first line / first 3 seconds", "description": "what to film or write, 1–3 sentences"}]}
Use only dates inside the period. Pick posting times typical for the audience (evening 18:00–21:00 local is common, vary it).`,
    };
  },

  "video-script": (i, ctx) => ({
    maxTokens: i.duration === "10m" ? 6000 : 3500,
    system: baseSystem(ctx, "a professional video scriptwriter and director"),
    user: `Write a complete video script.
Topic: ${v(i, "topic")}
Platform: ${v(i, "platform")}
Target length: ${DURATION[i.duration] ?? "30 seconds"}
Audience: ${v(i, "audience")}
Tone: ${v(i, "tone")}
Must include: ${v(i, "details", "nothing specific")}
Structure the answer exactly as:
## Hook (0–3s)
## Intro
## Main part
## Interesting facts
(2–4 facts. Only facts you are confident are true; if unsure, phrase as tips instead of facts.)
## Final CTA
## Shot-by-shot script
Markdown table: # | Time | Shot (framing & action) | On-screen text | Voiceover | Sound/B-roll
Timings must add up to the target length.
## Filming notes
3–5 bullets (light, location, props).`,
  }),

  "script-rewrite": (i, ctx) => ({
    maxTokens: 3500,
    system: baseSystem(ctx, "a script doctor for short-form and YouTube video"),
    user: `Improve this script for ${v(i, "platform")}. Goal: ${v(i, "goal")}.
--- SCRIPT ---
${v(i, "details")}
--- END ---
Return:
## Diagnosis
3–6 bullets: what loses viewers and why.
## Improved script
The full rewritten script with timings.
## What changed
Bullet list of the key edits.`,
  }),

  "competitor-manual": (i, ctx) => ({
    maxTokens: 3500,
    system: baseSystem(ctx, "a social media analyst"),
    user: `Analyse the competitor account ${v(i, "account")} on ${v(i, "platform")}.
The user's own niche: ${v(i, "topic")}
Data provided by the user (treat it as the only source of truth; do not invent extra metrics):
"""
${v(i, "details")}
"""
Return:
## Snapshot
What the account is about and its positioning.
## Content pillars
## What performs best and why
(reference the provided posts; compute simple averages only from given numbers)
## Hooks & formats they rely on
## Gaps you can exploit
## 10 ideas to outperform them
Be explicit that conclusions are based only on the data provided.`,
  }),

  "ad-strategy": (i, ctx) => ({
    maxTokens: 4500,
    system: baseSystem(ctx, "a performance marketing strategist"),
    user: `Create an advertising strategy.
Business/product: ${v(i, "business")}
Audience: ${v(i, "audience")}
Monthly budget: ${v(i, "budget")}
Goal: ${v(i, "goal")}
Region: ${v(i, "region")}
Context: ${v(i, "details")}
Sections:
## Positioning & offer
## Audience segments (table: segment | pain | message | channel)
## Channel mix & budget split (table with % and the reasoning; if budget is unknown, give % only)
## Creatives (5 concrete ad concepts: format, hook, visual, copy angle)
## Funnel (TOFU / MOFU / BOFU actions)
## KPIs & how to measure (benchmarks only as ranges labelled "typical estimate")
## 4-week launch plan (table by week)`,
  }),

  "target-texts": (i, ctx) => ({
    maxTokens: 3500,
    system: baseSystem(ctx, "a targeted-ads copywriter"),
    user: `Write targeted ad texts for ${v(i, "platform")}.
Product/service: ${v(i, "product")}
Offer: ${v(i, "details")}
Segments: ${v(i, "segments", "pick 3 sensible segments yourself")}
For each segment: ### <segment>
- Targeting idea (interests, behaviours, age — no guarantees)
- 2 headlines (≤40 chars)
- 2 primary texts (one short, one longer)
- CTA button suggestion
- Creative idea (what's in the image/video)`,
  }),

  "sales-ideas": (i, ctx) => ({
    maxTokens: 3000,
    system: baseSystem(ctx, "a growth consultant for small businesses"),
    user: `Give practical ideas to increase sales.
Business: ${v(i, "business")}
Situation/problem: ${v(i, "details")}
Average order value: ${v(i, "avgCheck")}
Group ideas under: ## Quick wins (this week), ## Offers & promotions, ## Upsell / cross-sell, ## Retention & repeat purchases, ## Content that sells.
Each idea: what to do, how to implement in 1–2 steps, expected effect (qualitative).`,
  }),

  "customer-acquisition": (i, ctx) => ({
    maxTokens: 4000,
    system: baseSystem(ctx, "a customer acquisition strategist"),
    user: `Build a customer acquisition strategy.
Business: ${v(i, "business")}
Audience: ${v(i, "audience")}
Current channels: ${v(i, "channels")}
Budget: ${v(i, "budget")}
Sections: ## Ideal customer profile, ## Funnel map, ## Channels (organic, paid, partnerships, offline) with priority, ## Lead magnets (3 concrete ideas), ## Scripts (DM / call / follow-up message templates), ## 30-day action plan (table by week), ## Metrics to track.`,
  }),

  "business-content-strategy": (i, ctx) => ({
    maxTokens: 4000,
    system: baseSystem(ctx, "a head of content for brands"),
    user: `Create a content strategy for a business.
Business: ${v(i, "business")}
Goal: ${v(i, "goal")}
Audience: ${v(i, "audience")}
Platforms: ${v(i, "platform")}
Resources: ${v(i, "resources")}
Sections: ## Brand positioning in content, ## Content pillars (4–5 with % share), ## Formats per platform, ## Posting cadence (realistic for the resources), ## Production workflow (who does what), ## 10 starter post ideas, ## KPIs.`,
  }),

  "editing-ideas": (i, ctx) => ({
    maxTokens: 3000,
    system: baseSystem(ctx, "a senior video editor"),
    user: `Give editing ideas for a ${v(i, "platform")} video.
Topic: ${v(i, "topic")}
Style: ${v(i, "style")}
Software: ${v(i, "software")}
Footage: ${v(i, "details", "not specified")}
Sections: ## Pacing & rhythm, ## Transitions (5, with how to do each in ${v(i, "software")}), ## Effects & colour, ## Text & captions animation, ## Sound design, ## Common mistakes to avoid.`,
  }),

  "music-recommendations": (i, ctx) => ({
    maxTokens: 2000,
    system: baseSystem(ctx, "a music supervisor for social video"),
    user: `Recommend music direction for a ${v(i, "platform")} video.
Topic: ${v(i, "topic")}
Mood: ${v(i, "mood")}
Give: ## Direction (genres, instruments, BPM range, energy curve), ## Search keywords for licensed libraries (YouTube Audio Library, Pixabay Music, Epidemic Sound, Artlist) — 8 exact search phrases, ## Sync tips (where cuts land on beats), ## Using trending sounds safely (how to check in-app what is trending right now and licensing notes for business accounts).
Do NOT claim any specific song is currently trending. If you name example artists/tracks, say they are style references only.`,
  }),

  "shot-sequence": (i, ctx) => ({
    maxTokens: 3000,
    system: baseSystem(ctx, "a director of photography"),
    user: `Create a shot list.
Video: ${v(i, "topic")}
Length: ${DURATION[i.duration] ?? "30 seconds"}
Location: ${v(i, "location")}
Equipment: ${v(i, "equipment")}
Return a Markdown table: # | Shot type (wide/medium/close-up/detail/POV) | Angle | Camera movement | Action | Duration | Notes.
Then: ## Lighting setup, ## Order to film in (to save time), ## Checklist before shooting.`,
  }),

  subtitles: (i, ctx) => {
    const seconds = Math.min(3600, Math.max(5, Number(i.seconds) || 30));
    return {
      maxTokens: 4000,
      temperature: 0.2,
      system: baseSystem(ctx, "a subtitle editor") +
        `\nIMPORTANT: output ONLY valid SRT content. No Markdown, no explanations. Keep the original wording of the text (do not translate unless the text is in a different language than requested — in that case keep the original).`,
      user: `Convert this voiceover into SRT subtitles for a ${seconds}-second video.
Max ${v(i, "maxChars", "32")} characters per line, max 2 lines per cue, cues 1–4 seconds, timings spread proportionally to text length over the whole ${seconds} seconds. Format timestamps as HH:MM:SS,mmm.
TEXT:
${v(i, "details")}`,
    };
  },

  "montage-script": (i, ctx) => ({
    maxTokens: 3500,
    system: baseSystem(ctx, "a senior video editor writing an edit decision list"),
    user: `Write an editing (montage) script.
Footage available:
${v(i, "details")}
Final length: ${DURATION[i.duration] ?? "30 seconds"}
Platform: ${v(i, "platform")}
Topic: ${v(i, "topic")}
Return a Markdown table: Timecode (start–end) | Footage # | Cut/transition | Effect/speed | On-screen text | Sound/music.
Then ## Colour & look, ## Export settings for ${v(i, "platform")} (resolution, fps, bitrate).`,
  }),

  "cover-prompts": (i, ctx) => ({
    maxTokens: 2500,
    system: baseSystem(ctx, "a thumbnail and cover designer"),
    user: `Create ${v(i, "count", "5")} image-generation prompts for a Reels cover (9:16, with the important part inside the central 1:1 area so it looks good in the profile grid).
Video topic: ${v(i, "topic")}
Cover text: ${v(i, "coverText", "suggest a 2–4 word text")}
Style: ${v(i, "style")}
For each: ### Cover N — <concept name>
- **Prompt (English, for Midjourney / DALL·E / Ideogram):** detailed prompt incl. composition, lighting, colour, lens; add "--ar 9:16" variant for Midjourney
- **Text placement & font style**
- **Why it gets clicks**
Finish with ## Design checklist (5 bullets).`,
  }),
};

export function buildToolPrompt(tool: ToolDef, inputs: Inputs, ctx: UserContext): Built {
  const fn = PROMPTS[tool.id];
  if (!fn) throw new Error(`No prompt builder for tool ${tool.id}`);
  return fn(inputs, ctx);
}

export function hasPrompt(id: string) {
  return !!PROMPTS[id] && !!TOOL_MAP[id];
}
