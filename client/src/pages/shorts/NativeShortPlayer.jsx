import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import api from "../../api/api";
import { posterPath } from "../../utils/shortPaths";

export default function NativeShortPlayer({ video, active, muted, playback, onLike }) {
  const element = useRef(null);
  const tapTimer = useRef(null);
  const pausedByUser = useRef(Boolean(playback.current.get(video.id)?.paused));
  const [source, setSource] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("loading");
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [heart, setHeart] = useState(false);
  const likePulse = useRef(null);

  useEffect(() => {
    const request = new AbortController();
    api.get("/native-shorts/media/" + video.id.slice(7), { signal: request.signal })
      .then(({ data }) => {
        if (!request.signal.aborted) {
          if (typeof data.mediaUrl !== "string" || !data.mediaUrl) throw new Error();
          setSource(data.mediaUrl);
        }
      })
      .catch(() => { if (!request.signal.aborted) setStatus("error"); });
    return () => request.abort();
  }, [video.id, attempt]);

  useEffect(() => {
    const media = element.current;
    if (!media) return;
    media.muted = muted || !active;
    let visible = false;
    function sync() {
      if (!active || !visible || document.hidden) media.pause();
      else if (!pausedByUser.current) media.play().catch(() => {});
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio > 0.5;
      sync();
    }, { threshold: [0, 0.51] });
    observer.observe(media);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      media.pause();
    };
  }, [active, muted, source]);

  useEffect(() => {
    const positions = playback.current;
    const media = element.current;
    return () => {
      if (media?.readyState && media.currentTime > 0) {
        positions.set(video.id, { seconds: media.currentTime, paused: pausedByUser.current });
        if (positions.size > 30) positions.delete(positions.keys().next().value);
      }
    };
  }, [video.id, playback, source]);

  useEffect(() => () => {
    clearTimeout(tapTimer.current);
    clearTimeout(likePulse.current);
    tapTimer.current = null;
  }, [active]);

  function togglePlayback() {
    const media = element.current;
    if (!active || !media || document.hidden) return;
    pausedByUser.current = !media.paused;
    if (pausedByUser.current) media.pause();
    else media.play().catch(() => setPlaying(false));
  }

  function tap(event) {
    if (event.detail === 0) return togglePlayback();
    if (tapTimer.current !== null) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      onLike();
      setHeart(true);
      clearTimeout(likePulse.current);
      likePulse.current = setTimeout(() => setHeart(false), 650);
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      togglePlayback();
    }, 250);
  }

  function retry() {
    pausedByUser.current = false;
    setSource("");
    setStatus("loading");
    setAttempt((value) => value + 1);
  }

  return (
    <div className="native-short-player">
      {source && <video ref={element} src={source} poster={posterPath(video.thumb) || undefined} playsInline
        muted={muted || !active} loop preload="metadata"
        onLoadedMetadata={({ currentTarget: media }) => {
          const saved = playback.current.get(video.id);
          if (saved?.seconds < media.duration) media.currentTime = saved.seconds;
        }}
        onCanPlay={() => setStatus("ready")}
        onPlaying={() => { setPlaying(true); setStatus("ready"); }}
        onPause={() => setPlaying(false)}
        onWaiting={() => { if (active) setStatus("loading"); }}
        onError={() => { setStatus("error"); setPlaying(false); }}
        onTimeUpdate={({ currentTarget: media }) => {
          if (active && media.duration > 0) setProgress(media.currentTime / media.duration);
        }}
      />}
      {active && status !== "error" && <button type="button" className="native-short-tap"
        aria-label={playing ? "Videoni pauza qilish" : "Videoni ijro etish"} onClick={tap}>
        {!playing && status === "ready" && <Play size={32} aria-hidden="true" />}
      </button>}
      {active && status === "loading" && <span className="native-short-state" role="status">Video yuklanmoqda…</span>}
      {active && status === "error" && <div className="native-short-state" role="status">
        <span>Videoni ijro etib bo‘lmadi.</span>
        <button type="button" className="btn" onClick={retry}>Qayta urinish</button>
      </div>}
      {heart && active && <span className="native-short-heart" aria-hidden="true">♥</span>}
      {active && <progress className="native-short-progress" max="1" value={progress} aria-label="Video ijro holati" />}
    </div>
  );
}
