import { useEffect, useRef, useSyncExternalStore } from "react";
import { loadShortsPlayerApi } from "./shortsPlayerApi";

const mobile = () => window.matchMedia("(max-width: 800px)");
function subscribe(listener) {
  const query = mobile();
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export default function ShortPlayer({ stage, video, playerRef, mutedRef, playback, onPlaybackState }) {
  const compact = useSyncExternalStore(subscribe, () => mobile().matches);
  const host = useRef(null);

  useEffect(() => {
    const container = host.current;
    let iframe;
    let player;
    let ready = false;
    let visible = false;
    let resumeOnReturn = false;
    let disposed = false;
    const positions = playback.current;
    const saved = positions.get(video.id);

    function pauseWhenHidden() {
      if (!ready) return;
      if (document.hidden || !visible) {
        if (player.getPlayerState() === 1) {
          resumeOnReturn = true;
          player.pauseVideo();
        }
      } else if (resumeOnReturn) {
        resumeOnReturn = false;
        player.playVideo();
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio > 0.5;
      if (iframe) {
        pauseWhenHidden();
        return;
      }
      if (!visible) return;

      const url = new URL("https://www.youtube.com/embed/" + video.id);
      url.search = new URLSearchParams({
        enablejsapi: "1", origin: window.location.origin, playsinline: "1",
        controls: compact ? "0" : "1", ...(compact ? { fs: "0" } : {}),
        loop: "1", playlist: video.id, hl: "uz",
        ...(saved?.seconds >= 1 ? { start: String(Math.floor(saved.seconds)) } : {})
      });
      iframe = document.createElement("iframe");
      iframe.src = url.href;
      iframe.title = video.title;
      iframe.allow = compact ? "autoplay; encrypted-media; picture-in-picture"
        : "autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = !compact;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      container.append(iframe);

      loadShortsPlayerApi().then((api) => {
        if (disposed) return;
        player = new api.Player(iframe, {
          events: {
            onReady({ target }) {
              if (disposed) return;
              ready = true;
              playerRef.current = target;
              onPlaybackState(target.getPlayerState());
              if (mutedRef.current) target.mute();
              else target.unMute();
              if (saved?.paused) return;
              if (visible && !document.hidden) target.playVideo();
              else resumeOnReturn = true;
            },
            onStateChange({ data }) { if (!disposed) onPlaybackState(data); }
          }
        });
      }).catch(() => {
        if (disposed || !compact) return;
        // If the API script is unavailable, preserve access to playback in the embed.
        url.searchParams.set("controls", "1");
        iframe.src = url.href;
      });
    }, { threshold: [0, 0.51] });
    if (stage.current) observer.observe(stage.current);
    document.addEventListener("visibilitychange", pauseWhenHidden);

    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      if (ready) {
        const seconds = player.getCurrentTime();
        if (Number.isFinite(seconds)) {
          positions.delete(video.id);
          positions.set(video.id, { seconds, paused: !resumeOnReturn && player.getPlayerState() === 2 });
          if (positions.size > 30) positions.delete(positions.keys().next().value);
        }
      }
      if (playerRef.current === player) playerRef.current = null;
      onPlaybackState(null);
      player?.destroy();
      iframe?.remove();
    };
  }, [compact, mutedRef, onPlaybackState, playback, playerRef, stage, video.id, video.title]);

  return <div className="short-player" ref={host} />;
}
