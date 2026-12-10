import axios from "axios";
import { accountRequestScope } from "./accountScope";

export const AI_REQUEST_TIMEOUT = 50_000;

export const API_BASE_URL = import.meta.env.DEV
  ? import.meta.env.VITE_API_URL || `${window.location.protocol}//${window.location.hostname}:5000/api`
  : "/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20000,
  headers: { "Content-Type": "application/json" }
});

api.interceptors.request.use((config) => {
  const { accountId, signal } = accountRequestScope(config.signal);
  config.signal = signal;
  if (accountId && !config.headers.has("X-Expected-Account")) config.headers.set("X-Expected-Account", accountId);
  return config;
}, undefined, { synchronous: true, runWhen: (config) => !config.url?.startsWith("/auth/") || config.url === "/auth/profile" });

export default api;
