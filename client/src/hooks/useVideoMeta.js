import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/api";

const flip = (m, reaction) => {
  const activeKey = reaction === "like" ? "liked" : "disliked";
  const countKey = reaction === "like" ? "likes" : "dislikes";
  const otherActiveKey = reaction === "like" ? "disliked" : "liked";
  const otherCountKey = reaction === "like" ? "dislikes" : "likes";
  const removing = m[activeKey];
  return {
    ...m,
    [activeKey]: !removing,
    [countKey]: Math.max(0, m[countKey] + (removing ? -1 : 1)),
    ...(m[otherActiveKey] ? {
      [otherActiveKey]: false,
      [otherCountKey]: Math.max(0, m[otherCountKey] - 1)
    } : {})
  };
};

// Bitta video uchun like soni, like holati va izohlar soni
export default function useVideoMeta(videoId, enabled = true) {
  const [meta, setMeta] = useState({ likes: 0, liked: false, dislikes: 0, disliked: false, comments: 0 });
  const [error, setError] = useState("");
  const [liking, setLiking] = useState(false);
  const metaRef = useRef(meta);
  const reactionRequestRef = useRef(false);

  const updateMeta = useCallback((update) => {
    const next = typeof update === "function" ? update(metaRef.current) : update;
    metaRef.current = next;
    setMeta(next);
  }, []);

  useEffect(() => {
    if (!enabled || !videoId) return;
    const controller = new AbortController();
    api.get(`/social/videos/${videoId}/meta`, { signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted && !reactionRequestRef.current) {
          updateMeta({
            likes: r.data.likes,
            liked: r.data.liked,
            dislikes: r.data.dislikes || 0,
            disliked: Boolean(r.data.disliked),
            comments: r.data.comments
          });
          setError("");
        }
      })
      .catch((e) => { if (!controller.signal.aborted) setError(e.response?.data?.message || "Video reaksiyalarini yuklab bo'lmadi"); });
    return () => controller.abort();
  }, [videoId, enabled, updateMeta]);

  const toggleReaction = async (reaction) => {
    if (!enabled || !videoId || reactionRequestRef.current) return;
    reactionRequestRef.current = true;
    const previous = metaRef.current;
    setError("");
    setLiking(true);
    updateMeta((current) => flip(current, reaction));
    try {
      const r = await api.post(`/social/videos/${videoId}/${reaction}`);
      updateMeta((m) => ({
        ...m,
        likes: r.data.likes,
        liked: r.data.liked,
        dislikes: r.data.dislikes || 0,
        disliked: Boolean(r.data.disliked),
        comments: r.data.comments
      }));
    } catch (e) {
      updateMeta(previous);
      setError(e.response?.data?.message || "Reaksiyani saqlab bo'lmadi. Qayta urinib ko'ring.");
    } finally {
      reactionRequestRef.current = false;
      setLiking(false);
    }
  };

  const toggleLike = () => toggleReaction("like");
  const toggleDislike = () => toggleReaction("dislike");
  const bumpComments = (d) => updateMeta((m) => ({ ...m, comments: Math.max(0, m.comments + d) }));

  return { meta, toggleLike, toggleDislike, bumpComments, error, liking };
}
