import "server-only";
import { eq } from "drizzle-orm";
import { XMLParser } from "fast-xml-parser";
import { db, schema } from "@/db";
import { ApiError } from "./api";
import { config } from "./config";

const TTL_MS = 30 * 60 * 1000;

async function cached<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<{ data: T; fetchedAt: string }> {
  const row = await db.query.trendCache.findFirst({ where: eq(schema.trendCache.key, key) });
  if (row && Date.now() - row.fetchedAt.getTime() < ttl) {
    return { data: row.data as T, fetchedAt: row.fetchedAt.toISOString() };
  }
  const data = await fetcher();
  const fetchedAt = new Date();
  await db
    .insert(schema.trendCache)
    .values({ key, data: data as object, fetchedAt })
    .onConflictDoUpdate({ target: schema.trendCache.key, set: { data: data as object, fetchedAt } });
  return { data, fetchedAt: fetchedAt.toISOString() };
}

async function getJson(url: string, headers: Record<string, string> = {}) {
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  } catch (e) {
    throw new ApiError(502, "SOURCE_ERROR", `Data source unreachable: ${(e as Error).message}`);
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 403 || res.status === 400) {
      throw new ApiError(502, "SOURCE_ERROR", `Data source rejected the request (${res.status}): ${body}`);
    }
    throw new ApiError(502, "SOURCE_ERROR", `Data source error ${res.status}`);
  }
  return res.json();
}

/* ───────── Google Trends (public daily trending searches RSS) ───────── */

export type GoogleTrend = {
  title: string;
  traffic: string;
  pubDate: string;
  picture?: string;
  news: { title: string; url: string; source: string }[];
};

export const TREND_GEOS = ["UZ", "KZ", "RU", "TR", "AE", "US", "GB", "DE"] as const;

