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
