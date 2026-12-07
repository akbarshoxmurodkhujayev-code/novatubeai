import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/api";

export default function useAdminList(path, field, query = "") {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [cursorState, setCursorState] = useState({ query: "", value: null });
  const [loading, setLoading] = useState(true);
  const request = useRef(null);
  const load = useCallback(async (next) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(path, {
        params: { q: query || undefined, cursor: next },
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      setItems((current) => next ? [...current, ...data[field]] : data[field]);
      setCursorState({ query, value: data.nextCursor });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.response?.data?.message || "Yuklab bo‘lmadi.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [path, field, query]);
  useEffect(() => {
    const timer = window.setTimeout(load, query ? 300 : 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
    };
  }, [load, query]);
  const cursor = cursorState.query === query ? cursorState.value : null;
  return { items, setItems, error, setError, loading, cursor, load };
}
