import { Link } from "react-router-dom";
import {
  ArrowRight, Clapperboard, Globe2, Menu, Moon, Play,
  Search, Sparkles, Star, Users, Video
} from "lucide-react";
import BrandLogo from "../common/BrandLogo";

function AuthIllustration() {
  return (
    <div className="auth-illustration" id="nt-visual" role="img" aria-label="Tomoshabin AI yordamida videolar olamini kashf etmoqda">
      <div className="auth-illustration-glow" />
      <div className="screen-wall">
        <div className="screen screen-one"><span className="screen-art screen-art-landscape" /><i><Play size={12} fill="currentColor" /></i></div>
        <div className="screen screen-two"><span className="screen-art screen-art-city" /><i><Play size={12} fill="currentColor" /></i></div>
        <div className="screen screen-three"><span className="screen-art screen-art-person" /><i><Play size={12} fill="currentColor" /></i></div>
        <div className="screen screen-four"><span className="screen-art screen-art-game" /><i><Play size={12} fill="currentColor" /></i></div>
        <div className="screen screen-five"><span className="screen-art screen-art-ocean" /><i><Play size={12} fill="currentColor" /></i></div>
        <div className="ai-orb"><Sparkles size={24} /><b>AI</b></div>
        <div className="crown" aria-hidden="true">♛</div>
      </div>
      <svg className="hooded-viewer" viewBox="0 0 340 350" aria-hidden="true">
        <defs>
          <linearGradient id="hood-gradient" x1="60" y1="70" x2="280" y2="330" gradientUnits="userSpaceOnUse">
            <stop stopColor="#282037" /><stop offset=".42" stopColor="#111019" /><stop offset="1" stopColor="#05050a" />
          </linearGradient>
          <linearGradient id="hood-edge" x1="70" y1="130" x2="285" y2="282" gradientUnits="userSpaceOnUse">
            <stop stopColor="#a855f7" stopOpacity=".82" /><stop offset="1" stopColor="#d946ef" stopOpacity=".06" />
          </linearGradient>
          <filter id="viewer-glow" x="-50%" y="-40%" width="200%" height="180%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <ellipse cx="176" cy="320" rx="150" ry="15" fill="#9d20ff" opacity=".35" filter="url(#viewer-glow)" />
        <path d="M66 331c5-53 24-95 61-117l-12-34 34-28h48l36 29-11 34c41 21 61 63 67 116H66Z" fill="url(#hood-gradient)" stroke="url(#hood-edge)" strokeWidth="2" />
        <path d="M115 189c9 39 34 61 60 63 27-2 51-25 62-64l-12-19-31-16h-49l-28 17-2 19Z" fill="#080810" stroke="#38234d" strokeWidth="2" />
        <path d="M122 171c3-51 26-79 54-79s51 28 54 79c-10 18-27 30-54 32-27-2-44-14-54-32Z" fill="#101019" stroke="#52306e" strokeWidth="2" />
        <path d="M121 144c-18 2-23 23-8 39 5 6 10 8 15 8m101-47c18 2 23 23 8 39-5 6-10 8-15 8" fill="none" stroke="#aa68f4" strokeWidth="7" strokeLinecap="round" />
        <path d="M141 110c11-18 22-26 35-26s24 8 35 26" fill="none" stroke="#d4b8ff" strokeOpacity=".4" strokeWidth="3" />
        <path d="m160 265 16 15 16-15-16-11-16 11Z" fill="#a855f7" opacity=".85" />
        <path d="m167 263 9 5 9-5v12l-9 5-9-5v-12Z" fill="#170c24" />
      </svg>
      <div className="auth-quote">“NewTube AI — siz orzu qilgan<br /> video dunyosi!”<i /></div>
    </div>
  );
}

function AuthHeader() {
  return (
    <header className="auth-topbar">
      <span className="auth-menu-mark" aria-hidden="true"><Menu size={20} /></span>
      <Link to="/login" aria-label="NewTube AI bosh sahifa"><BrandLogo /></Link>
      <div className="auth-search-mock" aria-label="Videolarni qidirish">
        <span>Videolarni qidirish...</span><Search size={18} />
      </div>
      <span className="auth-theme-mark" aria-hidden="true"><Moon size={18} /></span>
      <nav className="auth-top-actions" aria-label="Hisob">
        <Link className="auth-top-login" to="/login">Kirish</Link>
        <Link className="auth-top-register" to="/register">Ro‘yxatdan o‘tish</Link>
      </nav>
    </header>
  );
}

function AuthShowcase() {
  const features = [
    [Play, "AI tavsiyalar", "Siz uchun eng yaxshi kontent"],
    [Sparkles, "Smart qidiruv", "Istalgan narsani toping"],
    [Clapperboard, "Shorts", "Qisqa va qiziqarli videolar"],
    [Globe2, "Ko‘p tilli", "O‘zbek, Rus, Ingliz tillari"]
  ];

  return (
    <section className="auth-showcase">
      <div className="auth-showcase-copy">
        <div className="auth-badge"><span />AI bilan yanada aqlli platforma</div>
        <h1>Cheksiz video,<br /><em>cheksiz imkoniyat!</em></h1>
        <p className="auth-showcase-intro">NewTube AI — bu oddiy video platformasi emas,<br className="auth-desktop-break" /> bu sizning shaxsiy AI yordamchingiz!<i /></p>
        <div className="auth-feature-list">
          {features.map(([Icon, title, caption]) => (
            <div className="auth-feature" key={title}>
              <span className="auth-feature-icon"><Icon size={20} /></span>
              <span><b>{title}</b><small>{caption}</small></span>
            </div>
          ))}
        </div>
        <div className="auth-showcase-actions">
          <Link className="auth-start-button" to="/register"><span><Play size={15} fill="currentColor" /></span>Platformani boshlash <ArrowRight size={17} /></Link>
          <a className="auth-about-link" href="#nt-visual"><span><Play size={15} fill="currentColor" /></span>Video haqida</a>
        </div>
        <div className="auth-stats">
          <div><Users size={20} /><span><b>10M+</b><small>Foydalanuvchilar</small></span></div>
          <div><Video size={20} /><span><b>1B+</b><small>Video</small></span></div>
          <div><Star size={20} /><span><b>4.9</b><small>Reyting</small></span></div>
        </div>
      </div>
      <AuthIllustration />
    </section>
  );
}

export default function AuthExperience({ children }) {
  return (
    <main className="auth-experience">
      <AuthHeader />
      <div className="auth-experience-main">
        <AuthShowcase />
        <div className="auth-form-column">{children}</div>
      </div>
    </main>
  );
}
