import { isVideoLibraryOwner } from "./videoLibraryOwner";
import { API_BASE_URL } from "../api/api";

const DB_NAME = "newtube-offline-videos";
const STORE_NAME = "videos";
const DB_VERSION = 2;
const OWNER_INDEX = "ownerId";
const MAX_FILE_SIZE = 250 * 1024 * 1024;

const openDatabase = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    const store = database.objectStoreNames.contains(STORE_NAME)
      ? request.transaction.objectStore(STORE_NAME)
      : database.createObjectStore(STORE_NAME, { keyPath: "id" });
    if (!store.indexNames.contains(OWNER_INDEX)) store.createIndex(OWNER_INDEX, "userId");
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("Offline kutubxonasini ochib bo'lmadi."));
});

const withStore = async (mode, action) => {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = action(transaction.objectStore(STORE_NAME));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error || new Error("Offline kutubxona so'rovi bajarilmadi."));
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error || new Error("Offline kutubxonaga yozib bo'lmadi."));
      transaction.onerror = () => reject(transaction.error || new Error("Offline kutubxona tranzaksiyasi xato berdi."));
    });
  } finally {
    database.close();
  }
};

const resolveAllowedUrl = (video) => {
  if (video.downloadAllowed !== true || typeof video.offlineDownloadUrl !== "string") {
    throw new Error("Bu video offline saqlash uchun ruxsatli manbadan berilmagan.");
  }

  const url = new URL(video.offlineDownloadUrl, window.location.origin);
  const apiOrigin = new URL(API_BASE_URL, window.location.origin).origin;
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Video manzili yaroqsiz.");
  }
  if (![window.location.origin, apiOrigin].includes(url.origin)) {
    throw new Error("Offline video faqat NewTube serveridan olinishi mumkin.");
  }
  return url;
};

export const saveOfflineVideo = async (video, userId) => {
  if (!isVideoLibraryOwner(userId)) throw new Error("Offline saqlash uchun tizimga kiring.");
  const url = resolveAllowedUrl(video);
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error(`Video faylini yuklab bo'lmadi (${response.status}).`);

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.startsWith("video/") && contentType !== "application/octet-stream") {
    throw new Error("Server ruxsatli video fayl qaytarmadi.");
  }

  const blob = await response.blob();
  if (!blob.size || blob.size > MAX_FILE_SIZE) {
    throw new Error("Video fayli bo'sh yoki 250 MB dan katta.");
  }

  const record = {
    id: `${userId}:${video.id}`,
    videoId: video.id,
    userId,
    title: video.title || "Video",
    channelTitle: video.channelTitle || "",
    thumb: video.thumb || "",
    duration: Number(video.duration) || 0,
    mimeType: blob.type || contentType,
    size: blob.size,
    downloadedAt: Date.now(),
    blob
  };
  await withStore("readwrite", (store) => store.put(record));
  return record;
};

export const getOfflineVideos = async (userId) => {
  if (!isVideoLibraryOwner(userId)) return [];
  const records = await withStore("readonly", (store) => store.index(OWNER_INDEX).getAll(userId));
  return records.filter((record) => record.id === `${userId}:${record.videoId}`);
};

export function deleteOfflineVideo(videoId, userId) {
  if (!isVideoLibraryOwner(userId) || !/^[\w-]{11}$/.test(videoId || "")) return Promise.resolve();
  return withStore("readwrite", (store) => store.delete(`${userId}:${videoId}`));
}
