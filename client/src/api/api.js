import axios from "axios";

export const AI_REQUEST_TIMEOUT = 50_000;

const defaultApiUrl = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:5000/api`
  : "/api";

export const API_BASE_URL = import.meta.env.VITE_API_URL || defaultApiUrl;

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20000,
  headers: { "Content-Type": "application/json" }
});

export default api;
