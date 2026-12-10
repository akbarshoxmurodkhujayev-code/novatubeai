import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import SubscribeButton from "../../components/video/SubscribeButton";
import ChannelAvatar from "../../components/video/ChannelAvatar";
import { channelPath } from "../../utils/shortPaths";

export default function Subscriptions() {
  const subs = useSelector((s) => s.subs.items);
  return (
    <>
      <h2 className="title">Obunalar</h2>
      {subs.length === 0 && <div className="nova-empty"><p>Hali hech kimga obuna bo'lmagansiz. Video ostidagi "Obuna bo'lish" tugmasini bosing.</p></div>}
      <div className="channel-grid">
        {subs.map((s) => (
          <div className="channel-card" key={s.channelId}>
            <Link to={channelPath(s.channelId)} aria-label={`${s.channelTitle} kanali`}>
              <ChannelAvatar name={s.channelTitle} src={s.channelAvatar} className="huge" />
            </Link>
            <Link to={channelPath(s.channelId)} className="ch-name">{s.channelTitle || "Kanal"}</Link>
            <SubscribeButton channelId={s.channelId} channelTitle={s.channelTitle} channelAvatar={s.channelAvatar} small />
          </div>
        ))}
      </div>
    </>
  );
}
