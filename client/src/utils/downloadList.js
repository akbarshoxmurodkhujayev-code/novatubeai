import { isVideoLibraryOwner } from "./videoLibraryOwner.js";

const STORAGE_KEY = "newtube.download-list.v1";
const CHANGE_EVENT = "newtube:download-list-updated";
const MAX_ITEMS = 200;
const storageKey = (userId) => `${STORAGE_KEY}:${userId}`;

const isValidVideo = (video) =>
  video
  && typeof video.id === "string"
  && /^[\w-]{11}$/.test(video.id)
  && typeof video.title === "string";

const readDownloadList = (userId) => {
  if (!isVideoLibraryOwner(userId)) return [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) || "[]");
    return Array.isArray(stored) ? stored.filter(isValidVideo) : [];
  } catch (error) {
    console.error("Yuklab olishlar ro'yxatini o'qib bo'lmadi:", error);
    return [];
  }
};

const persistDownloadList = (videos, userId) => {
  if (!isVideoLibraryOwner(userId)) return false;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(videos));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch (error) {
    console.error("Yuklab olishlar ro'yxatini saqlab bo'lmadi:", error);
    return false;
  }
};

export const getDownloadList = (userId) => readDownloadList(userId);

export const isInDownloadList = (videoId, userId) =>
  readDownloadList(userId).some((video) => video.id === videoId);

export const toggleDownloadListItem = (video, userId) => {
  if (!isValidVideo(video)) return null;
  const items = readDownloadList(userId);
  const exists = items.some((item) => item.id === video.id);
  const updated = exists
    ? items.filter((item) => item.id !== video.id)
    : [{ ...video, addedAt: Date.now() }, ...items].slice(0, MAX_ITEMS);
  return persistDownloadList(updated, userId) ? !exists : null;
};

export const removeDownloadListItem = (videoId, userId) =>
  persistDownloadList(readDownloadList(userId).filter((video) => video.id !== videoId), userId);

export const clearDownloadList = (userId) => persistDownloadList([], userId);
export const downloadListChangeEvent = CHANGE_EVENT;
