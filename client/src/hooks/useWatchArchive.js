import { useEffect, useRef, useState } from "react";
import { clearWatchHistory, getWatchHistory, removeWatchHistoryItem } from "../utils/watchHistory";

export default function useWatchArchive() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const actions = useRef(null);

  useEffect(() => {
    const lifetime = new AbortController();
    let read;
    let mutating = false;
    const prune = () => setItems((current) => current.filter((item) => item.expiresLocallyAt > Date.now()));
    const load = async () => {
      if (mutating || lifetime.signal.aborted || document.hidden) return;
      read?.abort();
      read = new AbortController();
      const signal = AbortSignal.any([read.signal, lifetime.signal]);
      prune();
      setError("");
      try {
        const result = await getWatchHistory(signal);
        if (!signal.aborted) {
          setItems(result);
          setStatus("ready");
        }
      } catch {
        if (!signal.aborted) {
          setStatus("ready");
          setError("Tarixni yuklab bo‘lmadi. Qayta urinib ko‘ring.");
        }
      }
    };
    const remove = async (id) => {
      if (mutating || lifetime.signal.aborted) return;
      mutating = true;
      read?.abort();
      try {
        if (id) await removeWatchHistoryItem(id, lifetime.signal);
        else await clearWatchHistory(lifetime.signal);
        if (!lifetime.signal.aborted) setItems((current) => id ? current.filter((item) => item.id !== id) : []);
      } catch (error) {
        if (!lifetime.signal.aborted) {
          if (error.response?.status === 404 && id) {
            setItems((current) => current.filter((item) => item.id !== id));
          } else setError("Tarixni o‘zgartirib bo‘lmadi.");
        }
      } finally { mutating = false; }
    };
    actions.current = { load, remove };
    void load();
    window.addEventListener("pageshow", load);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      lifetime.abort();
      actions.current = null;
      window.removeEventListener("pageshow", load);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  useEffect(() => {
    if (!items.length) return undefined;
    const next = Math.min(...items.map(({ expiresLocallyAt }) => expiresLocallyAt));
    const timer = window.setTimeout(() => {
      setItems((current) => current.filter((item) => item.expiresLocallyAt > Date.now()));
    }, Math.max(0, next - Date.now()));
    return () => window.clearTimeout(timer);
  }, [items]);

  return { items, status, error, retry: () => actions.current?.load(), remove: (id) => actions.current?.remove(id) };
}
