import { useEffect, useState } from "react";
import api from "../api/api";

const REFRESH_MS = 60_000;

export default function useYTStats(path, enabled = true, initialStats = null, delayFirstRefresh = false) {
  const [snapshot, setSnapshot] = useState({ path: "", stats: null, error: "" });

  useEffect(() => {
    if (!enabled || !path) return undefined;
    const controller = new AbortController();
    let pending = false;
    let nextRefresh = Date.now() + (delayFirstRefresh ? REFRESH_MS : 0);

    const refresh = async () => {
      if (document.hidden || pending || Date.now() < nextRefresh) return;
      pending = true;
      nextRefresh = Date.now() + REFRESH_MS;
      try {
        const { data } = await api.get(path, { signal: controller.signal });
        if (!controller.signal.aborted) setSnapshot({ path, stats: data.stats || data.channel, error: "" });
      } catch {
        if (!controller.signal.aborted) {
          setSnapshot((previous) => ({
            path,
            stats: previous.path === path ? previous.stats : null,
            error: "YouTube statistikasi hozir yangilanmadi"
          }));
        }
      } finally {
        pending = false;
      }
    };

    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [path, enabled, delayFirstRefresh]);

  return {
    stats: snapshot.path === path ? snapshot.stats || initialStats : initialStats,
    error: snapshot.path === path ? snapshot.error : ""
  };
}
