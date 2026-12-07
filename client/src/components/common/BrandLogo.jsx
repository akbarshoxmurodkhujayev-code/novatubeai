import { useId } from "react";

function BrandLogo({ className = "", compact = false }) {
  const instanceId = useId().replaceAll(":", "");

  return (
    <span className={`brand-logo ${className}`.trim()}>
      <svg className="brand-logo-symbol" viewBox="0 0 42 42" role="img" aria-label="NewTube AI">
        <defs>
          <linearGradient id={`${instanceId}-logo-gradient`} x1="4" y1="4" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop stopColor="#a855f7" />
            <stop offset="1" stopColor="#d946ef" />
          </linearGradient>
          <linearGradient id={`${instanceId}-logo-shine`} x1="11" y1="8" x2="30" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff" stopOpacity=".86" />
            <stop offset=".48" stopColor="#fff" stopOpacity=".18" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <filter id={`${instanceId}-logo-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <path d="M7.5 4.7a5 5 0 0 1 5.1.1l22.2 12.8a4.9 4.9 0 0 1 0 8.5L12.6 38.9a5 5 0 0 1-7.5-4.3V9a5 5 0 0 1 2.4-4.3Z" fill={`url(#${instanceId}-logo-gradient)`} filter={`url(#${instanceId}-logo-glow)`} />
        <path d="M13 12.2v17.6L28.2 21 13 12.2Z" fill="#10091d" fillOpacity=".92" />
        <path d="M8.2 7.3c.9-1 2.4-1.3 3.8-.5l16.9 9.7-5.2 3L12.3 13v15.3l-5.1 3V9c0-.7.4-1.3 1-1.7Z" fill={`url(#${instanceId}-logo-shine)`} />
      </svg>
      {!compact && <span className="brand-logo-wordmark">NewTube <em>AI</em></span>}
    </span>
  );
}

export default BrandLogo;
