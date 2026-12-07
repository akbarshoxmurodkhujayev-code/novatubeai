import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import useYT from "../../hooks/useYT";
import VideoGrid from "../../components/video/VideoGrid";
import SubscribeButton from "../../components/video/SubscribeButton";
import ChannelAvatar from "../../components/video/ChannelAvatar";
import useYTStats from "../../hooks/useYTStats";
import CountDisplay from "../../components/video/CountDisplay";

export default function Channel() {
  const { id } = useParams();
  const feed = useYT(`/yt/channel/${id}`);
  const { stats: channelStats, error: statsError } = useYTStats(`/yt/channel/${id}/stats`, true);
  const saved = useSelector((s) => s.subs.items.find((x) => x.channelId === id));
  const title = channelStats?.title || feed.items[0]?.channelTitle || saved?.channelTitle || "Kanal";
  const avatar = channelStats?.avatar || feed.items[0]?.channelAvatar || saved?.channelAvatar || "";

  return (
    <>
      <div className="channel-head">
        <ChannelAvatar name={title} src={avatar} className="huge" />
        <div>
          <h2>{title}</h2>
          <SubscribeButton channelId={id} channelTitle={title} channelAvatar={avatar} />
          {channelStats && (
            <p className="channel-stats" aria-label="YouTube kanal statistikasi">
              <span>{channelStats.subscriberCountHidden
                ? "Obunachilar yashirilgan"
                : <><CountDisplay value={channelStats.subscribers} label="Obunachilar" /> obunachi</>}</span>
              <span><CountDisplay value={channelStats.videos} label="Videolar" /> video</span>
              <span><CountDisplay value={channelStats.views} label="Kanal ko'rishlari" /> ko'rish</span>
            </p>
          )}
          {statsError && <p className="muted stats-error">{statsError}</p>}
        </div>
      </div>
      <VideoGrid items={feed.items} loading={feed.loading} error={feed.error} next={feed.next} onMore={feed.loadMore} onRetry={feed.reload} empty="Bu kanalda video topilmadi." />
    </>
  );
}
