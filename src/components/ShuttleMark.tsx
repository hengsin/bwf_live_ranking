import { useId } from 'react';

interface ShuttleMarkProps {
  className?: string;
}

/**
 * Unified ShuttleRank badminton + ranking emblem:
 * ascending 3-bar ranking podium (with #1 gold bar) paired with a soaring shuttlecock
 * inside a BWF court-mat viridian tile. Matches public/favicon.svg and all app icons.
 */
export function ShuttleMark({ className = 'h-7 w-7' }: ShuttleMarkProps) {
  const uid = useId();
  const bgId = `${uid}-bg`;
  const goldId = `${uid}-gold`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E8660" />
          <stop offset="100%" stopColor="#074F38" />
        </linearGradient>
        <linearGradient id={goldId} x1="47" y1="22" x2="47" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F7C95C" />
          <stop offset="100%" stopColor="#E2A025" />
        </linearGradient>
      </defs>

      {/* Court-mat viridian badge */}
      <rect x="2" y="2" width="60" height="60" rx="14" fill={`url(#${bgId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="13.25"
        stroke="#FFFFFF"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />

      {/* Ascending 3-bar ranking podium (#3, #2, #1 Gold) */}
      <rect x="12" y="42" width="10" height="12" rx="2.5" fill="#FFFFFF" fillOpacity="0.55" />
      <rect x="27" y="34" width="10" height="20" rx="2.5" fill="#FFFFFF" fillOpacity="0.88" />
      <rect x="42" y="22" width="10" height="32" rx="2.5" fill={`url(#${goldId})`} />

      {/* Subtle rising trajectory arc */}
      <path
        d="M13 36.5C21 34 28.5 29.5 36.5 22.5"
        stroke="#5AE4B3"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />

      {/* Aerodynamic shuttlecock soaring upward-right along the ranking climb */}
      <g transform="translate(26.5 19.5) rotate(-38)">
        <path
          d="M-12.5 -7.5L-1.5 -3.6V3.6L-12.5 7.5C-13.6 5.1 -14.2 2.6 -14.2 0C-14.2 -2.6 -13.6 -5.1 -12.5 -7.5Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />
        <path
          d="M-12.5 -2.6L-1.8 -1.2M-12.5 2.6L-1.8 1.2"
          stroke="#0A6347"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <rect x="-2.4" y="-4" width="2.8" height="8" rx="1" fill="#074F38" />
        <path
          d="M0.4 -4.2H4.2C6.8 -4.2 8.8 -2.3 8.8 0C8.8 2.3 6.8 4.2 4.2 4.2H0.4V-4.2Z"
          fill="#FFFFFF"
        />
      </g>
    </svg>
  );
}
