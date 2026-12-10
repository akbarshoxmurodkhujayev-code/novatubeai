import { API_BASE_URL } from "../api/api";

const native = /^native-[a-f0-9]{24}$/;
export const posterPath = (value) => value?.startsWith("/api/native-shorts/poster/")
  ? API_BASE_URL.replace(/\/$/, "") + value.slice(4) : value;
export const watchPath = (id) => native.test(id) ? "/shorts?clip=" + id : "/watch/" + id;
export const channelPath = (id) => native.test(id) ? "/shorts?creator=" + id : "/channel/" + id;
