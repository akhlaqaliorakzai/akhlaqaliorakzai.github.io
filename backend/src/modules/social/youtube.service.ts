import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/error-handler.js";

/**
 * The YouTube Data API v3 is the one platform where a genuinely free,
 * officially-supported path to real public statistics exists — an API
 * key (no OAuth, no billing account) with a free daily quota (10,000
 * units by default; `channels.list` costs 1 unit per call), confirmed
 * against Google's own current documentation before writing any code —
 * see docs/PHASE5_CREATOR_DISCOVERY.md. This is the only social platform
 * in this app where `METRICS_API_VERIFIED`/`API_VERIFIED` are ever
 * actually set; every other platform stays self-reported-only, per the
 * research in docs/SOCIAL_AUTH_AND_ANALYTICS.md and
 * docs/OPEN_CLIENT_QUESTIONS.md §24-26.
 */

export function isYoutubeSyncConfigured(): boolean {
  return Boolean(env.YOUTUBE_API_KEY);
}

export type YoutubeChannelRef =
  | { type: "id"; value: string }
  | { type: "handle"; value: string }
  | { type: "username"; value: string };

/**
 * Recognizes the two URL shapes the YouTube Data API can resolve
 * directly (`/channel/UC...` and `/@handle`, both current), plus the
 * legacy `/user/Username` shape (still resolvable via `forUsername`).
 * Deliberately does NOT attempt to resolve a `/c/CustomName` vanity URL
 * — that shape has no direct API lookup, and guessing at one would risk
 * silently syncing the wrong channel.
 */
export function parseYoutubeChannelRef(profileUrl: string): YoutubeChannelRef {
  let parsed: URL;
  try {
    parsed = new URL(profileUrl);
  } catch {
    throw new HttpError(400, "That doesn't look like a valid YouTube URL.");
  }

  const path = parsed.pathname.replace(/\/+$/, "");

  const channelMatch = path.match(/^\/channel\/([\w-]+)$/);
  if (channelMatch) return { type: "id", value: channelMatch[1] };

  const handleMatch = path.match(/^\/(@[\w.-]+)$/);
  if (handleMatch) return { type: "handle", value: handleMatch[1] };

  const userMatch = path.match(/^\/user\/([\w-]+)$/);
  if (userMatch) return { type: "username", value: userMatch[1] };

  throw new HttpError(
    400,
    "Couldn't recognize that YouTube URL format. Use a channel URL like " +
      "youtube.com/@yourhandle or youtube.com/channel/UC...",
  );
}

export interface YoutubeChannelStats {
  channelId: string;
  subscriberCount: number | null;
  videoCount: number;
}

export async function fetchYoutubeChannelStats(ref: YoutubeChannelRef): Promise<YoutubeChannelStats> {
  if (!env.YOUTUBE_API_KEY) {
    throw new HttpError(503, "YouTube sync is not configured on this server.");
  }

  const params = new URLSearchParams({ part: "statistics", key: env.YOUTUBE_API_KEY });
  if (ref.type === "id") params.set("id", ref.value);
  else if (ref.type === "handle") params.set("forHandle", ref.value);
  else params.set("forUsername", ref.value);

  let response: Response;
  try {
    response = await fetch(`https://www.googleapis.com/youtube/v3/channels?${params.toString()}`);
  } catch {
    throw new HttpError(503, "Couldn't reach YouTube right now. Try again later.");
  }

  if (response.status === 403 || response.status === 429) {
    // Quota exhausted or key misconfigured — never surfaced as "channel
    // not found," so an admin can tell the difference from the error text.
    throw new HttpError(503, "YouTube sync is temporarily unavailable (rate limit). Try again later.");
  }
  if (!response.ok) {
    throw new HttpError(502, "YouTube returned an unexpected error.");
  }

  const data = (await response.json()) as {
    items?: Array<{
      id: string;
      statistics?: { subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
    }>;
  };

  const item = data.items?.[0];
  if (!item) {
    throw new HttpError(404, "No YouTube channel found for that URL.");
  }

  const stats = item.statistics ?? {};
  return {
    channelId: item.id,
    // `hiddenSubscriberCount` is a real, honest "the creator hid this on
    // YouTube's side" signal — null here, never defaulted to 0, so it's
    // never confused with "zero subscribers."
    subscriberCount: stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount ?? 0),
    videoCount: Number(stats.videoCount ?? 0),
  };
}
