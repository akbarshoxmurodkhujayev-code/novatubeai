import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/api";

// YouTube ro'yxatlarini (trend, qidiruv, shorts, kanal) sahifalab yuklaydi
export default function useYT(path, params = {}, enabled = true) {
  const paramsKey = JSON.stringify(params);
  const [state, setState] = useState({ items: [], next: null, loading: enabled, error: "" });
  const reqId = useRef(0);
  const loadingMore = useRef(false);
  const requestController = useRef(null);

  const load = useCallback(async (pageToken) => {
    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const { data } = await api.get(path, {
        params: { ...JSON.parse(paramsKey), pageToken },
        signal: controller.signal,
      });
      if (id !== reqId.current) return;
      setState((s) => {
        const base = pageToken ? s.items : [];
        const seen = new Set(base.map((v) => v.id));
        return { items: [...base, ...data.items.filter((v) => !seen.has(v.id))], next: data.nextPageToken, loading: false, error: "" };
      });
    } catch (e) {
      if (id !== reqId.current || e.code === "ERR_CANCELED") return;
      setState((s) => ({ ...s, loading: false, error: e.response?.data?.message || "Yuklab bo'lmadi. Server ishlayotganini tekshiring." }));
    }
  }, [path, paramsKey]);

  useEffect(() => {
    if (!enabled) {
      reqId.current++;
      loadingMore.current = false;
      requestController.current?.abort();
      setState({ items: [], next: null, loading: false, error: "" });
      return;
    }
    setState({ items: [], next: null, loading: true, error: "" });
    load();
    return () => {
      requestController.current?.abort();
      loadingMore.current = false;
    };
  }, [enabled, load]);

  const loadMore = useCallback(async () => {
    if (!enabled || !state.next || state.loading || loadingMore.current) return;
    loadingMore.current = true;
    try {
      await load(state.next);
    } finally {
      loadingMore.current = false;
    }
  }, [enabled, load, state.loading, state.next]);

  const reload = useCallback(() => { if (enabled) return load(); }, [enabled, load]);

  return { ...state, loadMore, reload };
}
