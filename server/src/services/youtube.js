const BASE = "https://www.googleapis.com/youtube/v3";
const cache = new Map();
const inflight = new Map();
const TTL = 10 * 60 * 1000; // kvota tejash uchun 10 daqiqa keshlanadi
const STATS_TTL = 60 * 1000;
const SHORTS_TTL = 5 * 60 * 1000;
const UPSTREAM_TIMEOUT = 5_000;
const quotaBackoff = new Map();

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function remember(key, ttl, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) {
    cache.delete(key);
    cache.set(key, hit);
    return hit.data;
  }
  cache.delete(key);
  if (inflight.has(key)) return inflight.get(key);
  if (inflight.size >= 100) throw new ApiError(503, "YouTube xizmati band. Qayta urinib ko‘ring.");

  const request = Promise.resolve().then(load).then((data) => {
    cache.set(key, { t: Date.now(), data });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return data;
  });
  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
}

async function yt(endpoint, params, ttl = TTL) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new ApiError(503, "YouTube xizmati sozlanmagan.");

  const url = new URL(`${BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, v);
  url.searchParams.sort();
  const cacheKey = url.toString();
  url.searchParams.set("key", key);

  return remember(cacheKey, ttl, async () => {
    const retryMs = (quotaBackoff.get(endpoint) || 0) - Date.now();
    if (retryMs > 0) {
      const error = new ApiError(429, "YouTube so‘rov limiti tugadi.");
      error.retryAfterSeconds = Math.ceil(retryMs / 1000);
      throw error;
    }

    const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT);
    let res;
    let data;
    try {
      res = await fetch(url, { signal });
      data = await res.json();
    } catch {
      throw signal.aborted
        ? new ApiError(504, "YouTube javobi kechikdi. Qayta urinib ko‘ring.")
        : new ApiError(502, "YouTube bilan bog‘lanib bo‘lmadi.");
    }

    if (!res.ok) {
      const reason = data?.error?.errors?.[0]?.reason;
      const text = data?.error?.message || "";
      console.warn(JSON.stringify({ event: "youtube_upstream_error", endpoint, status: res.status }));
      if (res.status === 429 || ["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded", "userRateLimitExceeded"].includes(reason)) {
        quotaBackoff.set(endpoint, Date.now() + 60_000);
        const error = new ApiError(429, "YouTube so‘rov limiti tugadi.");
        error.retryAfterSeconds = 60;
        throw error;
      }
      if (reason === "commentsDisabled") throw new ApiError(403, "Bu videoda YouTube izohlari o'chirilgan.");
      if (reason === "accessNotConfigured" || reason === "forbidden") throw new ApiError(503, "Google Cloud'da YouTube Data API v3 yoqilmagan yoki kalit cheklangan.");
      if (/API key/i.test(text)) throw new ApiError(503, "YouTube API kaliti noto'g'ri.");
      throw new ApiError(502, "YouTube so‘rovni bajara olmadi.");
    }

    return data;
  });
}

const toSeconds = (iso = "") => {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
};
const countOrNull = (value) => value === undefined ? null : Number(value);

const norm = (v, full = false) => ({
  id: v.id,
  title: v.snippet.title,
  channelId: v.snippet.channelId,
  categoryId: v.snippet.categoryId || "",
  channelTitle: v.snippet.channelTitle,
  thumb: v.snippet.thumbnails?.high?.url || v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url || "",
  publishedAt: v.snippet.publishedAt,
  duration: toSeconds(v.contentDetails?.duration),
  views: Number(v.statistics?.viewCount || 0),
  likes: countOrNull(v.statistics?.likeCount),
  comments: countOrNull(v.statistics?.commentCount),
  ...(full ? { description: (v.snippet.description || "").slice(0, 4000) } : {})
});

async function getChannelAvatarMap(channelIds) {
  if (!channelIds.length) return new Map();
  const data = await yt("channels", {
    part: "snippet,statistics",
    id: channelIds.join(","),
    maxResults: channelIds.length
  }, STATS_TTL);
  return new Map((data.items || []).map((channel) => [channel.id, channelMetadata(channel)]));
}

function attachChannelAvatars(items, channels) {
  return items.map((item) => {
    const channel = channels.get(item.channelId) || {};
    return {
      ...item,
      channelAvatar: channel.avatar || "",
      channelSubscribers: channel.subscribers ?? null,
      channelSubscriberCountHidden: channel.subscriberCountHidden || false,
      channelVideoCount: channel.videos ?? null,
      channelViews: channel.views ?? null
    };
  });
}

async function addChannelAvatars(items) {
  const channelIds = [...new Set(items.map((item) => item.channelId).filter(Boolean))];
  const channels = await getChannelAvatarMap(channelIds);
  return attachChannelAvatars(items, channels);
}

async function details(ids, full = false, embeddableOnly = false) {
  if (!ids.length) return [];
  const part = embeddableOnly ? "snippet,contentDetails,statistics,status" : "snippet,contentDetails,statistics";
  const data = await yt("videos", { part, id: [...new Set(ids)].sort().join(",") });
  const byId = new Map((data.items || []).map((video) => [video.id, video]));
  return ids.map((id) => byId.get(id))
    .filter((video) => video && (!embeddableOnly || video.status?.embeddable))
    .map((video) => norm(video, full));
}

async function getChannelInfo(id) {
  const data = await yt("channels", { part: "snippet,statistics,contentDetails", id }, STATS_TTL);
  const channel = data.items?.[0];
  if (!channel) throw new ApiError(404, "Kanal topilmadi");
  return channel;
}

async function getChannelUploads(id, pageToken) {
  const channel = await getChannelInfo(id);
  const playlistId = channel.contentDetails?.relatedPlaylists?.uploads;
  if (!playlistId) return { items: [], nextPageToken: null };
  const page = await yt("playlistItems", { part: "contentDetails", playlistId, maxResults: 12, pageToken });
  const ids = (page.items || []).map((item) => item.contentDetails?.videoId).filter(Boolean);
  const items = await details(ids, false, true);
  return { items: attachChannelAvatars(items, new Map([[id, channelMetadata(channel)]])), nextPageToken: page.nextPageToken || null };
}

async function trending({ pageToken, limit = 12, categoryId } = {}) {
  const regions = [process.env.YOUTUBE_REGION === "UZ" ? "US" : (process.env.YOUTUBE_REGION || "US")];
  let lastErr;
  for (const regionCode of regions) {
    try {
      const d = await yt("videos", { part: "snippet,contentDetails,statistics", chart: "mostPopular", regionCode, maxResults: limit, videoCategoryId: categoryId, pageToken });
      if (d.items?.length) {
        return {
          items: await addChannelAvatars(d.items.map((v) => norm(v))),
          nextPageToken: d.nextPageToken || null
        };
      }
    } catch (e) {
      lastErr = e;
      if (e.status === 429 || e.status === 503) throw e;
    }
    if (pageToken) break;
  }
  if (lastErr) throw lastErr;
  return { items: [], nextPageToken: null };
}

function hashSeed(value) {
  let hash = 2166136261;
  for (const char of String(value || Date.now())) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededShuffle(items, seedValue) {
  const result = [...items];
  let seed = hashSeed(seedValue);
  for (let i = result.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

async function search({ q, pageToken, channelId, order, shorts, limit, refresh, refreshSeed, publishedAfter } = {}) {
  const d = await yt("search", {
    part: "snippet", type: "video", maxResults: Math.min(50, Math.max(1, Number(limit) || (shorts ? 50 : 12))), q, pageToken, channelId, order: shorts ? (order || (refresh ? "relevance" : "date")) : order,
    videoEmbeddable: "true", safeSearch: "moderate", videoDuration: shorts ? "short" : undefined, publishedAfter
  }, shorts ? SHORTS_TTL : TTL);
  const ids = (d.items || []).map((i) => i.id?.videoId).filter(Boolean);
  const channelIds = [...new Set((d.items || []).map((item) => item.snippet?.channelId).filter(Boolean))];
  let [items, channels] = await Promise.all([
    details(ids),
    getChannelAvatarMap(channelIds),
  ]);
  if (shorts) {
    const descriptions = new Map((d.items || []).map((item) => [item.id?.videoId, (item.snippet?.description || "").trim().slice(0, 180)]));
    items = items.filter((v) => v.duration > 0 && v.duration <= 180)
      .map((v) => ({ ...v, description: descriptions.get(v.id) || "" }));
  }
  if (shorts && refresh && !pageToken) items = seededShuffle(items, refreshSeed);
  return { items: attachChannelAvatars(items, channels), nextPageToken: d.nextPageToken || null };
}

async function getVideo(id) {
  const [v] = await details([id], true);
  if (!v) throw new ApiError(404, "Video topilmadi");
  const [withAvatar] = await addChannelAvatars([v]);
  return withAvatar;
}

async function getVideoStats(id) {
  const data = await yt("videos", { part: "statistics", id }, STATS_TTL);
  const stats = data.items?.[0]?.statistics;
  if (!stats) throw new ApiError(404, "Video statistikasi topilmadi");
  return {
    views: countOrNull(stats.viewCount),
    likes: countOrNull(stats.likeCount),
    comments: countOrNull(stats.commentCount)
  };
}

async function getVideoComments(id) {
  const data = await yt("commentThreads", {
    part: "snippet",
    videoId: id,
    maxResults: 20,
    order: "relevance",
    textFormat: "plainText"
  });
  return (data.items || []).map((item) => {
    const comment = item.snippet?.topLevelComment;
    const snippet = comment?.snippet || {};
    return {
      id: comment?.id || item.id,
      author: snippet.authorDisplayName || "YouTube foydalanuvchisi",
      avatar: snippet.authorProfileImageUrl || "",
      text: snippet.textDisplay || "",
      publishedAt: snippet.publishedAt || "",
      likes: countOrNull(snippet.likeCount) ?? 0
    };
  }).filter((comment) => comment.text);
}

async function getChannelStats(id) {
  const channel = await getChannelInfo(id);
  return { id: channel.id, title: channel.snippet?.title || "", ...channelMetadata(channel) };
}

function channelMetadata(channel) {
  const stats = channel.statistics || {};
  return {
    avatar: channel.snippet?.thumbnails?.default?.url
      || channel.snippet?.thumbnails?.medium?.url
      || channel.snippet?.thumbnails?.high?.url
      || "",
    subscribers: stats.hiddenSubscriberCount ? null : countOrNull(stats.subscriberCount),
    subscriberCountHidden: Boolean(stats.hiddenSubscriberCount),
    videos: countOrNull(stats.videoCount),
    views: countOrNull(stats.viewCount)
  };
}

async function getTranscript(id) {
  try {
    return await remember(`transcript:${id}`, SHORTS_TTL, () => fetchTranscript(id));
  } catch {
    return "";
  }
}

async function fetchTranscript(id) {
    const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT);
    const page = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}`, {
      headers: { "user-agent": "Mozilla/5.0", "accept-language": "uz,en;q=0.8,ru;q=0.7" },
      signal
    });
    if (!page.ok) return "";
    const html = await page.text();
    const marker = "ytInitialPlayerResponse = ";
    const start = html.indexOf(marker);
    if (start < 0) return "";
    const from = start + marker.length;
    let depth = 0;
    let quote = false;
    let escape = false;
    let end = -1;
    for (let i = from; i < html.length; i++) {
      const char = html[i];
      if (quote) {
        if (escape) escape = false;
        else if (char === "\\") escape = true;
        else if (char === "\"") quote = false;
        continue;
      }
      if (char === "\"") quote = true;
      else if (char === "{") depth++;
      else if (char === "}") {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end < 0) return "";
    const player = JSON.parse(html.slice(from, end));
    const tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    if (!tracks.length) return "";
    const track = tracks.find((item) => item.languageCode === "uz")
      || tracks.find((item) => item.languageCode?.startsWith("en"))
      || tracks[0];
    const captionUrl = new URL(track.baseUrl);
    if (captionUrl.origin !== "https://www.youtube.com" || captionUrl.pathname !== "/api/timedtext") return "";
    captionUrl.searchParams.set("fmt", "json3");
    const transcriptResponse = await fetch(captionUrl, { signal, redirect: "error" });
    if (!transcriptResponse.ok) return "";
    const json = await transcriptResponse.json();
    const text = (json.events || [])
      .flatMap((event) => event.segs || [])
      .map((segment) => segment.utf8 || "")
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    return text.slice(0, 12000);
}

module.exports = { trending, search, getVideo, getVideoStats, getVideoComments, getChannelStats, getChannelUploads, getTranscript, ApiError };
