import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown, ChevronUp, Heart, MessageCircle, Share2, Volume2, VolumeX, X } from "lucide-react";
import { useSelector } from "react-redux";
import useYT from "../../hooks/useYT";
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
  `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&rel=0&playsinline=1&modestbranding=1&enablejsapi=1`;

function Short({ v, active, muted, onToggleMute, onComments, extraComments, setRef, iframeRef, onLoad }) {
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
    <section className="short" ref={setRef} data-id={v.id}>
      <div className="short-stage">
        {active
          ? <iframe ref={iframeRef} src={src(v.id)} title={v.title} onLoad={onLoad} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
          : <img src={v.thumb} alt="" loading="lazy" />}
        <div className="short-info">
          <div className="row">
            <ChannelAvatar name={v.channelTitle} src={v.channelAvatar} />
            <b title={v.channelTitle}>
              {v.channelTitle.length > 18 ? `${v.channelTitle.slice(0, 18).trim()}…` : v.channelTitle}
            </b>
            <SubscribeButton channelId={v.channelId} channelTitle={v.channelTitle} channelAvatar={v.channelAvatar} small />
          </div>
          <p>{v.title}</p>
          <div className="short-youtube-stats">
            {youtubeStats?.views !== null && youtubeStats?.views !== undefined && <span><CountDisplay value={youtubeStats.views} label="YouTube ko'rishlari" /> ko'rish</span>}
          </div>
        </div>
      </div>

      <div className="short-rail">
        <button className={`rail-btn ${meta.liked ? "on" : ""}`} onClick={toggleLike} disabled={!active || liking} aria-pressed={meta.liked} aria-label="Yoqdi"><Heart size={22} fill={meta.liked ? "currentColor" : "none"} /></button>
        <span>{active && <CountDisplay value={totalLikes} label="Jami YouTube va NewTube layklari" />}</span>
        {active && socialError && <span className="short-action-error" role="alert">{socialError}</span>}
        <button className="rail-btn" onClick={() => onComments(v)} aria-label="Izohlar"><MessageCircle size={22} /></button>
        <span>{active && <CountDisplay value={totalComments} label="Jami YouTube va NewTube izohlari" />}</span>
        <button className="rail-btn" onClick={() => setShareOpen(true)} aria-label="Ulashish"><Share2 size={22} /></button>
        <span />
        <OfflineSaveButton video={v} compact rail />
        <span />
        <button className="rail-btn" onClick={onToggleMute} aria-label={muted ? "Ovozni yoqish" : "Ovozni o'chirish"}>
          {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
        </button>
      </div>
      {shareOpen && <ShareDialog open url={`${window.location.origin}/watch/${v.id}`} title={v.title} onClose={closeShare} />}
    </section>
  );
}

const makeRefreshKey = () => {
  if (globalThis.crypto?.randomUUID) return `${Date.now()}-${globalThis.crypto.randomUUID()}`;
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export default function Shorts() {
  const userId = useSelector((state) => state.auth.user?.id);
  const location = useLocation();
  const [refreshNonce, setRefreshNonce] = useState(() => makeRefreshKey());
  const refreshKey = `${location.key}-${refreshNonce}`;
  const feed = useYT("/yt/shorts", { refresh: refreshKey, refreshSeed: refreshKey });
  const { items, next, loading, error, loadMore } = feed;
  const [activeSelection, setActiveSelection] = useState({ key: "", index: 0 });
  const active = activeSelection.key === refreshKey ? activeSelection.index : 0;
  const [muted, setMuted] = useState(true);
  const [drawer, setDrawer] = useState(null);
  const [delta, setDelta] = useState({});
  const box = useRef(null);
  const nodes = useRef([]);
  const frame = useRef(null);
  const activeVideo = items[active];

  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [refreshKey]);

  useEffect(() => {
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") setRefreshNonce(makeRefreshKey());
    };
    const onPageShow = (event) => {
      if (event.persisted) setRefreshNonce(makeRefreshKey());
    };

    window.addEventListener("focus", refreshOnReturn);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      window.removeEventListener("focus", refreshOnReturn);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, []);

  useEffect(() => {
    if (activeVideo) recordWatchedVideo(activeVideo, userId);
  }, [activeVideo, userId]);

  useEffect(() => {
    if (next && !loading && !error && items.length === 0) loadMore();
  }, [error, items.length, loadMore, loading, next]);

  useEffect(() => {
    const scrollBox = box.current;
    if (!scrollBox || !items.length) return;
    const onScroll = () => {
      const boxCenter = scrollBox.getBoundingClientRect().top + scrollBox.clientHeight / 2;
      let closestIndex = 0;
      let closestDistance = Infinity;
      nodes.current.forEach((node, index) => {
        if (!node) return;
        const rect = node.getBoundingClientRect();
        const distance = Math.abs(rect.top + rect.height / 2 - boxCenter);
        if (distance < closestDistance) {
          closestDistance = distance;
          closestIndex = index;
        }
      });
      setActiveSelection({ key: refreshKey, index: closestIndex });
      if (next && !loading && !error && closestIndex >= items.length - 3) loadMore();
    };
    scrollBox.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => scrollBox.removeEventListener("scroll", onScroll);
  }, [error, items.length, loadMore, loading, next, refreshKey]);

  const go = useCallback((d) => {
    const i = Math.min(items.length - 1, Math.max(0, active + d));
    nodes.current[i]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [active, items.length]);

  useEffect(() => {
    const onKey = (e) => {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key === "ArrowDown") { e.preventDefault(); go(1); }
      if (e.key === "ArrowUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const command = (func) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "https://www.youtube.com");

  const toggleMute = () => {
    command(muted ? "unMute" : "mute");
    setMuted(!muted);
  };

  // Yangi short yuklanganda tanlangan ovoz holatini qo'llaymiz
  const onLoad = () => { if (!muted) setTimeout(() => command("unMute"), 600); };

  return (
    <div className="shorts-feed" ref={box}>
      {error && <div className="notice error"><p>{error}</p><button className="btn ghost" onClick={() => window.location.reload()}>Qayta urinish</button></div>}
      {!error && loading && items.length === 0 && <p className="muted shorts-msg">Shorts yuklanmoqda...</p>}
      {!loading && !error && items.length === 0 && <p className="muted shorts-msg">Hozircha shorts topilmadi.</p>}
      {loading && items.length > 0 && <p className="muted shorts-loading">Keyingi Shorts yuklanmoqda...</p>}

      {items.map((v, i) => (
        <Short
          key={`${refreshKey}-${v.id}`}
          v={v}
          active={i === active}
          muted={muted}
          onToggleMute={toggleMute}
          onComments={setDrawer}
          extraComments={delta[v.id]}
          setRef={(el) => { nodes.current[i] = el; if (el) el.dataset.i = i; }}
          iframeRef={frame}
          onLoad={onLoad}
        />
      ))}
      {next && !loading && (
        <div className="shorts-more">
          <button className="btn ghost" onClick={loadMore}>Yana Shorts yuklash</button>
        </div>
      )}

      {items.length > 0 && (
        <div className="short-nav">
          <button className="rail-btn" onClick={() => go(-1)} disabled={active === 0} aria-label="Oldingi"><ChevronUp size={22} /></button>
          <button className="rail-btn" onClick={() => go(1)} disabled={active >= items.length - 1} aria-label="Keyingi"><ChevronDown size={22} /></button>
        </div>
      )}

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
