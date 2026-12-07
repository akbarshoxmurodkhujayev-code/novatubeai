import { Link } from "react-router-dom";
import { fmtDuration, timeAgo } from "../../utils/format";
import ChannelAvatar from "./ChannelAvatar";

export default function VideoCard({ v, compact, priority = false }) {
  const mediumThumb = v.thumb?.replace(/\/(?:default|mqdefault|sddefault|hqdefault|maxresdefault)\.(jpg|webp)(\?.*)?$/i, "/mqdefault.jpg$2");
  const thumbnailSrcSet = mediumThumb && mediumThumb !== v.thumb
    ? `${mediumThumb} 320w, ${v.thumb} 480w`
    : undefined;

  return (
    <article className={`video-card ${compact ? "compact" : ""}`}>
      <Link to={`/watch/${v.id}`} className="thumb" aria-label={v.title}>
        <img
          src={v.thumb}
          srcSet={thumbnailSrcSet}
          sizes="(max-width: 720px) 100vw, (max-width: 1200px) 50vw, 33vw"
          width="480"
          height="360"
          alt=""
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
        />
        {v.duration > 0 && <span className="badge">{fmtDuration(v.duration)}</span>}
      </Link>
      <div className="meta">
        {!compact && (
          <Link to={`/channel/${v.channelId}`} tabIndex={-1} aria-label={`${v.channelTitle} kanali`}>
            <ChannelAvatar name={v.channelTitle} src={v.channelAvatar} />
          </Link>
        )}
        <div className="info">
          <h3><Link to={`/watch/${v.id}`}>{v.title}</Link></h3>
          <Link to={`/channel/${v.channelId}`} className="ch">{v.channelTitle}</Link>
          <p>{timeAgo(v.publishedAt)}</p>
        </div>
      </div>
    </article>
  );
}