export async function getGoogleTrends(geo: string) {
  const g = TREND_GEOS.includes(geo as (typeof TREND_GEOS)[number]) ? geo : "UZ";
  return cached(`google:${g}`, TTL_MS, async () => {
    let xml: string;
    try {
      const res = await fetch(`${config.googleTrendsRssUrl}?geo=${g}`, {
        signal: AbortSignal.timeout(15_000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; AIContentBot/1.0)" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      xml = await res.text();
    } catch (e) {
      throw new ApiError(502, "SOURCE_ERROR", `Google Trends unavailable: ${(e as Error).message}`);
    }
    const parser = new XMLParser({ ignoreAttributes: true, processEntities: true, htmlEntities: true });
    const doc = parser.parse(xml);
    const raw = doc?.rss?.channel?.item;
    const items: any[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const trends: GoogleTrend[] = items.map((it) => {
      const newsRaw = it["ht:news_item"];
      const news: any[] = Array.isArray(newsRaw) ? newsRaw : newsRaw ? [newsRaw] : [];
      return {
        title: String(it.title ?? ""),
        traffic: String(it["ht:approx_traffic"] ?? ""),
        pubDate: String(it.pubDate ?? ""),
        picture: it["ht:picture"] ? String(it["ht:picture"]) : undefined,
        news: news.slice(0, 3).map((n) => ({
          title: String(n["ht:news_item_title"] ?? ""),
          url: String(n["ht:news_item_url"] ?? ""),
          source: String(n["ht:news_item_source"] ?? ""),
        })),
      };
    });
    return trends.filter((t) => t.title);
  });
}

/* ───────── YouTube Data API v3 ───────── */

export type YtVideo = {
  id: string;
  title: string;
  channel: string;
  channelId: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  durationSec: number;
  thumbnail: string;
  tags: string[];
};

export const YT_CATEGORIES: Record<string, string> = {
  "0": "All",
  "10": "Music",
  "17": "Sports",
  "20": "Gaming",
  "22": "People & Blogs",
  "23": "Comedy",
  "24": "Entertainment",
  "25": "News & Politics",
  "26": "Howto & Style",
  "27": "Education",
  "28": "Science & Technology",
};

function requireYoutubeKey() {
  if (!config.youtubeKey) {
    throw new ApiError(503, "SOURCE_NOT_CONFIGURED", "YOUTUBE_API_KEY is not configured");
  }
}

function isoDuration(d: string): number {
  const m = d?.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 86400) + (Number(m[2] ?? 0) * 3600) + (Number(m[3] ?? 0) * 60) + Number(m[4] ?? 0);
}

function mapVideo(v: any): YtVideo {
  return {
    id: v.id,
    title: v.snippet?.title ?? "",
    channel: v.snippet?.channelTitle ?? "",
    channelId: v.snippet?.channelId ?? "",
    publishedAt: v.snippet?.publishedAt ?? "",
    views: Number(v.statistics?.viewCount ?? 0),
    likes: Number(v.statistics?.likeCount ?? 0),
    comments: Number(v.statistics?.commentCount ?? 0),
    durationSec: isoDuration(v.contentDetails?.duration ?? ""),
    thumbnail: v.snippet?.thumbnails?.medium?.url ?? v.snippet?.thumbnails?.default?.url ?? "",
    tags: (v.snippet?.tags ?? []).slice(0, 8),
  };
}

export async function getYoutubeTrending(region: string, category: string) {
  requireYoutubeKey();
  const r = /^[A-Z]{2}$/.test(region) ? region : "UZ";
  const c = category in YT_CATEGORIES ? category : "0";
  return cached(`yt:${r}:${c}`, TTL_MS, async () => {
    const url = new URL(`${config.youtubeBaseUrl}/videos`);
    url.searchParams.set("part", "snippet,statistics,contentDetails");
    url.searchParams.set("chart", "mostPopular");
    url.searchParams.set("regionCode", r);
    url.searchParams.set("maxResults", "30");
    if (c !== "0") url.searchParams.set("videoCategoryId", c);
    url.searchParams.set("key", config.youtubeKey);
    const j = await getJson(url.toString());
    return (j.items ?? []).map(mapVideo) as YtVideo[];
  });
}

export type ChannelReport = {
  channel: {
    id: string;
    title: string;
    handle: string;
    description: string;
    thumbnail: string;
    subscribers: number;
    totalViews: number;
    videoCount: number;
  };
  videos: YtVideo[];
  metrics: {
    avgViews: number;
    medianViews: number;
    engagementRate: number; // (likes+comments)/views, %
    uploadsPerWeek: number;
    shortsShare: number; // % of videos ≤ 3 min
  };
};

/** Accepts @handle, a channel URL, or a channel ID (UC...). */
export async function getChannelReport(input: string): Promise<{ data: ChannelReport; fetchedAt: string }> {
  requireYoutubeKey();
  const raw = input.trim();
  let query: string;
  const idMatch = raw.match(/(UC[\w-]{22})/);
  const handleMatch = raw.match(/@([\w.\-]{3,100})/);
  if (idMatch) query = `id=${idMatch[1]}`;
  else if (handleMatch) query = `forHandle=${encodeURIComponent("@" + handleMatch[1])}`;
  else if (/^[\w.\-]{3,100}$/.test(raw)) query = `forHandle=${encodeURIComponent("@" + raw)}`;
  else throw new ApiError(422, "VALIDATION", "Enter a YouTube @handle, channel URL or channel ID");

  return cached(`ytch:${query}`, TTL_MS, async () => {
    const ch = await getJson(
      `${config.youtubeBaseUrl}/channels?part=snippet,statistics,contentDetails&${query}&key=${config.youtubeKey}`,
    );
    const c = ch.items?.[0];
    if (!c) throw new ApiError(404, "NOT_FOUND", "YouTube channel not found");
    const uploads = c.contentDetails?.relatedPlaylists?.uploads;
    let videos: YtVideo[] = [];
    if (uploads) {
      const pl = await getJson(
        `${config.youtubeBaseUrl}/playlistItems?part=contentDetails&maxResults=20&playlistId=${uploads}&key=${config.youtubeKey}`,
      );
      const ids = (pl.items ?? []).map((x: any) => x.contentDetails?.videoId).filter(Boolean);
      if (ids.length) {
        const vs = await getJson(
          `${config.youtubeBaseUrl}/videos?part=snippet,statistics,contentDetails&id=${ids.join(",")}&key=${config.youtubeKey}`,
        );
        videos = (vs.items ?? []).map(mapVideo);
      }
    }
    const views = videos.map((v) => v.views).sort((a, b) => a - b);
    const sum = views.reduce((a, b) => a + b, 0);
    const totalEng = videos.reduce((a, v) => a + v.likes + v.comments, 0);
    const dates = videos.map((v) => new Date(v.publishedAt).getTime()).filter(Boolean).sort((a, b) => a - b);
    const spanWeeks = dates.length > 1 ? (dates[dates.length - 1] - dates[0]) / (7 * 86400_000) : 0;
    return {
      channel: {
        id: c.id,
        title: c.snippet?.title ?? "",
        handle: c.snippet?.customUrl ?? "",
        description: (c.snippet?.description ?? "").slice(0, 500),
        thumbnail: c.snippet?.thumbnails?.medium?.url ?? "",
        subscribers: Number(c.statistics?.subscriberCount ?? 0),
        totalViews: Number(c.statistics?.viewCount ?? 0),
        videoCount: Number(c.statistics?.videoCount ?? 0),
      },
      videos,
      metrics: {
        avgViews: videos.length ? Math.round(sum / videos.length) : 0,
        medianViews: views.length ? views[Math.floor(views.length / 2)] : 0,
        engagementRate: sum ? Math.round((totalEng / sum) * 10000) / 100 : 0,
        uploadsPerWeek: spanWeeks > 0 ? Math.round(((videos.length - 1) / spanWeeks) * 10) / 10 : 0,
        shortsShare: videos.length
          ? Math.round((videos.filter((v) => v.durationSec > 0 && v.durationSec <= 180).length / videos.length) * 100)
          : 0,
      },
    };
  });
}
