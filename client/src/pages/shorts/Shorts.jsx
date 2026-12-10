import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Heart, MessageCircle, Share2, Volume2, VolumeX, X } from "lucide-react";
import { useSelector } from "react-redux";
import useSmartFeed from "../../hooks/useSmartFeed";
import useFeedPull from "../../hooks/useFeedPull";
import useVideoMeta from "../../hooks/useVideoMeta";
import SubscribeButton from "../../components/video/SubscribeButton";
import Comments from "../../components/video/Comments";
import YouTubeComments from "../../components/video/YouTubeComments";
import ShareDialog from "../../components/video/ShareDialog";
import OfflineSaveButton from "../../components/video/OfflineSaveButton";
import ChannelAvatar from "../../components/video/ChannelAvatar";
import CountDisplay from "../../components/video/CountDisplay";
import useYTStats from "../../hooks/useYTStats";
import { combineCounts } from "../../utils/format";
import { recordWatchedVideo } from "../../utils/watchHistory";

const src = (id) =>
  `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=1&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;

function ShortPlayer({ stage, video, iframeRef, onLoad }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio <= 0.5) return;
      setVisible(true);
      observer.disconnect();
    }, { threshold: 0.51 });
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, [stage]);

  return visible
    ? <iframe ref={iframeRef} src={src(video.id)} title={video.title} onLoad={onLoad}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
    : <img src={video.thumb} alt="" loading="lazy" />;
}

const Short = memo(function Short({ v, index, registerSlide, active, commentsOpen, muted, onToggleMute, onComments, extraComments, iframeRef, onLoad }) {
  const stage = useRef(null);
  const setNode = useCallback((element) => registerSlide(index, element), [registerSlide, index]);
  const { meta, toggleLike, error: socialError, liking } = useVideoMeta(v.id, active);
  const { stats: youtubeStats } = useYTStats(
    `/yt/video/${v.id}/stats`,
    active,
    { views: v.views, likes: v.likes, comments: v.comments }
  );
  const totalLikes = combineCounts(youtubeStats?.likes ?? v.likes, meta.likes);
  const totalComments = combineCounts(youtubeStats?.comments ?? v.comments, meta.comments + (extraComments || 0));
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);

  return (
    <section className="short" ref={setNode} data-id={v.id}>
      <div className="short-stage" ref={stage}>
        {active && !commentsOpen && !shareOpen ? <ShortPlayer stage={stage} video={v} iframeRef={iframeRef} onLoad={onLoad} />
          : <img src={v.thumb} alt="" loading="lazy" />}
      </div>
      <div className="short-info">
          <div className="row">
            <ChannelAvatar name={v.channelTitle} src={v.channelAvatar} />
            <b title={v.channelTitle}>
              {v.channelTitle}
            </b>
            <SubscribeButton channelId={v.channelId} channelTitle={v.channelTitle} channelAvatar={v.channelAvatar} small />
          </div>
          <p>{v.title}</p>
          {v.description && v.description !== v.title && <p className="short-description">{v.description}</p>}
          {active && socialError && <p className="short-action-error" role="alert">{socialError}</p>}
          <div className="short-youtube-stats">
            {youtubeStats?.views !== null && youtubeStats?.views !== undefined && <span><CountDisplay value={youtubeStats.views} label="YouTube ko'rishlari" /> ko'rish</span>}
          </div>
      </div>

      <div className="short-rail">
        <div className="short-rail-action">
          <button className={`rail-btn ${meta.liked ? "on" : ""}`} onClick={toggleLike} disabled={!active || liking} aria-pressed={meta.liked} aria-label="Yoqdi"><Heart size={22} fill={meta.liked ? "currentColor" : "none"} /></button>
          {active && <CountDisplay value={totalLikes} label="Jami YouTube va NewTube layklari" />}
        </div>
        <div className="short-rail-action">
          <button className="rail-btn" onClick={() => onComments(v)} aria-label="Izohlar"><MessageCircle size={22} /></button>
          {active && <CountDisplay value={totalComments} label="Jami YouTube va NewTube izohlari" />}
        </div>
        <OfflineSaveButton video={v} compact rail />
        <button className="rail-btn" onClick={() => setShareOpen(true)} aria-label="Ulashish"><Share2 size={22} /></button>
        <button className="rail-btn" onClick={onToggleMute} disabled={!active} aria-label={muted ? "Ovozni yoqish" : "Ovozni o'chirish"}>
          {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
        </button>
      </div>
      {shareOpen && <ShareDialog open url={`${window.location.origin}/watch/${v.id}`} title={v.title} onClose={closeShare} />}
    </section>
  );
});

export default function Shorts() {
  const userId = useSelector((state) => state.auth.user?.id);
  const { items, next, loading, error, loadMore, reload, version: refreshKey } = useSmartFeed("shorts");
  const [activeSelection, setActiveSelection] = useState({ key: "", index: 0 });
  const active = activeSelection.key === refreshKey ? activeSelection.index : 0;
  const [muted, setMuted] = useState(true);
  const [drawer, setDrawer] = useState(null);
  const [delta, setDelta] = useState({});
  const box = useRef(null);
  const nodes = useRef([]);
  const registerSlide = useCallback((index, element) => { nodes.current[index] = element; }, []);
  const frame = useRef(null);
  const restoreSound = useRef(null);
  const activeVideo = items[active];
  useFeedPull(reload, box, Boolean(drawer));

  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [refreshKey]);

  useEffect(() => {
    const controller = new AbortController();
    if (activeVideo) recordWatchedVideo(activeVideo, userId, controller.signal);
    return () => controller.abort();
  }, [activeVideo, userId]);

  useEffect(() => {
    const scrollBox = box.current;
    if (!scrollBox || !items.length) return;
    let frame = null;
    const update = () => {
      frame = null;
      const first = nodes.current[0];
      if (!first?.offsetHeight) return;
      const center = scrollBox.scrollTop + scrollBox.clientHeight / 2;
      const firstCenter = first.offsetTop + first.offsetHeight / 2;
      const index = Math.min(items.length - 1, Math.max(0, Math.round((center - firstCenter) / first.offsetHeight)));
      setActiveSelection((current) => current.index === index && current.key === refreshKey
        ? current : { key: refreshKey, index });
      if (next && !loading && !error && index >= items.length - 3) loadMore();
    };
    const onScroll = () => {
      if (frame === null) frame = window.requestAnimationFrame(update);
    };
    scrollBox.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      scrollBox.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [error, items.length, loadMore, loading, next, refreshKey]);

  const go = useCallback((d) => {
    const i = Math.min(items.length - 1, Math.max(0, active + d));
    const destination = nodes.current[i];
    if (destination) box.current?.scrollTo({
      top: destination.offsetTop,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  }, [active, items.length]);

  useEffect(() => {
    const onKey = (e) => {
      if (drawer || e.target.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "ArrowDown") { e.preventDefault(); go(1); }
      if (e.key === "ArrowUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer, go]);

  const command = useCallback((func) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "https://www.youtube.com"), []);

  const toggleMute = useCallback(() => {
    command(muted ? "unMute" : "mute");
    setMuted(!muted);
  }, [command, muted]);

  useEffect(() => () => window.clearTimeout(restoreSound.current), []);

  const onLoad = () => {
    window.clearTimeout(restoreSound.current);
    const player = frame.current;
    if (!muted) restoreSound.current = window.setTimeout(() => {
      if (frame.current === player) command("unMute");
    }, 600);
  };

  return (
    <div className="shorts-viewport">
      <nav className="short-feed-tools" aria-label="Shorts boshqaruvi">
        <button className="rail-btn" type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Oldingi"><ChevronUp size={22} /></button>
        <button className="rail-btn" type="button" onClick={() => go(1)} disabled={active >= items.length - 1} aria-label="Keyingi"><ChevronDown size={22} /></button>
      </nav>
      <div className="shorts-feed" ref={box}>
      {error && <div className="notice error"><p>{error}</p><button className="btn ghost" onClick={next ? loadMore : reload}>Qayta urinish</button></div>}
      {!error && loading && items.length === 0 && <p className="muted shorts-msg">Shorts yuklanmoqda...</p>}
      {!loading && !error && items.length === 0 && <p className="muted shorts-msg">Hozircha shorts topilmadi.</p>}

      {items.map((v, i) => (
        <Short
          key={`${refreshKey}-${v.id}`}
          v={v}
          index={i}
          registerSlide={registerSlide}
          active={i === active}
          commentsOpen={i === active && Boolean(drawer)}
          muted={i !== active || muted}
          onToggleMute={i === active ? toggleMute : undefined}
          onComments={setDrawer}
          extraComments={delta[v.id]}
          iframeRef={frame}
          onLoad={i === active ? onLoad : undefined}
        />
      ))}
    </div>
      {drawer && (
        <aside className="drawer">
          <div className="drawer-head">
            <h3>Izohlar</h3>
            <button className="icon-btn" onClick={() => setDrawer(null)} aria-label="Yopish"><X size={20} /></button>
          </div>
          <Comments videoId={drawer.id} onChange={(d) => setDelta((m) => ({ ...m, [drawer.id]: (m[drawer.id] || 0) + d }))} />
          <YouTubeComments videoId={drawer.id} />
        </aside>
      )}
    </div>
  );
}
