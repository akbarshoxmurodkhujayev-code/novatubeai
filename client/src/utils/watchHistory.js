import api from "../api/api";
import { isVideoLibraryOwner } from "./videoLibraryOwner";

const path = "/social/history";

export async function getWatchHistory(signal) {
  const { data } = await api.get(path, { signal });
  if (!Array.isArray(data.items) || !Number.isFinite(data.serverNow)) throw new Error("Invalid history");
  const receivedAt = Date.now();
  return data.items.map((video) => ({
    ...video,
    expiresLocallyAt: receivedAt + (Date.parse(video.expiresAt) - data.serverNow)
  })).filter((video) => video.expiresLocallyAt > receivedAt);
}

export function recordWatchedVideo(video, userId, signal) {
  if (!isVideoLibraryOwner(userId) || !/^(?:[\w-]{11}|native-[a-f0-9]{24})$/.test(video?.id || "")) return;
  const { id, title, channelId, channelTitle, channelAvatar, thumb, duration, views, publishedAt } = video;
  void api.post(path, { id, title, channelId, channelTitle, channelAvatar, thumb, duration, views, publishedAt },
    { signal, headers: { "X-Expected-Account": userId } }).catch(() => {});
}

export const clearWatchHistory = (signal) => api.delete(path, { signal });
export const removeWatchHistoryItem = (videoId, signal) => api.delete(path + "/" + videoId, { signal });
