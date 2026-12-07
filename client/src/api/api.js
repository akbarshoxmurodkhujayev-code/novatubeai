import axios from "axios";

export const AI_REQUEST_TIMEOUT = 50_000;

const defaultApiUrl = `${window.location.protocol}//${window.location.hostname}:5000/api`;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || defaultApiUrl,
  withCredentials: true,
  timeout: 20000,
  headers: { "Content-Type": "application/json" }
});

export default api;
