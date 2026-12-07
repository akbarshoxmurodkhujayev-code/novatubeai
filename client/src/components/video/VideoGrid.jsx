import { useEffect, useRef } from "react";
import VideoCard from "./VideoCard";

export default function VideoGrid({ items, loading, error, next, onMore, onRetry, empty, between, betweenAfter = 6, prioritizeFirst = false }) {
  const sentinel = useRef(null);

  useEffect(() => {
    if (!sentinel.current || !next || loading || error || !onMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && onMore(),
      { rootMargin: "500px 0px" }
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [next, loading, error, onMore]);

  return (
    <>
      {error && (
        <div className="notice error">
          <p>{error}</p>
          {onRetry && <button className="btn ghost" onClick={items.length && next ? onMore : onRetry}>Qayta urinish</button>}
        </div>
      )}
      <div className="grid">
        {items.slice(0, betweenAfter).map((v, index) => <VideoCard key={v.id} v={v} priority={prioritizeFirst && index === 0} />)}
        {between && items.length > betweenAfter && between}
        {items.slice(betweenAfter).map((v) => <VideoCard key={v.id} v={v} />)}
        {loading && Array.from({ length: items.length ? 4 : 8 }).map((_, i) => (
          <div className="video-card skeleton" key={`s${i}`}>
            <div className="thumb" /><div className="line" /><div className="line short" />
          </div>
        ))}
      </div>
      {!loading && !error && items.length === 0 && <div className="nova-empty"><p>{empty || "Hech narsa topilmadi."}</p></div>}
      <div ref={sentinel} className="feed-sentinel" />
      {next && loading && <p className="muted feed-loading">Yana videolar yuklanmoqda...</p>}
      {next && !loading && !error && <div className="more"><button className="btn ghost" onClick={onMore}>Yana yuklash</button></div>}
    </>
  );
}
