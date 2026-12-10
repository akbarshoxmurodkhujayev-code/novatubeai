import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Share2, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import api from "../../api/api";
import useYT from "../../hooks/useYT";
import useVideoMeta from "../../hooks/useVideoMeta";
import { combineCounts, timeAgo } from "../../utils/format";
import SubscribeButton from "../../components/video/SubscribeButton";
import Comments from "../../components/video/Comments";
import YouTubeComments from "../../components/video/YouTubeComments";
import ShareDialog from "../../components/video/ShareDialog";
import OfflineSaveButton from "../../components/video/OfflineSaveButton";
import DownloadButton from "../../components/video/DownloadButton";
import VideoCard from "../../components/video/VideoCard";
import ChannelAvatar from "../../components/video/ChannelAvatar";
import CountDisplay from "../../components/video/CountDisplay";
import useYTStats from "../../hooks/useYTStats";
import { recordWatchedVideo } from "../../utils/watchHistory";

const ChatBox = lazy(() => import("../../components/ai/ChatBox"));

export default function Watch() {
  const { id } = useParams();
  return <WatchVideo key={id} id={id} />;
}

function WatchVideo({ id }) {
  const userId = useSelector((state) => state.auth.user?.id);
  const [video, setVideo] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { meta, toggleLike, toggleDislike, bumpComments, error: socialError, liking } = useVideoMeta(id);
  const { stats: youtubeStats, error: statsError } = useYTStats(
    `/yt/video/${id}/stats`,
    Boolean(video),
    video ? { views: video.views, likes: video.likes, comments: video.comments } : null,
    true
  );
  const totalLikes = combineCounts(youtubeStats?.likes ?? video?.likes, meta.likes);
  const totalComments = combineCounts(youtubeStats?.comments ?? video?.comments, meta.comments);
  const related = useYT(`/yt/channel/${video?.channelId}`, {}, Boolean(video?.channelId));

  useEffect(() => {
    window.scrollTo({ top: 0 });
    const controller = new AbortController();
    api.get(`/yt/video/${id}`, { signal: controller.signal })
      .then((r) => {
        if (controller.signal.aborted) return;
        setVideo(r.data.video);
        recordWatchedVideo(r.data.video, userId, controller.signal);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.response?.data?.message || "Video ma'lumotini yuklab bo'lmadi");
      });
    return () => controller.abort();
  }, [id, userId]);

  useEffect(() => {
    if (video) document.title = `${video.title} | NewTube AI`;
    return () => { document.title = "NewTube AI"; };
  }, [video]);

  return (
    <div className="watch">
      <div className="watch-main">
        <div className="player">
          <iframe
            key={id}
            src={`https://www.youtube.com/embed/${id}?autoplay=1&rel=0`}
            title={video?.title || "Video"}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>

        {error && <div className="notice error"><p>{error}</p></div>}
        {!video && !error && <div className="line skeleton-line" />}

        {video && (
          <>
            <h1 className="watch-title">{video.title}</h1>
            <div className="watch-bar">
              <div className="channel-row">
                <Link to={`/channel/${video.channelId}`} aria-label={`${video.channelTitle} kanali`}>
                  <ChannelAvatar name={video.channelTitle} src={video.channelAvatar} className="big" />
                </Link>
                <Link to={`/channel/${video.channelId}`} className="ch-name">{video.channelTitle}</Link>
                <SubscribeButton channelId={video.channelId} channelTitle={video.channelTitle} channelAvatar={video.channelAvatar} />
              </div>
              <div className="actions-row">
                <div className="like-action">
                  <button
                    className={`reaction-button ${meta.liked ? "on" : ""}`}
                    onClick={toggleLike}
                    disabled={liking}
                    aria-pressed={meta.liked}
                    aria-label="NewTube'da yoqdi"
                    title="Yoqdi"
                  >
                    <ThumbsUp size={19} fill={meta.liked ? "currentColor" : "none"} />
                  </button>
                  <CountDisplay value={totalLikes} label="Jami YouTube va NewTube layklari" />
                  <button
                    className={`reaction-button reaction-dislike ${meta.disliked ? "on" : ""}`}
                    onClick={toggleDislike}
                    disabled={liking}
                    aria-pressed={meta.disliked}
                    aria-label="NewTube'da yoqmadi"
                    title={`Yoqmadi${meta.dislikes ? ` (${meta.dislikes})` : ""}`}
                  >
                    <ThumbsDown size={19} fill={meta.disliked ? "currentColor" : "none"} />
                  </button>
                </div>
                <div className="share-wrap">
                  <button className="pill" onClick={() => setShareOpen(true)} aria-expanded={shareOpen} aria-label="Ulashish"><Share2 size={18} /> <span>Ulashish</span></button>
                </div>
                <DownloadButton video={video} />
                <OfflineSaveButton video={video} />
                <button className={`pill ai ${showAI ? "on" : ""}`} onClick={() => setShowAI((v) => !v)}><Sparkles size={18} /> AI'dan so'rash</button>
              </div>
            </div>
            {socialError && <p className="action-error" role="alert">{socialError}</p>}
            {shareOpen && (
              <ShareDialog
                open
                url={`${window.location.origin}/watch/${id}`}
                title={video.title}
                onClose={() => setShareOpen(false)}
              />
            )}

            {showAI && (
              <div className="panel ai-panel">
                <Suspense fallback={<p role="status">AI yordamchi yuklanmoqda…</p>}>
                  <ChatBox
                    videoId={id}
                    placeholder="Shu video haqida so'rang..."
                    suggestions={["Bu video nima haqida?", "Qisqacha xulosa ber", "Shunga o'xshash nimalarni ko'rsam bo'ladi?"]}
                  />
                </Suspense>
              </div>
            )}

            <div className={`desc ${open ? "open" : ""}`} onClick={() => setOpen(true)}>
              <b><CountDisplay value={youtubeStats?.views ?? video.views} label="YouTube ko'rishlari" /> ko'rish · {timeAgo(video.publishedAt)}</b>
              <p>{video.description || "Tavsif yo'q."}</p>
              {!open && <span className="more-link">Ko'proq</span>}
            </div>
            {statsError && <p className="stats-error">{statsError}</p>}
          </>
        )}

        <h3 className="section-title">
          Izohlar
          <span className="watch-newtube-comments">
            <CountDisplay value={totalComments} label="Jami YouTube va NewTube izohlari" />
          </span>
        </h3>
        <Comments videoId={id} onChange={bumpComments} />
        <YouTubeComments videoId={id} />
      </div>

      <aside className="related">
        <h3 className="section-title">Kanalning boshqa videolari</h3>
        {related.items.filter((v) => v.id !== id).map((v) => <VideoCard key={v.id} v={v} compact />)}
        {video && related.loading && <p className="muted">Yuklanmoqda...</p>}
        {related.error && (
          <div className="notice error">
            <p>{related.error}</p>
            <button className="btn ghost" onClick={related.reload}>Qayta urinish</button>
          </div>
        )}
        {video && !related.loading && !related.error && !related.items.some((v) => v.id !== id) &&
          <p className="muted">Kanalda boshqa video topilmadi.</p>}
      </aside>
    </div>
  );
}
