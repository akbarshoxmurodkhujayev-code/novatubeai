import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { ChevronRight, Sparkles, Zap } from "lucide-react";
import useYT from "../../hooks/useYT";
import VideoGrid from "../../components/video/VideoGrid";
import Button from "../../components/common/Button";

const chips = [
  { label: "Hammasi" }, { label: "Musiqa", q: "musiqa" }, { label: "O'yinlar", q: "gaming o'yin" },
  { label: "Sport", q: "sport" }, { label: "Texnologiya", q: "texnologiya yangiliklari" },
  { label: "Ta'lim", q: "ta'lim darslik" }, { label: "Kino", q: "kino treyler" }, { label: "Sayohat", q: "sayohat vlog" }
];

export default function Home() {
  const { user } = useSelector((s) => s.auth);
  const navigate = useNavigate();
  const [cat, setCat] = useState(chips[0]);
  const [ask, setAsk] = useState("");
  const [shortsVisible, setShortsVisible] = useState(() => typeof IntersectionObserver === "undefined");
  const pullStart = useRef(0);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(false);
  const shortsSectionRef = useRef(null);
  const feed = useYT(cat.q ? "/yt/search" : "/yt/trending", cat.q ? { q: cat.q } : {});
  const shortsFeed = useYT("/yt/shorts", { limit: 8 }, shortsVisible);
  const reloadFeed = feed.reload;

  useEffect(() => {
    const section = shortsSectionRef.current;
    if (!section || shortsVisible) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setShortsVisible(true);
      observer.disconnect();
    }, { rootMargin: "300px 0px" });
    observer.observe(section);
    return () => observer.disconnect();
  }, [feed.items.length, shortsVisible]);

  useEffect(() => {
    const onTouchStart = (event) => {
      if (window.scrollY <= 0) pullStart.current = event.touches[0].clientY;
    };
    const onTouchMove = (event) => {
      if (!pullStart.current || window.scrollY > 0 || refreshingRef.current) return;
      const distance = Math.max(0, Math.min(90, event.touches[0].clientY - pullStart.current));
      pullDistanceRef.current = distance;
    };
    const onTouchEnd = () => {
      if (pullStart.current && pullDistanceRef.current >= 70 && !refreshingRef.current) {
        refreshingRef.current = true;
        reloadFeed();
        window.setTimeout(() => {
          refreshingRef.current = false;
          pullDistanceRef.current = 0;
        }, 900);
      }
      pullStart.current = 0;
      pullDistanceRef.current = 0;
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [reloadFeed]);

  const submit = (e) => {
    e.preventDefault();
    if (ask.trim()) navigate(`/ai?q=${encodeURIComponent(ask.trim())}`);
  };

  const shortsSection = (
    <section ref={shortsSectionRef} className="home-shorts-section home-shorts-in-feed">
      <div className="home-shorts-heading">
        <Link to="/shorts" className="home-shorts-title"><Zap size={18} fill="currentColor" /><b>Shorts</b></Link>
        <Link to="/shorts" className="home-shorts-more" aria-label="Barcha Shorts videolarini ochish">Ko‘proq <ChevronRight size={16} /></Link>
      </div>
      <div className="home-shorts-grid">
        {shortsFeed.items.slice(0, 8).map((short) => (
          <Link key={short.id} to={`/watch/${short.id}`} className="home-short-card" aria-label={short.title}>
            <div className="home-short-thumb">
              <img src={short.thumb} alt="" loading="lazy" decoding="async" />
              <span className="home-short-play">▶</span>
            </div>
            <h3>{short.title}</h3>
            <p>{short.views ? `${short.views.toLocaleString("ru-RU")} ko'rish` : "Shorts"}</p>
          </Link>
        ))}
      </div>
    </section>
  );

  return (
    <>
      <section className="hero">
        <div>
          <p className="hero-kicker"><span className="hero-kicker-dot" /> NEWTUBE AI / VIDEO DISCOVERY</p>
          <h1>Videoni tomosha qiling.<br /><em>Yangi g‘oyalarni kashf eting.</em></h1>
          <p className="hero-description">Salom, {user?.name}. Sevimli videolaringiz va aqlli yordamchi — bitta qoramtir, sokin makonda.</p>
          <form onSubmit={submit} className="hero-ask">
            <Sparkles size={18} />
            <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="AI’dan video yoki mavzu haqida so‘rang..." aria-label="AIga savol" />
            <Button type="submit" variant="primary" className="btn"><Sparkles size={15} /><span>AI’dan so‘rash</span></Button>
          </form>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-orbit hero-orbit-one" />
          <div className="hero-orbit hero-orbit-two" />
          <div className="hero-core"><span className="hero-core-mark">N</span></div>
          <div className="hero-satellite hero-satellite-one">▶</div>
          <div className="hero-satellite hero-satellite-two"><Sparkles size={17} /></div>
          <div className="hero-visual-caption"><i /> DISCOVER SOMETHING NEW</div>
        </div>
      </section>

      <div className="chips">
        {chips.map((c) => (
          <Button key={c.label} variant="filter" className={c.label === cat.label ? "on" : ""} onClick={() => setCat(c)}>{c.label}</Button>
        ))}
      </div>

      <VideoGrid
        items={feed.items}
        loading={feed.loading}
        error={feed.error}
        next={feed.next}
        onMore={feed.loadMore}
        onRetry={feed.reload}
        between={shortsSection}
        betweenAfter={6}
        prioritizeFirst
      />
    </>
  );
}
