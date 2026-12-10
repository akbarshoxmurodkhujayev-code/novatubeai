import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Heart, MessageCircle, Pause, Play, Share2, Volume2, VolumeX, X } from "lucide-react";
import { useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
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
import ShortPlayer from "./ShortPlayer";
import NativeShortPlayer from "./NativeShortPlayer";
import { posterPath, watchPath } from "../../utils/shortPaths";
import "./nativeShorts.scss";

const Short = memo(function Short({ v, index, registerSlide, native, active, nearby, commentsOpen, muted, mutedRef, onToggleMute, onComments, extraComments, playerRef, playback }) {
  const stage = useRef(null);
  const setNode = useCallback((element) => registerSlide(index, element), [registerSlide, index]);
  const { meta, toggleLike, error: socialError, liking } = useVideoMeta(v.id, active);
  const { stats: youtubeStats } = useYTStats(
    `/yt/video/${v.id}/stats`,
    active && !native,
    { views: v.views, likes: v.likes, comments: v.comments }
  );
  const totalLikes = native ? meta.likes : combineCounts(youtubeStats?.likes ?? v.likes, meta.likes);
  const totalComments = native ? meta.comments + (extraComments || 0) : combineCounts(youtubeStats?.comments ?? v.comments, meta.comments + (extraComments || 0));
  const [shareOpen, setShareOpen] = useState(false);
  const [youtubeState, setYoutubeState] = useState(null);
  const youtubePlaying = youtubeState === 1 || youtubeState === 3;
  function toggleYouTubePlayback() {
    const player = playerRef.current;
    if (!player || !active) return;
    const state = player.getPlayerState();
    if (state === 1 || state === 3) player.pauseVideo();
    else player.playVideo();
  }
  const closeShare = useCallback(() => setShareOpen(false), []);

  return (
    <section className="short" ref={setNode} data-id={v.id} inert={!active}>
      <div className="short-stage" ref={stage}>
        {native && nearby && !commentsOpen && !shareOpen && <NativeShortPlayer video={v}
          active={active} muted={muted} playback={playback} onLike={() => { if (!meta.liked) toggleLike(); }} />}
        {!native && active && !commentsOpen && !shareOpen && <ShortPlayer stage={stage}
          video={v} playerRef={playerRef} mutedRef={mutedRef} playback={playback} onPlaybackState={setYoutubeState} />}
        {(!nearby || !active || commentsOpen || shareOpen) && v.thumb &&
          <img src={posterPath(v.thumb)} alt="" loading={nearby ? "eager" : "lazy"} decoding="async" />}
      </div>
      <div className="short-info">
          <div className="row">
            <ChannelAvatar name={v.channelTitle} src={v.channelAvatar} />
            <b title={v.channelTitle}>
              {v.channelTitle}
            </b>
            <SubscribeButton channelId={v.channelId} channelTitle={v.channelTitle} channelAvatar={v.channelAvatar} small />
          </div>
          <p className="short-title">{v.title}</p>
          {v.description && v.description !== v.title && <p className="short-description">{v.description}</p>}
          {native && v.hashtags?.length > 0 && <p className="native-short-tags">{v.hashtags.map((tag) => "#" + tag).join(" ")}</p>}
          {active && socialError && <p className="short-action-error" role="alert">{socialError}</p>}
          <div className="short-youtube-stats">
            {youtubeStats?.views !== null && youtubeStats?.views !== undefined && <span><CountDisplay value={youtubeStats.views} label="YouTube ko'rishlari" /> ko'rish</span>}
          </div>
      </div>

      <div className="short-rail">
        {!native && <button type="button" className="rail-btn short-youtube-playback" onClick={toggleYouTubePlayback}
          disabled={!active || youtubeState === null} aria-label={youtubePlaying ? "Videoni pauza qilish" : "Videoni ijro etish"}>
          {youtubePlaying ? <Pause size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
        </button>}
        <div className="short-rail-action">
          <button className={`rail-btn ${meta.liked ? "on" : ""}`} onClick={toggleLike} disabled={!active || liking} aria-pressed={meta.liked} aria-label="Yoqdi"><Heart size={22} fill={meta.liked ? "currentColor" : "none"} /></button>
          {active && <CountDisplay value={totalLikes} label={native ? "Jami layklar" : "Jami YouTube va NewTube layklari"} />}
        </div>
        <div className="short-rail-action">
          <button className="rail-btn" onClick={() => onComments(v)} aria-label="Izohlar"><MessageCircle size={22} /></button>
          {active && <CountDisplay value={totalComments} label={native ? "Jami izohlar" : "Jami YouTube va NewTube izohlari"} />}
        </div>
        <OfflineSaveButton video={v} compact rail />
        <button className="rail-btn" onClick={() => setShareOpen(true)} aria-label="Ulashish"><Share2 size={22} /></button>
        <button className="rail-btn" onClick={onToggleMute} disabled={!active} aria-label={muted ? "Ovozni yoqish" : "Ovozni o'chirish"}>
          {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
        </button>
      </div>
      {active && shareOpen && <ShareDialog open url={window.location.origin + watchPath(v.id)} title={v.title} onClose={closeShare} />}
    </section>
  );
});

function YouTubeShorts() {
  const feed = useSmartFeed("shorts");
  return <ShortsFeed feed={feed} native={false} />;
}

export default function Shorts() {
  const [query] = useSearchParams();
  const native = query.get("mode") !== "youtube" &&
    (query.get("mode") === "native" || query.has("creator") || query.has("clip"));
  const creator = query.get("creator") || "";
  const clip = query.get("clip") || "";
  const feed = useSmartFeed("native-shorts", { enabled: native, topic: creator, pinned: clip });
  if (!native) return <YouTubeShorts />;
  if (clip && !feed.loading && !feed.error && !feed.items.some(({ id }) => id === clip)) {
    return <div className="nova-empty"><p>Bu Shorts hozir mavjud emas.</p><Link to="/shorts">Shorts tasmasiga qaytish</Link></div>;
  }
  return <ShortsFeed key={creator + clip} feed={feed} native />;
}

function ShortsFeed({ feed, native }) {
  const userId = useSelector((state) => state.auth.user?.id);
  const { items, next, loading, error, loadMore, reload, version: refreshKey } = feed;
  const [activeSelection, setActiveSelection] = useState({ key: "", index: 0 });
  const active = activeSelection.key === refreshKey ? activeSelection.index : 0;
  const [muted, setMuted] = useState(true);
  const [drawer, setDrawer] = useState(null);
  const [delta, setDelta] = useState({});
  const box = useRef(null);
  const nodes = useRef([]);
  const registerSlide = useCallback((index, element) => { nodes.current[index] = element; }, []);
  const playerRef = useRef(null);
  const mutedRef = useRef(true);
  const playback = useRef(new Map());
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
    const feed = box.current;
    const mobile = window.matchMedia("(max-width: 800px)");
    let start;
    function begin(event) {
      start = null;
      if (native || !mobile.matches || drawer || event.touches.length !== 1 ||
          !event.target.closest?.(".short-info, .short-rail")) return;
      const touch = event.touches[0];
      start = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
    }
    function end(event) {
      const point = start;
      start = null;
      if (!point) return;
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === point.id);
      if (!touch) return;
      const dy = touch.clientY - point.y;
      if (Math.abs(dy) < 44 || Math.abs(dy) < 1.5 * Math.abs(touch.clientX - point.x)) return;
      if ((dy > 0 && active === 0) || (dy < 0 && active >= items.length - 1)) return;
      if (event.cancelable) event.preventDefault();
      go(dy < 0 ? 1 : -1);
    }
    function cancel() { start = null; }
    feed.addEventListener("touchstart", begin, { passive: true });
    feed.addEventListener("touchend", end, { passive: false });
    feed.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      feed.removeEventListener("touchstart", begin);
      feed.removeEventListener("touchend", end);
      feed.removeEventListener("touchcancel", cancel);
    };
  }, [active, drawer, go, items.length, native]);

  useEffect(() => {
    const onKey = (e) => {
      if (drawer || document.body.classList.contains("share-dialog-open") ||
          e.target.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "ArrowDown") { e.preventDefault(); go(1); }
      if (e.key === "ArrowUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer, go]);

  const toggleMute = useCallback(() => {
    const player = playerRef.current;
    const nextMute = !(player ? player.isMuted() : mutedRef.current);
    if (nextMute) player?.mute();
    else player?.unMute();
    mutedRef.current = nextMute;
    setMuted(nextMute);
  }, []);

  return (
    <div className={native ? "shorts-viewport shorts-viewport-native" : "shorts-viewport shorts-viewport-youtube"}>
      <nav className="short-feed-tools" aria-label="Shorts boshqaruvi">
        <button className="rail-btn" type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Oldingi"><ChevronUp size={22} /></button>
        <button className="rail-btn" type="button" onClick={() => go(1)} disabled={active >= items.length - 1} aria-label="Keyingi"><ChevronDown size={22} /></button>
        <Link className="btn ghost shorts-desktop-mode" to={native ? "/shorts?mode=youtube" : "/shorts?mode=native"}>{native ? "YouTube" : "Mahalliy videolar"}</Link>
      </nav>
      <div className="shorts-feed" ref={box}>
      {error && <div className="notice error"><p>{error}</p><button className="btn ghost" onClick={next ? loadMore : reload}>Qayta urinish</button></div>}
      {!error && loading && items.length === 0 && <p className="muted shorts-msg">Shorts yuklanmoqda...</p>}
      {!loading && !error && items.length === 0 && <p className="muted shorts-msg">{native ? "Hozircha mahalliy Shorts yo‘q." : "Hozircha Shorts topilmadi."}</p>}

      {items.map((v, i) => (
        <Short
          key={`${refreshKey}-${v.id}`}
          v={v}
          native={native}
          index={i}
          registerSlide={registerSlide}
          active={i === active}
          nearby={Math.abs(i - active) <= 1}
          commentsOpen={i === active && Boolean(drawer)}
          muted={i !== active || muted}
          onToggleMute={i === active ? toggleMute : undefined}
          onComments={setDrawer}
          extraComments={delta[v.id]}
          playerRef={playerRef}
          mutedRef={mutedRef}
          playback={playback}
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
          {!native && <YouTubeComments videoId={drawer.id} />}
        </aside>
      )}
    </div>
  );
}
