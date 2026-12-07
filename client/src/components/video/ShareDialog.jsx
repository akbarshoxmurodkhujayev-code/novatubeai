import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Link2, MessageCircle, Send, X } from "lucide-react";

const shareTargets = [
  {
    name: "WhatsApp",
    icon: MessageCircle,
    className: "whatsapp",
    href: (url, title) => `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`
  },
  {
    name: "Facebook",
    icon: null,
    className: "facebook",
    href: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`
  },
  {
    name: "X",
    icon: X,
    className: "share-x",
    href: (url, title) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`
  },
  {
    name: "Telegram",
    icon: Send,
    className: "telegram",
    href: (url, title) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`
  },
  {
    name: "Xabar",
    icon: MessageCircle,
    className: "messages",
    href: (url, title) => `sms:?body=${encodeURIComponent(`${title} ${url}`)}`
  }
];

export default function ShareDialog({ open, url, title, onClose }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    document.body.classList.add("share-dialog-open");
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.classList.remove("share-dialog-open");
    };
  }, [open, onClose]);

  if (!open) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setError("");
    } catch {
      setError("Havolani nusxalash uchun brauzer ruxsati berilmagan.");
    }
  };

  return createPortal(
    <div className="share-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title">
        <header className="share-dialog-head">
          <h2 id="share-dialog-title">Ulashish</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={20} /></button>
        </header>
        <h3 className="share-dialog-video-title">{title}</h3>
        <div className="share-dialog-options">
          {shareTargets.map(({ name, icon: Icon, className, href }) => (
            <a
              key={name}
              className="share-target"
              href={href(url, title)}
              target="_blank"
              rel="noreferrer"
            >
              <span className={`share-target-icon ${className}`}>{Icon ? <Icon size={24} /> : <b aria-hidden="true">f</b>}</span>
              <span>{name}</span>
            </a>
          ))}
        </div>
        <div className="share-link-row">
          <Link2 size={18} aria-hidden="true" />
          <input value={url} readOnly aria-label="Ulashish havolasi" onFocus={(event) => event.target.select()} />
          <button type="button" className="share-copy-button" onClick={copyLink}>
            {copied ? <Check size={17} /> : <Copy size={17} />}
            {copied ? "Nusxalandi" : "Nusxalash"}
          </button>
        </div>
        {error && <p className="action-error" role="alert">{error}</p>}
      </section>
    </div>,
    document.body
  );
}
