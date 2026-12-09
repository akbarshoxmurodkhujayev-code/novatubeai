import axios from "axios";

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

export default api;
