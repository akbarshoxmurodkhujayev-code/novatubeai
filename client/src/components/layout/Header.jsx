import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { LogOut, Menu, RefreshCw, Search, Sparkles } from "lucide-react";
import { logoutUser } from "../../redux/slices/authSlice";
import Button from "../common/Button";
import BrandLogo from "../common/BrandLogo";

export default function Header({ onMenu }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const [q, setQ] = useState("");
  const [failedAvatar, setFailedAvatar] = useState("");

  useEffect(() => {
    const onRefreshShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLower?.() === "r") {
        event.preventDefault();
        window.location.reload();
      }
    };
    window.addEventListener("keydown", onRefreshShortcut);
    return () => window.removeEventListener("keydown", onRefreshShortcut);
  }, []);

  const avatarSrc = user?.avatar || "";

  const search = (e) => {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  const logout = async () => {
    const r = await dispatch(logoutUser());
    if (logoutUser.fulfilled.match(r)) navigate("/login");
  };

  return (
    <header className="nova-header">
      <Button variant="icon" className="icon-btn menu-btn" onClick={onMenu} aria-label="Yon menyuni ochish/yopish"><Menu size={19} /></Button>
      <Link to="/" className="logo">
        <BrandLogo />
      </Link>
      <form onSubmit={search} className="search" role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Videolarni qidiring" aria-label="Qidiruv" />
        <Button type="submit" variant="icon" aria-label="Qidirish"><Search size={18} /></Button>
      </form>
      <div className="nova-user">
        <Button variant="icon" className="icon-btn" onClick={() => window.location.reload()} aria-label="Saytni yangilash" title="Saytni yangilash"><RefreshCw size={18} /></Button>
        <Link className="header-ai-link" to="/ai" title="AI yordamchi" aria-label="AI yordamchi">
          <Sparkles size={17} />
          <span>AI</span>
        </Link>
        <Link className="header-profile-link" to="/profile" aria-label="Profil">
        {avatarSrc && failedAvatar !== avatarSrc
          ? <img className="avatar" src={avatarSrc} alt="" title={user?.name} onError={() => setFailedAvatar(avatarSrc)} />
          : <span className="avatar" title={user?.email}>{user?.name?.[0]?.toUpperCase()}</span>}
        </Link>
        <Button variant="icon" className="icon-btn" onClick={logout} aria-label="Chiqish" title="Chiqish"><LogOut size={18} /></Button>
      </div>
    </header>
  );
}
