const STORAGE_KEY = "newtube.watch-history.v1";
const CHANGE_EVENT = "newtube:watch-history-updated";
const MAX_HISTORY_ITEMS = 200;
const HISTORY_WINDOW_MS = 24 * 60 * 60 * 1000;
const storageKey = (userId) => `${STORAGE_KEY}:${userId || "anonymous"}`;

const isValidEntry = (item) =>
  item
  && typeof item.id === "string"
  && /^[\w-]{11}$/.test(item.id)
  && typeof item.title === "string"
  && typeof item.viewedAt === "number";

const readStoredHistory = (userId) => {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) || "[]");
    return Array.isArray(stored) ? stored.filter(isValidEntry) : [];
  } catch (error) {
    console.error("Ko'rish tarixini o'qib bo'lmadi:", error);
    return [];
  }
};

const persistHistory = (items, userId) => {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(items));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch (error) {
    console.error("Ko'rish tarixini saqlab bo'lmadi:", error);
  }
};

export const getWatchHistory = (userId) => {
  const cutoff = Date.now() - HISTORY_WINDOW_MS;
  const stored = readStoredHistory(userId);
  const recent = stored
    .filter((item) => item.viewedAt >= cutoff)
    .sort((a, b) => b.viewedAt - a.viewedAt)
    .slice(0, MAX_HISTORY_ITEMS);

  if (recent.length !== stored.length) persistHistory(recent, userId);
  return recent;
};

export const recordWatchedVideo = (video, userId) => {
  if (!video || !/^[\w-]{11}$/.test(video.id || "")) return;

  const item = {
    id: video.id,
    title: video.title || "Video",
    channelId: video.channelId || "",
    channelTitle: video.channelTitle || "",
    channelAvatar: video.channelAvatar || "",
    thumb: video.thumb || "",
    duration: Number(video.duration) || 0,
    publishedAt: video.publishedAt || "",
    viewedAt: Date.now()
  };
  const cutoff = Date.now() - HISTORY_WINDOW_MS;
  const updated = [
    item,
    ...readStoredHistory(userId).filter((entry) => entry.id !== item.id && entry.viewedAt >= cutoff)
  ].slice(0, MAX_HISTORY_ITEMS);

  persistHistory(updated, userId);
};

export const clearWatchHistory = (userId) => persistHistory([], userId);

export const removeWatchHistoryItem = (videoId, userId) =>
  persistHistory(readStoredHistory(userId).filter((item) => item.id !== videoId), userId);

export const watchHistoryChangeEvent = CHANGE_EVENT;
