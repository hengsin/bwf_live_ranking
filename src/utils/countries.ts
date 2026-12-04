import type { DisciplineCode, RankedEntry, RankingMode } from '../types/rankings';

interface CountryMeta {
  name: string;
  flag: string;
}

const COUNTRY_MAP: Record<string, CountryMeta> = {
  CHN: { name: 'China', flag: '🇨🇳' },
  KOR: { name: 'South Korea', flag: '🇰🇷' },
  DEN: { name: 'Denmark', flag: '🇩🇰' },
  INA: { name: 'Indonesia', flag: '🇮🇩' },
  JPN: { name: 'Japan', flag: '🇯🇵' },
  MAS: { name: 'Malaysia', flag: '🇲🇾' },
  TPE: { name: 'Chinese Taipei', flag: '🇹🇼' },
  IND: { name: 'India', flag: '🇮🇳' },
  THA: { name: 'Thailand', flag: '🇹🇭' },
  FRA: { name: 'France', flag: '🇫🇷' },
  ESP: { name: 'Spain', flag: '🇪🇸' },
  HKG: { name: 'Hong Kong', flag: '🇭🇰' },
  SGP: { name: 'Singapore', flag: '🇸🇬' },
  USA: { name: 'United States', flag: '🇺🇸' },
  CAN: { name: 'Canada', flag: '🇨🇦' },
  ENG: { name: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  GBR: { name: 'Great Britain', flag: '🇬🇧' },
  SCO: { name: 'Scotland', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  WAL: { name: 'Wales', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿' },
  NED: { name: 'Netherlands', flag: '🇳🇱' },
  GER: { name: 'Germany', flag: '🇩🇪' },
  BUL: { name: 'Bulgaria', flag: '🇧🇬' },
  AUS: { name: 'Australia', flag: '🇦🇺' },
  BRA: { name: 'Brazil', flag: '🇧🇷' },
  GUA: { name: 'Guatemala', flag: '🇬🇹' },
  VIE: { name: 'Vietnam', flag: '🇻🇳' },
  IRL: { name: 'Ireland', flag: '🇮🇪' },
  BEL: { name: 'Belgium', flag: '🇧🇪' },
  FIN: { name: 'Finland', flag: '🇫🇮' },
  SWE: { name: 'Sweden', flag: '🇸🇪' },
  SUI: { name: 'Switzerland', flag: '🇨🇭' },
  TUR: { name: 'Turkey', flag: '🇹🇷' },
  UKR: { name: 'Ukraine', flag: '🇺🇦' },
  CZE: { name: 'Czechia', flag: '🇨🇿' },
  POL: { name: 'Poland', flag: '🇵🇱' },
  EST: { name: 'Estonia', flag: '🇪🇪' },
  ISR: { name: 'Israel', flag: '🇮🇱' },
  MEX: { name: 'Mexico', flag: '🇲🇽' },
  PER: { name: 'Peru', flag: '🇵🇪' },
  NZL: { name: 'New Zealand', flag: '🇳🇿' },
  PHI: { name: 'Philippines', flag: '🇵🇭' },
  MYA: { name: 'Myanmar', flag: '🇲🇲' },
  AUT: { name: 'Austria', flag: '🇦🇹' },
  MAC: { name: 'Macau', flag: '🇲🇴' },
};

/** Maps BWF / IOC 3-letter codes (and 2-letter ISO fallbacks) to flag-icons ISO-2 / subdivision codes. */
const BWF_CODE_TO_FLAG_ISO: Record<string, string> = {
  AFG: 'af',
  ALB: 'al',
  ALG: 'dz',
  AND: 'ad',
  ANG: 'ao',
  ANT: 'ag',
  ARG: 'ar',
  ARM: 'am',
  ARU: 'aw',
  AUS: 'au',
  AUT: 'at',
  AZE: 'az',
  BAH: 'bs',
  BAN: 'bd',
  BAR: 'bb',
  BDI: 'bi',
  BEL: 'be',
  BEN: 'bj',
  BER: 'bm',
  BHU: 'bt',
  BIH: 'ba',
  BIZ: 'bz',
  BLR: 'by',
  BOL: 'bo',
  BOT: 'bw',
  BRA: 'br',
  BRN: 'bh',
  BRU: 'bn',
  BUL: 'bg',
  BUR: 'bf',
  CAF: 'cf',
  CAM: 'kh',
  CAN: 'ca',
  CAY: 'ky',
  CGO: 'cg',
  CHA: 'td',
  CHI: 'cl',
  CHN: 'cn',
  CIV: 'ci',
  CMR: 'cm',
  COD: 'cd',
  COK: 'ck',
  COL: 'co',
  COM: 'km',
  CPV: 'cv',
  CRC: 'cr',
  CRO: 'hr',
  CUB: 'cu',
  CUW: 'cw',
  CYP: 'cy',
  CZE: 'cz',
  DEN: 'dk',
  DJI: 'dj',
  DMA: 'dm',
  DOM: 'do',
  ECU: 'ec',
  EGY: 'eg',
  ENG: 'gb-eng',
  ERI: 'er',
  ESA: 'sv',
  ESP: 'es',
  EST: 'ee',
  ETH: 'et',
  FIJ: 'fj',
  FIN: 'fi',
  FRA: 'fr',
  FRO: 'fo',
  FSM: 'fm',
  GAB: 'ga',
  GAM: 'gm',
  GBR: 'gb',
  GBS: 'gw',
  GEO: 'ge',
  GEQ: 'gq',
  GER: 'de',
  GHA: 'gh',
  GIB: 'gi',
  GRE: 'gr',
  GRL: 'gl',
  GRN: 'gd',
  GUA: 'gt',
  GUI: 'gn',
  GUM: 'gu',
  GUY: 'gy',
  HAI: 'ht',
  HKG: 'hk',
  HON: 'hn',
  HUN: 'hu',
  INA: 'id',
  IND: 'in',
  IRI: 'ir',
  IRL: 'ie',
  IRQ: 'iq',
  ISL: 'is',
  ISR: 'il',
  ISV: 'vi',
  ITA: 'it',
  IVB: 'vg',
  JAM: 'jm',
  JOR: 'jo',
  JPN: 'jp',
  KAZ: 'kz',
  KEN: 'ke',
  KGZ: 'kg',
  KIR: 'ki',
  KOR: 'kr',
  KOS: 'xk',
  KSA: 'sa',
  KUW: 'kw',
  LAO: 'la',
  LAT: 'lv',
  LBA: 'ly',
  LBN: 'lb',
  LBR: 'lr',
  LCA: 'lc',
  LES: 'ls',
  LIE: 'li',
  LTU: 'lt',
  LUX: 'lu',
  MAC: 'mo',
  MAD: 'mg',
  MAR: 'ma',
  MAS: 'my',
  MAW: 'mw',
  MDA: 'md',
  MDV: 'mv',
  MEX: 'mx',
  MGL: 'mn',
  MHL: 'mh',
  MKD: 'mk',
  MLI: 'ml',
  MLT: 'mt',
  MNE: 'me',
  MON: 'mc',
  MOZ: 'mz',
  MRI: 'mu',
  MTN: 'mr',
  MYA: 'mm',
  NAM: 'na',
  NCA: 'ni',
  NCL: 'nc',
  NED: 'nl',
  NEP: 'np',
  NGR: 'ng',
  NIG: 'ne',
  NIR: 'gb-nir',
  NMI: 'mp',
  NOR: 'no',
  NRU: 'nr',
  NZL: 'nz',
  OMA: 'om',
  PAK: 'pk',
  PAN: 'pa',
  PAR: 'py',
  PER: 'pe',
  PHI: 'ph',
  PLE: 'ps',
  PLW: 'pw',
  PNG: 'pg',
  POL: 'pl',
  POR: 'pt',
  PRK: 'kp',
  PUR: 'pr',
  QAT: 'qa',
  REU: 're',
  ROU: 'ro',
  RSA: 'za',
  RUS: 'ru',
  RWA: 'rw',
  SAM: 'ws',
  SCO: 'gb-sct',
  SEN: 'sn',
  SEY: 'sc',
  SGP: 'sg',
  SIN: 'sg',
  SKN: 'kn',
  SLE: 'sl',
  SLO: 'si',
  SMR: 'sm',
  SOL: 'sb',
  SOM: 'so',
  SRB: 'rs',
  SRI: 'lk',
  SSD: 'ss',
  STP: 'st',
  SUD: 'sd',
  SUI: 'ch',
  SUR: 'sr',
  SVK: 'sk',
  SWE: 'se',
  SWZ: 'sz',
  SYR: 'sy',
  TAH: 'pf',
  TAN: 'tz',
  TGA: 'to',
  THA: 'th',
  TJK: 'tj',
  TKM: 'tm',
  TLS: 'tl',
  TOG: 'tg',
  TPE: 'tpe',
  TRI: 'tt',
  TTO: 'tt',
  TUN: 'tn',
  TUR: 'tr',
  TUV: 'tv',
  UAE: 'ae',
  UGA: 'ug',
  UKR: 'ua',
  URU: 'uy',
  USA: 'us',
  UZB: 'uz',
  VAN: 'vu',
  VEN: 've',
  VIE: 'vn',
  VIN: 'vc',
  WAL: 'gb-wls',
  YEM: 'ye',
  ZAM: 'zm',
  ZIM: 'zw',
};

const COUNTRY_NAME_TO_FLAG_ISO: Record<string, string> = {
  china: 'cn',
  'south korea': 'kr',
  korea: 'kr',
  denmark: 'dk',
  indonesia: 'id',
  japan: 'jp',
  malaysia: 'my',
  'chinese taipei': 'tpe',
  taiwan: 'tpe',
  india: 'in',
  thailand: 'th',
  france: 'fr',
  spain: 'es',
  'hong kong': 'hk',
  'hong kong china': 'hk',
  singapore: 'sg',
  'united states': 'us',
  usa: 'us',
  canada: 'ca',
  england: 'gb-eng',
  'great britain': 'gb',
  'united kingdom': 'gb',
  scotland: 'gb-sct',
  wales: 'gb-wls',
  netherlands: 'nl',
  germany: 'de',
  bulgaria: 'bg',
  australia: 'au',
  brazil: 'br',
  guatemala: 'gt',
  vietnam: 'vn',
  ireland: 'ie',
  belgium: 'be',
  finland: 'fi',
  sweden: 'se',
  switzerland: 'ch',
  turkey: 'tr',
  turkiye: 'tr',
  ukraine: 'ua',
  czechia: 'cz',
  'czech republic': 'cz',
  poland: 'pl',
  estonia: 'ee',
  israel: 'il',
  mexico: 'mx',
  peru: 'pe',
  'new zealand': 'nz',
  philippines: 'ph',
  myanmar: 'mm',
  austria: 'at',
  macau: 'mo',
  'macau china': 'mo',
  hungary: 'hu',
  italy: 'it',
  norway: 'no',
  portugal: 'pt',
  greece: 'gr',
  croatia: 'hr',
  slovenia: 'si',
  slovakia: 'sk',
  romania: 'ro',
  serbia: 'rs',
  iceland: 'is',
  luxembourg: 'lu',
  cyprus: 'cy',
  malta: 'mt',
  latvia: 'lv',
  lithuania: 'lt',
  azerbaijan: 'az',
  kazakhstan: 'kz',
  'sri lanka': 'lk',
  nepal: 'np',
  pakistan: 'pk',
  bangladesh: 'bd',
  cambodia: 'kh',
  laos: 'la',
  brunei: 'bn',
  'united arab emirates': 'ae',
  'saudi arabia': 'sa',
  bahrain: 'bh',
  qatar: 'qa',
  jordan: 'jo',
  iran: 'ir',
  egypt: 'eg',
  'south africa': 'za',
  nigeria: 'ng',
  algeria: 'dz',
  mauritius: 'mu',
  uganda: 'ug',
  kenya: 'ke',
  argentina: 'ar',
  chile: 'cl',
  colombia: 'co',
  ecuador: 'ec',
  cuba: 'cu',
  jamaica: 'jm',
  'el salvador': 'sv',
  'costa rica': 'cr',
  'trinidad and tobago': 'tt',
  'dominican republic': 'do',
  venezuela: 've',
  paraguay: 'py',
  uruguay: 'uy',
  maldives: 'mv',
  'faroe islands': 'fo',
};

export function getCountryFlagCode(code: string, fallbackName?: string): string | null {
  const normalized = code.trim().toUpperCase();
  if (BWF_CODE_TO_FLAG_ISO[normalized]) {
    return BWF_CODE_TO_FLAG_ISO[normalized];
  }
  if (/^[A-Z]{2}$/.test(normalized)) {
    return normalized.toLowerCase();
  }
  if (fallbackName) {
    const cleanName = fallbackName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (COUNTRY_NAME_TO_FLAG_ISO[cleanName]) {
      return COUNTRY_NAME_TO_FLAG_ISO[cleanName];
    }
  }
  return null;
}

export function getCountryFlag(code: string): string {
  const normalized = code.trim().toUpperCase();
  return COUNTRY_MAP[normalized]?.flag ?? '🏳️';
}

export function getCountryDisplayName(code: string, fallback?: string): string {
  const normalized = code.trim().toUpperCase();
  if (COUNTRY_MAP[normalized]?.name) {
    return COUNTRY_MAP[normalized].name;
  }
  if (fallback && fallback.trim().length > 0) {
    return fallback.trim();
  }
  return normalized;
}

export function formatPoints(points: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(points));
}

export function formatPeakDate(isoDate: string | null): string {
  if (!isoDate) return '';
  const trimmed = isoDate.trim();
  const weekMatch = /^(\d{4})\s*\/\s*(\d{1,2})$/.exec(trimmed);
  if (weekMatch) {
    return `Wk ${Number(weekMatch[2])}, ${weekMatch[1]}`;
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRelativeTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return 'Just now';
  }
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 45) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function exportRankingsToCsv(
  entries: RankedEntry[],
  discipline: DisciplineCode,
  mode: RankingMode,
  weekLabel: string,
): void {
  const headers =
    mode === 'live'
      ? [
          'Live Rank',
          'Official Rank',
          'Live Move',
          'Player / Pair',
          'Country Code',
          'Country',
          'Live Projected Points',
          'Earned This Week',
          'Net Projected Delta',
          'Official Baseline Points',
          'Active Tournament',
          'Round',
        ]
      : mode === 'world'
        ? [
            'Rank',
            'Rank Change',
            'Player / Pair',
            'Country Code',
            'Country',
            'Points',
            'Points Change',
            'Career Peak Rank',
            'Career Peak Date',
          ]
        : [
            'Race Rank',
            'Seed',
            'Player / Pair',
            'Country Code',
            'Country',
            '2026 Titles',
            '2026 Finals',
            '2026 Semifinals',
            'Qualified',
          ];

  const escapeCell = (value: string | number): string => {
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = entries.map((e) =>
    mode === 'live'
      ? [
          e.rank,
          e.officialRank ?? e.rank,
          e.rankChange > 0 ? `+${e.rankChange}` : e.rankChange,
          e.name,
          e.countryCode,
          getCountryDisplayName(e.countryCode, e.countryName),
          e.points,
          e.earnedThisWeek ?? 0,
          (e.projectedDelta ?? 0) > 0 ? `+${e.projectedDelta}` : (e.projectedDelta ?? 0),
          e.officialPoints ?? e.points,
          e.liveActivity?.tournamentName ?? '',
          e.liveActivity?.roundLabel ?? '',
        ]
      : mode === 'world'
        ? [
            e.rank,
            e.rankChange > 0 ? `+${e.rankChange}` : e.rankChange,
            e.name,
            e.countryCode,
            getCountryDisplayName(e.countryCode, e.countryName),
            e.points,
            e.pointsDelta > 0 ? `+${e.pointsDelta}` : e.pointsDelta,
            e.peakRank ?? '',
            e.peakDate ?? '',
          ]
        : [
            e.rank,
            e.seed ?? '',
            e.name,
            e.countryCode,
            getCountryDisplayName(e.countryCode, e.countryName),
            e.seasonTitles,
            e.seasonFinals,
            e.seasonSemis,
            e.qualified ? 'Qualified' : 'Contender',
          ],
  );

  const modeLabel =
    mode === 'live'
      ? 'Live Calculated Rankings (V6.0)'
      : mode === 'world'
        ? 'Official World Rankings'
        : 'World Tour Finals Race';

  const csvContent = [
    `# BWF ${modeLabel} - ${discipline} (${weekLabel})`,
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bwf-${mode}-${discipline.toLowerCase()}-rankings.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
