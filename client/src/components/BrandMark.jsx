import { useId } from 'react';

/**
 * ExpiryWatch logo mark: a countdown gauge with an amber hand on an indigo tile.
 * Geometry matches public/favicon.svg, so the app and the browser tab stay identical.
 */
export default function BrandMark({ size = 32 }) {
  const uid = useId().replace(/:/g, '');
  const body = `bm-body-${uid}`;
  const sheen = `bm-sheen-${uid}`;

  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={body} x1="4" y1="0" x2="28" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7c7fff" />
          <stop offset=".55" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#30209f" />
        </linearGradient>
        <linearGradient id={sheen} x1="16" y1="0" x2="16" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" stopOpacity=".22" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${body})`} />
      <rect width="32" height="18" rx="9" fill={`url(#${sheen})`} />
      <circle
        cx="16"
        cy="16"
        r="9"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="80 100"
        transform="rotate(-8 16 16)"
      />
      <path d="M16 16 22.6 9.4" stroke="#FFC53D" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="16" cy="16" r="2.3" fill="#FFC53D" />
    </svg>
  );
}

/** Logo mark plus the two-weight wordmark. */
export function BrandLockup({ size = 30 }) {
  return (
    <>
      <BrandMark size={size} />
      <span className="wordmark">
        Expiry<span>Watch</span>
      </span>
    </>
  );
}
