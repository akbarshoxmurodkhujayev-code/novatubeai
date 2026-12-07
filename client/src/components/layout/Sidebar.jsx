import { NavLink } from "react-router-dom";
import { useSelector } from "react-redux";
import { Compass, History, Sparkles, Shield, User, Users, Zap } from "lucide-react";
import ChannelAvatar from "../video/ChannelAvatar";

const links = [
  ["/", "Bosh sahifa", Compass],
  ["/shorts", "Shorts", Zap],
  ["/subscriptions", "Obunalar", Users],
  ["/library", "Kutubxona", History],
  ["/ai", "AI yordamchi", Sparkles],
  ["/profile", "Profil", User]
];

const cls = ({ isActive }) => (isActive ? "active" : "");

export default function Sidebar() {
  const { user } = useSelector((s) => s.auth);
  const subs = useSelector((s) => s.subs.items);

  return (
    <aside className="nova-sidebar">
      <nav>
        {links.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === "/"} className={cls}><Icon size={20} /><span>{label}</span></NavLink>
        ))}
        {user?.role === "admin" && <NavLink to="/admin" className={cls}><Shield size={20} /><span>Admin</span></NavLink>}
      </nav>
      {subs.length > 0 && (
        <div className="side-subs">
          <h4>Obunalar</h4>
          {subs.slice(0, 8).map((s) => (
            <NavLink key={s.channelId} to={`/channel/${s.channelId}`} className={cls}>
              <ChannelAvatar name={s.channelTitle} src={s.channelAvatar} />
              <span>{s.channelTitle || "Kanal"}</span>
            </NavLink>
          ))}
        </div>
      )}
    </aside>
  );
}
