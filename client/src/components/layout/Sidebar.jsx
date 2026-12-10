import { NavLink } from "react-router-dom";
import { useSelector } from "react-redux";
import { Compass, History, Sparkles, Shield, User, Users, Zap } from "lucide-react";
import ChannelAvatar from "../video/ChannelAvatar";
import { channelPath } from "../../utils/shortPaths";

const links = [
  ["/", "Bosh sahifa", "Asosiy", Compass],
  ["/shorts", "Shorts", "Shorts", Zap],
  ["/subscriptions", "Obunalar", "Obunalar", Users],
  ["/library", "Kutubxona", "Kutubxona", History],
  ["/ai", "AI yordamchi", "AI", Sparkles],
  ["/profile", "Profil", "Profil", User]
];

const cls = ({ isActive }) => (isActive ? "active" : "");

export default function Sidebar() {
  const { user } = useSelector((s) => s.auth);
  const subs = useSelector((s) => s.subs.items);

  return (
    <aside className="nova-sidebar">
      <nav>
        {links.map(([to, label, mobileLabel, Icon]) => (
          <NavLink key={to} to={to} end={to === "/"} className={cls} aria-label={label}>
            <Icon size={20} aria-hidden="true" />
            <span className="nav-label-desktop">{label}</span>
            <span className="nav-label-mobile">{mobileLabel}</span>
          </NavLink>
        ))}
        {user?.role === "admin" && <NavLink to="/admin" className={(state) => `nav-admin ${cls(state)}`}><Shield size={20} /><span>Admin</span></NavLink>}
      </nav>
      {subs.length > 0 && (
        <div className="side-subs">
          <h4>Obunalar</h4>
          {subs.slice(0, 8).map((s) => (
            <NavLink key={s.channelId} to={channelPath(s.channelId)} className={cls}>
              <ChannelAvatar name={s.channelTitle} src={s.channelAvatar} />
              <span>{s.channelTitle || "Kanal"}</span>
            </NavLink>
          ))}
        </div>
      )}
    </aside>
  );
}
