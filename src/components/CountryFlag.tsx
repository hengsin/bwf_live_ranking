import { memo, useState } from 'react';
import { Globe } from 'lucide-react';
import { getCountryDisplayName, getCountryFlagCode } from '../utils/countries';

interface CountryFlagProps {
  code: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md';
  onDark?: boolean;
  className?: string;
}

const FLAG_DIMENSIONS: Record<'xs' | 'sm' | 'md', { w: number; h: number }> = {
  xs: { w: 16, h: 12 },
  sm: { w: 19, h: 14 },
  md: { w: 21, h: 16 },
};

const SVG_SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-[16px] h-[12px]',
  sm: 'w-[19px] h-[14px]',
  md: 'w-[21px] h-[16px]',
};

const GLOBE_SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'h-3 w-3',
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
};

const PLUM_PETAL_CENTERS: ReadonlyArray<[number, number]> = [
  [300, 128],
  [392, 195],
  [357, 303],
  [243, 303],
  [208, 195],
];

const SUN_RAY_POINTS = Array.from({ length: 24 }, (_, idx) => {
  const angle = ((idx * 15 - 90) * Math.PI) / 180;
  const r = idx % 2 === 0 ? 52 : 29;
  const x = 300 + r * Math.cos(angle);
  const y = 175 + r * Math.sin(angle);
  return `${x.toFixed(1)},${y.toFixed(1)}`;
}).join(' ');

function ChineseTaipeiOlympicFlag({
  size,
  onDark,
  label,
  className,
}: {
  size: 'xs' | 'sm' | 'md';
  onDark: boolean;
  label: string;
  className: string;
}) {
  return (
    <svg
      viewBox="0 0 600 450"
      role="img"
      aria-label={`${label} Olympic flag`}
      className={`${SVG_SIZE_CLASSES[size]} inline-block shrink-0 rounded-[2px] ${
        onDark ? 'ring-1 ring-white/25' : 'ring-1 ring-slate-900/15 dark:ring-white/20'
      } ${className}`.trim()}
    >
      <title>{label}</title>
      <rect width="600" height="450" fill="#FFFFFF" />

      {/* Outer blue 5-petal plum blossom border */}
      <g fill="#002F87">
        {PLUM_PETAL_CENTERS.map(([cx, cy], idx) => (
          <circle key={`outer-${idx}`} cx={cx} cy={cy} r={88} />
        ))}
        <circle cx="300" cy="225" r="102" />
      </g>

      {/* White separator ring inside the plum blossom */}
      <g fill="#FFFFFF">
        {PLUM_PETAL_CENTERS.map(([cx, cy], idx) => (
          <circle key={`mid-w-${idx}`} cx={cx} cy={cy} r={73} />
        ))}
        <circle cx="300" cy="225" r="88" />
      </g>

      {/* Inner crimson-red 5-petal band */}
      <g fill="#DE2110">
        {PLUM_PETAL_CENTERS.map(([cx, cy], idx) => (
          <circle key={`red-${idx}`} cx={cx} cy={cy} r={62} />
        ))}
        <circle cx="300" cy="225" r="78" />
      </g>

      {/* White interior field of the plum blossom */}
      <g fill="#FFFFFF">
        {PLUM_PETAL_CENTERS.map(([cx, cy], idx) => (
          <circle key={`inner-${idx}`} cx={cx} cy={cy} r={49} />
        ))}
        <circle cx="300" cy="225" r="70" />
      </g>

      {/* Upper emblem: blue disc + 12-ray white sun */}
      <circle cx="300" cy="175" r="58" fill="#002F87" />
      <polygon points={SUN_RAY_POINTS} fill="#FFFFFF" />
      <circle cx="300" cy="175" r="24" fill="#002F87" />
      <circle cx="300" cy="175" r="19" fill="#FFFFFF" />

      {/* Lower emblem: 5 Olympic rings */}
      <g fill="none" strokeWidth="9.5">
        <circle cx="242" cy="264" r="21" stroke="#0085C7" />
        <circle cx="300" cy="264" r="21" stroke="#000000" />
        <circle cx="358" cy="264" r="21" stroke="#DF0024" />
        <circle cx="271" cy="287" r="21" stroke="#F4C300" />
        <circle cx="329" cy="287" r="21" stroke="#009F3D" />
      </g>
    </svg>
  );
}

export const CountryFlag = memo(function CountryFlag({
  code,
  name,
  size = 'sm',
  onDark = false,
  className = '',
}: CountryFlagProps) {
  const iso = getCountryFlagCode(code, name);
  const label = getCountryDisplayName(code, name);
  const [imgError, setImgError] = useState(false);

  if (iso === 'tpe') {
    return (
      <ChineseTaipeiOlympicFlag
        size={size}
        onDark={onDark}
        label={label}
        className={className}
      />
    );
  }

  if (!iso || imgError) {
    return (
      <Globe
        aria-hidden="true"
        className={`${GLOBE_SIZE_CLASSES[size]} ${
          onDark ? 'text-slate-300' : 'text-slate-400 dark:text-slate-500'
        } shrink-0 ${className}`.trim()}
      />
    );
  }

  const dims = FLAG_DIMENSIONS[size];
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  return (
    <img
      src={`${normalizedBase}flags/4x3/${iso}.svg`}
      alt={`${label} flag`}
      title={label}
      width={dims.w}
      height={dims.h}
      loading="lazy"
      decoding="async"
      onError={() => setImgError(true)}
      className={`${SVG_SIZE_CLASSES[size]} inline-block shrink-0 rounded-[2px] object-cover ${
        onDark ? 'ring-1 ring-white/25' : 'ring-1 ring-slate-900/10 dark:ring-white/20'
      } ${className}`.trim()}
    />
  );
});
