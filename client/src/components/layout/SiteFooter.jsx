import { Link } from "react-router-dom";
import { Code2, MessageCircle, Send } from "lucide-react";
import BrandLogo from "../common/BrandLogo";

export default function SiteFooter({ className = "" }) {
  return (
    <footer className={`site-footer ${className}`.trim()}>
      <Link to="/" className="site-footer-brand" aria-label="NewTube AI bosh sahifa">
        <BrandLogo />
      </Link>
      <span className="site-footer-motto">Inson va sun’iy intellekt birligi <b aria-label="muhabbat">♥</b></span>
      <nav className="site-footer-links" aria-label="Yuridik ma'lumotlar">
        <Link to="/privacy">Maxfiylik siyosati</Link>
        <Link to="/terms">Foydalanish shartlari</Link>
        <span>Biz bilan bog‘lanish</span>
      </nav>
      <div className="site-footer-socials" aria-label="Ijtimoiy tarmoqlar">
        <a href="https://t.me/" aria-label="Telegram"><Send size={16} /></a>
        <a href="https://youtube.com/" aria-label="YouTube"><svg viewBox="0 0 20 16" width="18" height="16" aria-hidden="true"><path fill="currentColor" d="M19.6 2.5a2.5 2.5 0 0 0-1.8-1.8C16.2.3 10 .3 10 .3s-6.2 0-7.8.4A2.5 2.5 0 0 0 .4 2.5C0 4.1 0 8 0 8s0 3.9.4 5.5a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C20 11.9 20 8 20 8s0-3.9-.4-5.5ZM8 11V5l5 3-5 3Z"/></svg></a>
        <a href="https://discord.com/" aria-label="Discord"><MessageCircle size={16} /></a>
        <a href="https://github.com/" aria-label="GitHub"><Code2 size={16} /></a>
      </div>
    </footer>
  );
}
