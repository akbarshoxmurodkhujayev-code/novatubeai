import { useState } from "react";

export default function ChannelAvatar({ name, src, className = "" }) {
  const [failedSrc, setFailedSrc] = useState("");
  const classes = `avatar ${className}`.trim();
  const initial = name?.trim()?.[0]?.toUpperCase() || "?";
  if (src && failedSrc !== src) {
    return <img className={classes} src={src} alt="" width="36" height="36" loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />;
  }
  return <span className={classes} aria-hidden="true">{initial}</span>;
}
