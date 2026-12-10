import { isVideoLibraryOwner } from "./videoLibraryOwner.js";

const STORAGE_KEY = "newtube.saved-videos.v1";
const CHANGE_EVENT = "newtube:saved-videos-updated";
const storageKey = (userId) => `${STORAGE_KEY}:${userId}`;

const isValidVideo = (video) =>
  video
  && typeof video.id === "string"
  && /^(?:[\w-]{11}|native-[a-f0-9]{24})$/.test(video.id)
  && typeof video.title === "string";

const readSavedVideos = (userId) => {
  if (!isVideoLibraryOwner(userId)) return [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) || "[]");
    return Array.isArray(stored) ? stored.filter(isValidVideo) : [];
  } catch (error) {
    console.error("Saqlangan videolarni o'qib bo'lmadi:", error);
    return [];
  }
};

const persistSavedVideos = (videos, userId) => {
  if (!isVideoLibraryOwner(userId)) return false;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(videos));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch (error) {
    console.error("Saqlangan videolarni saqlab bo'lmadi:", error);
    return false;
  }
};

export const getSavedVideos = (userId) => readSavedVideos(userId);

export const isVideoSaved = (videoId, userId) =>
  readSavedVideos(userId).some((video) => video.id === videoId);

export const toggleSavedVideo = (video, userId) => {
  if (!isValidVideo(video)) return null;
  const saved = readSavedVideos(userId);
  const exists = saved.some((item) => item.id === video.id);
  const updated = exists
    ? saved.filter((item) => item.id !== video.id)
    : [{ ...video, savedAt: Date.now() }, ...saved];
  return persistSavedVideos(updated, userId) ? !exists : null;
};

export const removeSavedVideo = (videoId, userId) =>
  persistSavedVideos(readSavedVideos(userId).filter((video) => video.id !== videoId), userId);

export const clearSavedVideos = (userId) => persistSavedVideos([], userId);
export const savedVideosChangeEvent = CHANGE_EVENT;
