import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { LogOut, Menu, Search, Sparkles, X } from "lucide-react";
import { logoutUser } from "../../redux/slices/authSlice";
import Button from "../common/Button";
import BrandLogo from "../common/BrandLogo";

function ShortsHeader({ onSearch }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const restoreFocus = useRef(false);
  function closeSearch() {
    restoreFocus.current = true;
    setOpen(false);
  }
  function bindSearchButton(button) {
    if (button && restoreFocus.current) {
      restoreFocus.current = false;
      button.focus();
    }
  }
  return (
    <header className="shorts-mobile-header">
      {open ? (
        <form role="search" onSubmit={(event) => { event.preventDefault(); onSearch(query); }} onKeyDown={(event) => { if (event.key === "Escape") closeSearch(); }}>
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Videolarni qidiring" aria-label="Qidiruv" />
          <button type="submit" aria-label="Qidirish"><Search size={20} /></button>
          <button type="button" onClick={closeSearch} aria-label="Qidiruvni yopish"><X size={20} /></button>
        </form>
      ) : (
        <>
          <Link to="/" className="shorts-mobile-brand" aria-label="NovaTube AI, asosiy sahifa"><BrandLogo compact /></Link>
          <h1>Shorts</h1>
          <Link className="short-mode-youtube" to="/shorts?mode=youtube">YouTube</Link>
          <button ref={bindSearchButton} type="button" aria-label="Qidiruvni ochish" onClick={() => setOpen(true)}><Search size={21} /></button>
        </>
      )}
    </header>
  );
}

export default function Header({ onMenu, shorts }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const [q, setQ] = useState("");
  const [failedAvatar, setFailedAvatar] = useState("");

  const avatarSrc = user?.avatar || "";

  const openResults = (query) => {
    if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };
  const search = (event) => {
    event.preventDefault();
    openResults(q);
  };

  const logout = async () => {
    const r = await dispatch(logoutUser());
    if (logoutUser.fulfilled.match(r)) navigate("/login");
  };

  return (
    <>
      {shorts && <ShortsHeader onSearch={openResults} />}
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
    </>
  );
}
