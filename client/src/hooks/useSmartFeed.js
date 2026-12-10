import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import api from "../api/api";
import { orderFeed, readFeedHistory, rememberFeedItems } from "../utils/feedRecommendations";

const empty = { items: [], next: null, loading: false, error: "" };

export default function useSmartFeed(kind, { topic = "", enabled = true, preview = false } = {}) {
  const userId = useSelector((state) => state.auth.user?.id);
  const subscriptions = useSelector((state) => state.subs.items);
  const preferences = useRef(subscriptions);
  const size = preview ? 8 : kind === "home" ? 16 : 12;
  const key = (userId || "session") + ":" + (preview ? "home-preview" : kind);
  const [state, setState] = useState({ ...empty, loading: enabled, version: 0 });
  const request = useRef(null);
  const queue = useRef([]);
  const fallbackPool = useRef(null);

  useEffect(() => { preferences.current = subscriptions; }, [subscriptions]);

  const reload = useCallback(async () => {
    if (!enabled || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState((current) => ({ ...current, loading: true, error: "" }));
    function show(pool) {
      const ordered = orderFeed(pool, readFeedHistory(key), preferences.current.map(({ channelId }) => channelId));
      const items = ordered.slice(0, size);
      queue.current = ordered.slice(size);
      rememberFeedItems(key, items);
      setState((current) => ({ items, next: queue.current.length > 0, loading: false, error: "", version: current.version + 1 }));
    }
    try {
      const { data } = await api.get("/yt/feed/" + kind, { params: { topic }, signal: controller.signal });
      if (controller.signal.aborted) return;
      fallbackPool.current = data.items || [];
      show(fallbackPool.current);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (fallbackPool.current?.length) show(fallbackPool.current);
      else setState((current) => ({ ...current, loading: false, error: error.response?.data?.message || "Videolarni yuklab bo‘lmadi. Qayta urinib ko‘ring." }));
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [kind, topic, key, size, enabled]);

  useEffect(() => {
    fallbackPool.current = null;
    queue.current = [];
    if (!enabled) {
      setState((current) => ({ ...empty, version: current.version }));
      return undefined;
    }
    setState((current) => ({ ...empty, loading: true, version: current.version }));
    void reload();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [enabled, reload]);

  const loadMore = useCallback(() => {
    if (request.current || !queue.current.length) return;
    const items = queue.current.splice(0, size);
    const next = queue.current.length > 0;
    rememberFeedItems(key, items);
    setState((current) => ({ ...current, items: [...current.items, ...items], next }));
  }, [key, size]);

  return { ...state, reload, loadMore };
}
