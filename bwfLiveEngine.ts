/**
 * BWF Section 5.3.3.1 — World Ranking System
 *   - Effective < 2027-01-01: 26 April 2026, Version 6.0
 *   - Effective >= 2027-01-01: 1 January 2027, Version 1.0
 * Live Current-Week Tournament Results & Projected Ranking Engine
 *
 * Official Specifications:
 * - 2026 V6.0: https://extranet.bwf.sport/docs/document-system/81/1466/1471/Section%205.3.3.1%20-%20World%20Ranking%20System%20-%2026%20April%202026%20V6.0.pdf
 * - 2027 V1.0: https://extranet.bwf.sport/docs/document-system/81/1466/1471/Section%205.3.3.1%20-%20World%20Ranking%20System%20-%20Effective%2001%20January%202027%20V1.0.pdf
 *
 * Official Calendar Pattern:
 * https://corporate.bwfbadminton.com/events/calendar/{year}/remaining/0/-1/
 * Tournament Results URL Suffix: results/yyyy-mm-dd
 */

import {
  fetchExtranetCurrentWeekDataset,
  fetchExtranetRankingBreakdown,
  getCachedExtranetPlayerData,
  getExtranetTournamentWeekWindow,
  isChromiumClientRuntime,
  setExtranetOfficialRankingsDate,
} from './bwfExtranet.ts';
import type {
  ExtranetBreakdownTournament,
  ExtranetMatchRecord,
  ExtranetSyncPayload,
  ExtranetTournamentPayload,
} from './bwfExtranet.ts';

export type DisciplineCode = 'MS' | 'WS' | 'MD' | 'WD' | 'XD';

export type BwfGradeCode =
  | 'G1'
  | 'G2L1'
  | 'G2L2_500K'
  | 'G2L2_250K'
  | 'G2L2'
  | 'G2L3_500K'
  | 'G2L3_250K'
  | 'G2L3'
  | 'G2L4'
  | 'G2L5'
  | 'G2L6'
  | 'G3_IC'
  | 'G3_IS'
  | 'G3_FS'
  | 'G4';

export type BwfV6GradeCode = Exclude<BwfGradeCode, 'G2L3_500K' | 'G2L3_250K'>;

export interface BwfPointsRow {
  gradeCode: BwfGradeCode;
  gradeGroup: string;
  levelLabel: string;
  // [Winner, Runner-up, 3-4 (SF), 5-8 (QF), 9-16 (R16), 17-32 (R32), 33-64 (R64), 65-128, 129-256, 257-512, 513-1024]
  points: [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
}

export const BWF_V6_SPEC_URL =
  'https://extranet.bwf.sport/docs/document-system/81/1466/1471/Section%205.3.3.1%20-%20World%20Ranking%20System%20-%2026%20April%202026%20V6.0.pdf';

export const BWF_V6_SPEC_VERSION = 'BWF Section 5.3.3.1 · 26 April 2026 V6.0';

export const BWF_2027_EFFECTIVE_DATE = '2027-01-01';

export const BWF_2027_SPEC_URL =
  'https://extranet.bwf.sport/docs/document-system/81/1466/1471/Section%205.3.3.1%20-%20World%20Ranking%20System%20-%20Effective%2001%20January%202027%20V1.0.pdf';

export const BWF_2027_SPEC_VERSION = 'BWF Section 5.3.3.1 · 1 January 2027 V1.0';

/**
 * Returns true if the given ISO date (YYYY-MM-DD), year number, or string containing a 4-digit year
 * falls on or after the 1 January 2027 effective date of BWF Section 5.3.3.1 (2027 V1.0).
 * Defaults strictly to false (2026 V6.0) when omitted or unparseable so 2026 rankings are unaffected.
 */
export function isBwf2027RulesEffective(dateOrYear?: string | number | null): boolean {
  if (typeof dateOrYear === 'number') {
    return Number.isFinite(dateOrYear) && dateOrYear >= 2027;
  }
  if (typeof dateOrYear !== 'string') return false;
  const trimmed = dateOrYear.trim();
  if (!trimmed) return false;
  const isoMatch = trimmed.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return isoMatch[1] >= BWF_2027_EFFECTIVE_DATE;
  }
  const yearMatch = trimmed.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    return Number(yearMatch[1]) >= 2027;
  }
  return false;
}

export interface BwfSpecMeta {
  specVersion: string;
  specUrl: string;
  shortTitle: string;
  effectiveDate: string;
  is2027: boolean;
}

export function getBwfSpecMeta(dateOrYear?: string | number | null): BwfSpecMeta {
  if (isBwf2027RulesEffective(dateOrYear)) {
    return {
      specVersion: BWF_2027_SPEC_VERSION,
      specUrl: BWF_2027_SPEC_URL,
      shortTitle: 'BWF Section 5.3.3.1 (1 Jan 2027 V1.0)',
      effectiveDate: BWF_2027_EFFECTIVE_DATE,
      is2027: true,
    };
  }
  return {
    specVersion: BWF_V6_SPEC_VERSION,
    specUrl: BWF_V6_SPEC_URL,
    shortTitle: 'BWF Section 5.3.3.1 (26 Apr 2026 V6.0)',
    effectiveDate: '2026-04-26',
    is2027: false,
  };
}

/**
 * Exact official BWF Section 5.3.3.1 (26 April 2026, Version 6.0) Points Table (effective < 2027-01-01)
 */
export const BWF_V6_POINTS_TABLE: Record<BwfV6GradeCode, BwfPointsRow> = {
  G1: {
    gradeCode: 'G1',
    gradeGroup: 'Grade 1 — BWF Tournaments',
    levelLabel: 'World Championships / Olympic Games',
    points: [14500, 12500, 10500, 8200, 6000, 3700, 1450, 750, 300, 150, 80],
  },
  G2L1: {
    gradeCode: 'G2L1',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 1 · World Tour Finals',
    points: [14000, 12000, 10000, 7800, 5700, 3500, 1400, 720, 280, 140, 75],
  },
  G2L2_500K: {
    gradeCode: 'G2L2_500K',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 2 · Super 1000 (+$500K Prize)',
    points: [13500, 11500, 9500, 7400, 5400, 3300, 1350, 670, 270, 135, 70],
  },
  G2L2_250K: {
    gradeCode: 'G2L2_250K',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 2 · Super 1000 (+$250K Prize)',
    points: [12700, 10800, 9000, 7000, 5100, 3150, 1270, 630, 250, 125, 65],
  },
  G2L2: {
    gradeCode: 'G2L2',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 2 · Super 1000 / Asian Champs',
    points: [12000, 10200, 8400, 6600, 4800, 3000, 1200, 600, 240, 120, 60],
  },
  G2L3: {
    gradeCode: 'G2L3',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 3 · Super 750',
    points: [11000, 9350, 7700, 6050, 4320, 2660, 1060, 520, 210, 100, 50],
  },
  G2L4: {
    gradeCode: 'G2L4',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 4 · Super 500 / European Champs',
    points: [9200, 7800, 6420, 5040, 3600, 2220, 880, 430, 170, 80, 40],
  },
  G2L5: {
    gradeCode: 'G2L5',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 5 · Super 300 / Pan Am Champs',
    points: [7000, 5950, 4900, 3850, 2750, 1670, 660, 320, 130, 60, 30],
  },
  G2L6: {
    gradeCode: 'G2L6',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 6 · Super 100',
    points: [5500, 4680, 3850, 3030, 2110, 1290, 510, 240, 100, 45, 30],
  },
  G3_IC: {
    gradeCode: 'G3_IC',
    gradeGroup: 'Grade 3 — Continental Circuit',
    levelLabel: 'International Challenge',
    points: [4000, 3400, 2800, 2200, 1520, 920, 360, 170, 70, 30, 20],
  },
  G3_IS: {
    gradeCode: 'G3_IS',
    gradeGroup: 'Grade 3 — Continental Circuit',
    levelLabel: 'International Series',
    points: [2500, 2130, 1750, 1370, 920, 550, 210, 100, 40, 20, 10],
  },
  G3_FS: {
    gradeCode: 'G3_FS',
    gradeGroup: 'Grade 3 — Continental Circuit',
    levelLabel: 'Future Series',
    points: [1700, 1420, 1170, 920, 600, 350, 130, 60, 20, 10, 5],
  },
  G4: {
    gradeCode: 'G4',
    gradeGroup: 'Grade 4 — Regional',
    levelLabel: 'Regional Closed Tournament',
    points: [400, 330, 280, 200, 135, 80, 40, 15, 7, 4, 2],
  },
};

/**
 * Exact official BWF Section 5.3.3.1 (Effective 1 January 2027, Version 1.0) Points Table.
 * Note: Corrects three single-digit PDF typographical omissions in the initial V1.0 PDF table
 * (Grade 1 R64: 1650 vs printed "650"; G2L2_500K R32: 3700 vs printed "700"; G2L2_250K QF: 8000 vs printed "800").
 */
export const BWF_2027_POINTS_TABLE: Record<BwfGradeCode, BwfPointsRow> = {
  G1: {
    gradeCode: 'G1',
    gradeGroup: 'Grade 1 — BWF Tournaments',
    levelLabel: 'World Championships / Olympic Games',
    points: [16500, 14100, 11600, 9000, 6600, 4000, 1650, 820, 330, 170, 85],
  },
  G2L1: {
    gradeCode: 'G2L1',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 1 · World Tour Finals',
    points: [16000, 13600, 11300, 8800, 6400, 3900, 1600, 790, 320, 160, 80],
  },
  G2L2_500K: {
    gradeCode: 'G2L2_500K',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 2 · Super 1000 (+$500K Prize)',
    points: [15000, 12800, 10600, 8200, 6000, 3700, 1500, 740, 300, 150, 75],
  },
  G2L2_250K: {
    gradeCode: 'G2L2_250K',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 2 · Super 1000 (+$250K Prize)',
    points: [14200, 12100, 10000, 8000, 5700, 3500, 1420, 700, 280, 140, 70],
  },
  G2L2: {
    gradeCode: 'G2L2',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 2 · Super 1000 / Asian Champs',
    points: [13500, 11500, 9500, 7400, 5400, 3300, 1350, 670, 270, 135, 65],
  },
  G2L3_500K: {
    gradeCode: 'G2L3_500K',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 3 · Super 750 (+$500K Prize)',
    points: [12500, 10600, 8800, 6900, 5000, 3100, 1250, 620, 250, 130, 60],
  },
  G2L3_250K: {
    gradeCode: 'G2L3_250K',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 3 · Super 750 (+$250K Prize)',
    points: [11700, 10000, 8200, 6400, 4700, 2900, 1170, 580, 230, 120, 55],
  },
  G2L3: {
    gradeCode: 'G2L3',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 3 · Super 750',
    points: [11000, 9350, 7700, 6050, 4320, 2660, 1060, 520, 210, 100, 50],
  },
  G2L4: {
    gradeCode: 'G2L4',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 4 · Super 500 / European Champs',
    points: [9200, 7800, 6420, 5040, 3600, 2220, 880, 430, 170, 80, 40],
  },
  G2L5: {
    gradeCode: 'G2L5',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 5 · Super 300 / Pan Am Champs',
    points: [7000, 5950, 4900, 3850, 2750, 1670, 660, 320, 130, 60, 30],
  },
  G2L6: {
    gradeCode: 'G2L6',
    gradeGroup: 'Grade 2 — World Tour',
    levelLabel: 'Level 6 · Super 100',
    points: [5500, 4680, 3850, 3030, 2110, 1290, 510, 240, 100, 45, 30],
  },
  G3_IC: {
    gradeCode: 'G3_IC',
    gradeGroup: 'Grade 3 — Continental Circuit',
    levelLabel: 'International Challenge',
    points: [4000, 3400, 2800, 2200, 1520, 920, 360, 170, 70, 30, 20],
  },
  G3_IS: {
    gradeCode: 'G3_IS',
    gradeGroup: 'Grade 3 — Continental Circuit',
    levelLabel: 'International Series',
    points: [2500, 2130, 1750, 1370, 920, 550, 210, 100, 40, 20, 10],
  },
  G3_FS: {
    gradeCode: 'G3_FS',
    gradeGroup: 'Grade 3 — Continental Circuit',
    levelLabel: 'Future Series',
    points: [1700, 1420, 1170, 920, 600, 350, 130, 60, 20, 10, 5],
  },
  G4: {
    gradeCode: 'G4',
    gradeGroup: 'Grade 4 — Restricted Entry',
    levelLabel: 'Restricted Entry Tournaments',
    points: [400, 330, 280, 200, 135, 80, 40, 15, 7, 4, 2],
  },
};

export function getBwfPointsTableRows(dateOrYear?: string | number | null): BwfPointsRow[] {
  return isBwf2027RulesEffective(dateOrYear)
    ? Object.values(BWF_2027_POINTS_TABLE)
    : Object.values(BWF_V6_POINTS_TABLE);
}

export function getBwfPointsRow(
  gradeCode: BwfGradeCode,
  dateOrYear?: string | number | null,
): BwfPointsRow {
  if (isBwf2027RulesEffective(dateOrYear)) {
    return BWF_2027_POINTS_TABLE[gradeCode] ?? BWF_2027_POINTS_TABLE.G3_IS;
  }
  if (gradeCode === 'G2L3_500K' || gradeCode === 'G2L3_250K') {
    return BWF_V6_POINTS_TABLE.G2L3;
  }
  return BWF_V6_POINTS_TABLE[gradeCode] ?? BWF_V6_POINTS_TABLE.G3_IS;
}

export interface WtfStagePoints {
  winner: number;
  runnerUp: number;
  semi: number;
  group3rd: number;
  group4th: number;
}

export function getWtfStagePoints(dateOrYear?: string | number | null): WtfStagePoints {
  if (isBwf2027RulesEffective(dateOrYear)) {
    // BWF Section 5.3.3.1 (1 January 2027 V1.0) Clause 6.3 **
    return {
      winner: 16000,
      runnerUp: 13600,
      semi: 11300,
      group3rd: 10050,
      group4th: 8800,
    };
  }
  // BWF Section 5.3.3.1 (26 April 2026 V6.0) Clause 6.3 **
  return {
    winner: 14000,
    runnerUp: 12000,
    semi: 10000,
    group3rd: 8900,
    group4th: 7800,
  };
}

export interface OlympicMedalPoints {
  gold: number;
  silver: number;
  bronze: number;
  fourth: number;
}

export function getOlympicMedalPoints(dateOrYear?: string | number | null): OlympicMedalPoints {
  if (isBwf2027RulesEffective(dateOrYear)) {
    // BWF Section 5.3.3.1 (1 January 2027 V1.0) Clause 6.3 *
    return { gold: 16500, silver: 14100, bronze: 12850, fourth: 11600 };
  }
  // BWF Section 5.3.3.1 (26 April 2026 V6.0) Clause 6.3 *
  return { gold: 14500, silver: 12500, bronze: 11500, fourth: 10500 };
}

export interface TournamentWeekWindow {
  todayIso: string;
  weekStart: string; // Monday YYYY-MM-DD (pending official ranking week)
  weekEnd: string; // Sunday YYYY-MM-DD (pending official ranking week)
  calendarYear: number;
  calendarWeekStart: string; // Monday YYYY-MM-DD (actual current calendar week)
  calendarWeekEnd: string; // Sunday YYYY-MM-DD (actual current calendar week)
  year: number;
  weekDisplay: string;
  bwfCalendarUrl: string;
  dailyDates: string[];
}

export interface ParsedMatch {
  roundRaw: string;
  roundTier: number; // 0 = Final, 1 = SF, 2 = QF, 3 = R16, 4 = R32, 5 = R64, 6 = R128/Qual
  matchDate: string;
  winnerNames: string[];
  loserNames: string[];
  winnerCountry: string;
  loserCountry: string;
  score: string;
  isWalkover: boolean;
  isDns?: boolean;
  isScheduled?: boolean;
}

export interface PlayerTournamentProgress {
  competitorName: string;
  normalizedKey: string;
  tokenKey: string;
  countryName: string;
  discipline: DisciplineCode;
  tournamentId: string;
  tournamentName: string;
  gradeCode: BwfGradeCode;
  gradeLabel: string;
  finishIndex: number; // 0=Winner, 1=Runner-up/Finalist, 2=SF, 3=QF, 4=R16, 5=R32, 6=R64, 7=R128
  roundLabel: string;
  status: 'Champion' | 'Finalist' | 'In Contention' | 'Eliminated';
  earnedPoints: number;
  matchesWon: number;
  matchesLost: number;
  isStillInTournament: boolean;
  nextRoundLabel: string | null;
  nextMatchPoints: number | null;
  maxTournamentPoints: number | null;
  resultUrl: string;
  bwfResultsUrl: string;
}

export interface CurrentWeekTournament {
  id: string;
  name: string;
  gradeCode: BwfGradeCode;
  gradeLabel: string;
  levelLabel: string;
  host: string;
  venue: string;
  startDate: string;
  endDate: string;
  prizeMoney: string | null;
  winnerPoints: number;
  runnerUpPoints: number;
  semiPoints: number;
  qfPoints: number;
  bwfResultsUrl: string;
  sourceUrl: string;
  matchCount: number;
  status: 'Completed' | 'Finals Day' | 'In Progress' | 'Upcoming';
  activeDisciplines: DisciplineCode[];
}

export interface ExpiringResult {
  competitorName: string;
  normalizedKey: string;
  tokenKey: string;
  discipline: DisciplineCode;
  tournamentName: string;
  expiringPoints: number;
  lastYearFinish: string;
  resultUrl?: string;
}

export interface LiveWeekDataset {
  window: TournamentWeekWindow;
  liveWindow: TournamentWeekWindow;
  completedWeekStart: string;
  tournaments: CurrentWeekTournament[];
  completedTournaments: CurrentWeekTournament[];
  progressByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]>;
  completedProgressByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]>;
  expiringByDiscipline: Record<DisciplineCode, ExpiringResult[]>;
  completedExpiringByDiscipline: Record<DisciplineCode, ExpiringResult[]>;
  prevYearActiveByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]>;
  totalMatchesProcessed: number;
  bwfDirectReachable: boolean;
  dataSourceNote: string;
  fetchedAt: string;
}

const WIKI_USER_AGENT = 'ShuttleRankBWFApp/1.0 (https://shuttlerank.app; contact@shuttlerank.app)';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const LIVE_WEEK_TTL_MS = 10 * 60 * 1000;
let liveWeekCache: { expiresAt: number; data: LiveWeekDataset } | null = null;
let liveWeekInFlight: Promise<LiveWeekDataset> | null = null;

// ============================================================================
// DATE & MONDAY–SUNDAY WEEK WINDOW HELPERS
// ============================================================================

function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

let latestOfficialRankingsAsOfDate: string | null = null;

/**
 * Records the latest published official BWF World Rankings `asOfDate` (YYYY-MM-DD).
 * If this updates the active live tournament week (e.g. when BWF publishes Tuesday's new
 * official ranking list), invalidates the cached live week dataset immediately.
 */
export function setOfficialRankingsAsOfDate(asOfDate: string | null | undefined): void {
  if (typeof asOfDate !== 'string') return;
  const trimmed = asOfDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return;
  if (latestOfficialRankingsAsOfDate === trimmed) return;

  const prevWeekStart = getCurrentTournamentWeekWindow().weekStart;
  latestOfficialRankingsAsOfDate = trimmed;
  setExtranetOfficialRankingsDate(trimmed);
  const nextWeekStart = getCurrentTournamentWeekWindow().weekStart;

  if (prevWeekStart !== nextWeekStart) {
    liveWeekCache = null;
    liveWeekInFlight = null;
  }
}

export function getCurrentTournamentWeekWindow(
  now: Date = new Date(),
  officialAsOfDate?: string | null,
): TournamentWeekWindow {
  // Align live week with the Tuesday official BWF World Rankings publication cycle:
  // On Monday (and Tuesday before BWF publishes the new list), keep the prior Mon–Sun
  // week's completed tournaments active in Live Rankings.
  const base = getExtranetTournamentWeekWindow(
    now,
    officialAsOfDate ?? latestOfficialRankingsAsOfDate,
  );
  const [my, mm, md] = base.weekStart.split('-').map(Number);
  const monday = new Date(Date.UTC(my, mm - 1, md, 12, 0, 0));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const dailyDates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday);
    dt.setUTCDate(monday.getUTCDate() + i);
    dailyDates.push(formatUtcIsoDate(dt));
  }

  const weekStart = base.weekStart;
  const weekEnd = base.weekEnd;
  const todayIso = base.todayIso;
  const year = base.year;

  const fmtShort = (d: Date) =>
    d.toLocaleDateString('en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  const weekDisplay = `${fmtShort(monday)} – ${fmtShort(sunday)}, ${sunday.getUTCFullYear()}`;
  const bwfCalendarUrl = `https://corporate.bwfbadminton.com/events/calendar/${year}/remaining/0/-1/`;

  return {
    todayIso,
    weekStart,
    weekEnd,
    calendarYear: base.calendarYear,
    calendarWeekStart: base.calendarWeekStart,
    calendarWeekEnd: base.calendarWeekEnd,
    year,
    weekDisplay,
    bwfCalendarUrl,
    dailyDates,
  };
}

function datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && endA >= startB;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePlayerKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function sortedTokensKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .sort()
    .join(' ');
}

function slugifyTournament(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Per BWF Clause 2.1: Junior / Age-group / Para / Senior (Masters) tournaments
 * are excluded from the BWF World Ranking.
 */
function isExcludedNonWorldRankingEvent(name: string): boolean {
  const lower = name.toLowerCase();
  return /\b(u11|u13|u15|u17|u19|u21|u23|junior|youth|para\s|senior\s+championship|veteran|masters\s+35|world\s+senior)\b/i.test(
    lower,
  );
}

export function classifyBwfGrade(
  name: string,
  levelHint = '',
  prizeHint = '',
  dateOrYear?: string | number | null,
): BwfGradeCode {
  const combined = `${name} ${levelHint}`.toLowerCase();
  const prizeNum = Number(prizeHint.replace(/[^0-9]/g, '')) || 0;
  const is2027 = isBwf2027RulesEffective(dateOrYear ?? name);

  if (/\b(world championships|olympic games)\b/.test(combined)) return 'G1';
  if (/\bworld tour finals\b|\bwtf\b/.test(combined)) return 'G2L1';

  if (is2027) {
    // 2027–2030 BWF World Tour structure (effective 1 January 2027):
    // Super 100 (8 integrated World Tour events, base $140K): Philippines Open, Vietnam Open,
    // Syed Modi International, Kaohsiung Masters, Indonesia Masters Super 100 I & II, Malaysia Super 100, China Super 100
    if (
      /\bsuper\s*100\b|\bs100\b/.test(combined) ||
      /\b(philippines\s+open|syed\s+modi|china\s+super\s*100|baoji\s+china\s+masters|ruichang\s+china\s+masters|kaohsiung\s+masters|al\s+ain\s+masters|guwahati\s+masters|odisha\s+masters|vietnam\s+open|indonesia\s+(masters\s+)?super\s*100|(kudus|pontianak|medan|surabaya|pekanbaru|malang)\s+indonesia\s+masters|indonesia\s+masters\s+(i|ii)\b|malaysia\s+super\s*100|abu\s+dhabi\s+masters)\b/.test(
        combined,
      )
    ) {
      return 'G2L6';
    }

    // Super 1000 (5 events, base $2,000,000 -> +$250K >= $2,250,000, +$500K >= $2,500,000):
    // Malaysia Open, All England Open, Indonesia Open, China Open, Denmark Open
    if (
      /\bsuper\s*1000\b|\bs1000\b/.test(combined) ||
      /\b(malaysia\s+open|all\s+england(\s+open)?|indonesia\s+open|china\s+open|denmark\s+open)\b/.test(
        combined,
      )
    ) {
      if (prizeNum >= 2500000) return 'G2L2_500K';
      if (prizeNum >= 2250000) return 'G2L2_250K';
      return 'G2L2';
    }
    if (/\basia(n)?\s+(badminton\s+)?championships\b/.test(combined)) return 'G2L2';

    // Super 750 (5 events, base $1,100,000 -> +$250K >= $1,350,000, +$500K >= $1,600,000):
    // India Open, Hong Kong Open, Japan Open, French Open, China Masters
    if (
      /\bsuper\s*750\b|\bs750\b/.test(combined) ||
      /\b(india\s+open|hong\s+kong\s+open|japan\s+open|french\s+open|china\s+masters)\b/.test(
        combined,
      )
    ) {
      if (prizeNum >= 1600000) return 'G2L3_500K';
      if (prizeNum >= 1350000) return 'G2L3_250K';
      return 'G2L3';
    }

    // Super 500 (9 events, base $560,000) & European Championships:
    // Indonesia Masters, German Open, Korea Open, Singapore Open, Thailand Open, Malaysia Masters, Arctic Open, Japan Masters, Australian Open
    if (
      /\bsuper\s*500\b|\bs500\b/.test(combined) ||
      /\beuropean\s+(badminton\s+)?championships\b/.test(combined) ||
      /\b(indonesia\s+masters|german\s+open|korea\s+open|singapore\s+open|thailand\s+open|malaysia\s+masters|arctic\s+open|japan\s+masters|kumamoto\s+masters|australian\s+(badminton\s+)?open)\b/.test(
        combined,
      )
    ) {
      return 'G2L4';
    }

    // Super 300 (8 events, base $290,000) & Pan Am Championships:
    // Thailand Masters, Swiss Open, Orléans Masters, Taipei Open, Canada Open, U.S. Open, Hylo Open, Macau Open
    if (
      /\bsuper\s*300\b|\bs300\b/.test(combined) ||
      /\bpan\s+am(erican)?\s+(individual\s+|badminton\s+)?championships\b/.test(combined) ||
      /\b(thailand\s+masters|swiss\s+open|orleans\s+masters|orléans\s+masters|taipei\s+open|chinese\s+taipei\s+open|canada\s+open|us\s+open|u\.s\.\s+open|hylo\s+open|macau\s+open|korea\s+masters|spain\s+masters|new\s+zealand\s+open)\b/.test(
        combined,
      )
    ) {
      return 'G2L5';
    }

    if (/\b(restricted\s+entry|grade\s*4|regional\s+closed)\b/.test(combined)) {
      return 'G4';
    }
  } else {
    // 2026 V6.0 BWF World Tour structure (effective < 2027-01-01 — zero change for 2026 rankings)
    // Explicit Super 100 tournaments first so "Baoji China Masters" / "Malaysia Super 100" / "Kudus Indonesia Masters" never misclassify
    if (
      /\bsuper\s*100\b|\bs100\b/.test(combined) ||
      /\b(baoji\s+china\s+masters|ruichang\s+china\s+masters|kaohsiung\s+masters|al\s+ain\s+masters|guwahati\s+masters|odisha\s+masters|vietnam\s+open|indonesia\s+(masters\s+)?super\s*100|(kudus|pontianak|medan|surabaya|pekanbaru|malang)\s+indonesia\s+masters|indonesia\s+masters\s+(i|ii)\b|malaysia\s+super\s*100|abu\s+dhabi\s+masters)\b/.test(
        combined,
      )
    ) {
      return 'G2L6';
    }

    // Super 1000 & Grade 2 Level 2 (Asian Championships)
    if (
      /\bsuper\s*1000\b|\bs1000\b/.test(combined) ||
      /\b(malaysia\s+open|all\s+england(\s+open)?|indonesia\s+open|china\s+open)\b/.test(combined)
    ) {
      if (prizeNum >= 1950000) return 'G2L2_500K';
      if (prizeNum >= 1700000) return 'G2L2_250K';
      return 'G2L2';
    }
    if (/\basia(n)?\s+(badminton\s+)?championships\b/.test(combined)) return 'G2L2';

    // Super 750
    if (
      /\bsuper\s*750\b|\bs750\b/.test(combined) ||
      /\b(india\s+open|singapore\s+open|japan\s+open|china\s+masters|denmark\s+open|french\s+open)\b/.test(
        combined,
      )
    ) {
      return 'G2L3';
    }

    // Super 500 & European Championships
    if (
      /\bsuper\s*500\b|\bs500\b/.test(combined) ||
      /\beuropean\s+(badminton\s+)?championships\b/.test(combined) ||
      /\b(indonesia\s+masters|thailand\s+open|malaysia\s+masters|hong\s+kong\s+open|korea\s+open|arctic\s+open|hylo\s+open|japan\s+masters|kumamoto\s+masters|australian\s+(badminton\s+)?open)\b/.test(
        combined,
      )
    ) {
      return 'G2L4';
    }

    // Super 300 & Pan Am Championships
    if (
      /\bsuper\s*300\b|\bs300\b/.test(combined) ||
      /\bpan\s+am(erican)?\s+(individual\s+|badminton\s+)?championships\b/.test(combined) ||
      /\b(syed\s+modi|thailand\s+masters|german\s+open|orleans\s+masters|orléans\s+masters|swiss\s+open|taipei\s+open|chinese\s+taipei\s+open|us\s+open|u\.s\.\s+open|canada\s+open|macau\s+open|korea\s+masters|spain\s+masters|new\s+zealand\s+open)\b/.test(
        combined,
      )
    ) {
      return 'G2L5';
    }
  }

  // Grade 3: Explicit tier labels take precedence over tournament-name heuristics
  // (e.g. "Vietnam International Series" must classify as G3_IS, not G3_IC)
  const levelLower = levelHint.toLowerCase().trim();
  if (/\binternational\s+challenge\b/.test(combined) || levelLower === 'ic') {
    return 'G3_IC';
  }
  if (/\bfuture\s+series\b/.test(combined) || levelLower === 'fs') {
    return 'G3_FS';
  }
  if (/\binternational\s+series\b/.test(combined) || levelLower === 'is') {
    return 'G3_IS';
  }

  // Grade 3 fallbacks when explicit tier label is omitted
  if (
    /\b(toyota\s+(chiang\s+mai|thailand|international)|oceania\s+championships|african?\s+championships|azerbaijan\s+international|scottish\s+open|irish\s+open|polish\s+open|osaka\s+international|india\s+international|vietnam\s+international|iran\s+fajr|saipan\s+international|lagos\s+international|bendigo\s+international|sydney\s+international|canadian\s+international)\b/.test(
      combined,
    )
  ) {
    return 'G3_IC';
  }

  if (
    /\b(slovak\s+open|el\s+salvador\s+international|south\s+africa\s+international|iceland\s+international)\b/.test(
      combined,
    )
  ) {
    return 'G3_FS';
  }

  if (
    /\b(welsh\s+international|swedish\s+open|estonian\s+international|portuguese\s+international|dutch\s+international|slovenia\s+international|slovenian\s+open|austrian\s+open)\b/.test(
      combined,
    )
  ) {
    return 'G3_IS';
  }

  return 'G3_IS';
}

export function getPointsForFinish(
  gradeCode: BwfGradeCode,
  finishIndex: number,
  dateOrYear?: string | number | null,
): number {
  const row = getBwfPointsRow(gradeCode, dateOrYear);
  const clamped = Math.max(0, Math.min(row.points.length - 1, finishIndex));
  return row.points[clamped];
}

function finishIndexToLabel(finishIndex: number, isOngoing: boolean): string {
  switch (finishIndex) {
    case 0:
      return 'Champion';
    case 1:
      return isOngoing ? 'Finalist (min. RU)' : 'Runner-up';
    case 2:
      return isOngoing ? 'Semifinalist' : 'SF (3–4)';
    case 3:
      return isOngoing ? 'Quarterfinalist' : 'QF (5–8)';
    case 4:
      return 'R16 (9–16)';
    case 5:
      return 'R32 (17–32)';
    case 6:
      return 'R64 (33–64)';
    default:
      return 'R128 / Qual.';
  }
}

// ============================================================================
// STEP 1: PRIMARY CHECK OF corporate.bwfbadminton.com/events/calendar/{year}
// ============================================================================

interface BwfDirectTournament {
  name: string;
  startDate: string;
  endDate: string;
  detailUrl: string;
  resultsUrl: string;
  gradeHint: string;
}

async function tryFetchBwfCorporateCalendar(
  window: TournamentWeekWindow,
): Promise<{ reachable: boolean; tournaments: BwfDirectTournament[] }> {
  try {
    const res = await fetch(window.bwfCalendarUrl, {
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) {
      return { reachable: false, tournaments: [] };
    }

    const html = await res.text();
    if (/Just a moment\.\.\.|cf-browser-verification|challenge-platform/i.test(html)) {
      return { reachable: false, tournaments: [] };
    }

    // Parse official BWF calendar links if non-Cloudflare environment allows direct access
    const tournaments: BwfDirectTournament[] = [];
    const linkRegex = /href="(https?:\/\/[^"]*bwf[^"]*tournament[^"]*)"[^>]*>([^<]+)</gi;
    let m: RegExpExecArray | null;
    while ((m = linkRegex.exec(html)) !== null) {
      const detailUrl = m[1].trim();
      const name = decodeHtmlEntities(m[2]);
      if (!name || isExcludedNonWorldRankingEvent(name)) continue;
      const baseClean = detailUrl.replace(/\/+$/, '');
      tournaments.push({
        name,
        startDate: window.weekStart,
        endDate: window.weekEnd,
        detailUrl,
        resultsUrl: `${baseClean}/results/${window.todayIso}`,
        gradeHint: '',
      });
    }

    return { reachable: true, tournaments };
  } catch {
    return { reachable: false, tournaments: [] };
  }
}

// ============================================================================
// STEP 2: WIKIPEDIA BWF SEASON METADATA (CURRENT WEEK GRADES + 52W-AGO EXPIRING)
// ============================================================================

interface WikiSeasonEventMeta {
  name: string;
  host: string;
  venue: string;
  level: string;
  prizeMoney: string | null;
  gradeCode: BwfGradeCode;
  startDate: string;
  endDate: string;
  wikiUrl: string;
  drawPageTitle: string | null;
}

const MONTH_MAP: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

function formatWikiMondayLabel(mondayIso: string): string {
  const [y, m, d] = mondayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDate();
  const monthName = dt.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  return `${dayNum} ${monthName}`;
}

function parseWikiDateRange(
  raw: string,
  year: number,
  fallbackStart: string,
  fallbackEnd: string,
): { startDate: string; endDate: string } {
  // e.g. "24–29 November" or "25 November – 30 November"
  const sameMonth = raw.match(/(\d{1,2})\s*[–-]\s*(\d{1,2})\s+([A-Za-z]+)/);
  if (sameMonth) {
    const mo = MONTH_MAP[sameMonth[3].toLowerCase()];
    if (mo) {
      const mStr = String(mo).padStart(2, '0');
      return {
        startDate: `${year}-${mStr}-${sameMonth[1].padStart(2, '0')}`,
        endDate: `${year}-${mStr}-${sameMonth[2].padStart(2, '0')}`,
      };
    }
  }
  const crossMonth = raw.match(/(\d{1,2})\s+([A-Za-z]+)\s*[–-]\s*(\d{1,2})\s+([A-Za-z]+)/);
  if (crossMonth) {
    const m1 = MONTH_MAP[crossMonth[2].toLowerCase()];
    const m2 = MONTH_MAP[crossMonth[4].toLowerCase()];
    if (m1 && m2) {
      return {
        startDate: `${year}-${String(m1).padStart(2, '0')}-${crossMonth[1].padStart(2, '0')}`,
        endDate: `${year}-${String(m2).padStart(2, '0')}-${crossMonth[3].padStart(2, '0')}`,
      };
    }
  }
  return { startDate: fallbackStart, endDate: fallbackEnd };
}

function cleanWikiText(raw: string): string {
  return raw
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/''+/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const wikiSeasonWikitextCache = new Map<number, { wt: string; expiresAt: number }>();

async function fetchWikiSeasonWikitext(year: number): Promise<string> {
  const cached = wikiSeasonWikitextCache.get(year);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.wt;
  }
  const pageTitle = `${year}_BWF_season`;
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': WIKI_USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return '';
  const json = (await res.json()) as { parse?: { wikitext?: { '*'?: string } } };
  const wt = json.parse?.wikitext?.['*'] ?? '';
  if (wt) {
    wikiSeasonWikitextCache.set(year, { wt, expiresAt: Date.now() + 15 * 60 * 1000 });
  }
  return wt;
}

async function fetchWikiSeasonWeekMeta(
  year: number,
  mondayIso: string,
  sundayIso: string,
): Promise<{ events: WikiSeasonEventMeta[]; rawWeekBlock: string }> {
  try {
    const pageTitle = `${year}_BWF_season`;
    const wt = await fetchWikiSeasonWikitext(year);
    if (!wt) return { events: [], rawWeekBlock: '' };

    const mondayLabel = formatWikiMondayLabel(mondayIso); // e.g. "23 November"
    const escapedLabel = mondayLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const weekStartRegex = new RegExp(`rowspan="\\d+"\\s*\\|\\s*${escapedLabel}\\b`, 'i');
    const match = weekStartRegex.exec(wt);
    if (!match) return { events: [], rawWeekBlock: '' };

    const after = wt.slice(match.index);
    // Find the next week's rowspan block (usually rowspan="10"|"20"|"30"|"40"|"50" followed by a date)
    const nextWeekRegex = /\n\|-\s*valign="top"\s*\n\|\s*rowspan="\d+"\s*\|\s*\d{1,2}\s+[A-Z][a-z]+/;
    const nextMatch = nextWeekRegex.exec(after.slice(40));
    const weekBlock = nextMatch ? after.slice(0, nextMatch.index + 40) : after.slice(0, 12000);

    // Split individual tournament blocks (each starts with bgcolor="#..." rowspan="10" |)
    const chunks = weekBlock.split(/bgcolor="#[A-Fa-f0-9]{6}"\s+rowspan="10"\s*\|/);
    const events: WikiSeasonEventMeta[] = [];

    for (let i = 1; i < chunks.length; i++) {
      const chunk = chunks[i];
      const metaPart = (chunk.split(/\n\|\s*(?:'''|\{\{flag)/)[0] ?? chunk.slice(0, 800)).trim();
      const firstLine = metaPart.split('\n')[0] ?? '';

      const titleLinkMatch = firstLine.match(/'''\[\[(?:[^|\]]+\|)?([^\]]+)\]\]'''/);
      const name = titleLinkMatch
        ? titleLinkMatch[1].trim()
        : cleanWikiText(firstLine.split('*')[0] ?? '');
      if (!name || isExcludedNonWorldRankingEvent(name)) continue;

      const drawLinkMatch = firstLine.match(/\(\[\[([^|\]]+)(?:\|[^\]]+)?\]\]\)/);
      const drawPageTitle = drawLinkMatch ? drawLinkMatch[1].trim() : null;

      const datesMatch = metaPart.match(/\*'''Dates:'''\s*([^\n*]+)/i);
      const hostMatch = metaPart.match(/\*'''Host:'''\s*([^\n*]+)/i);
      const venueMatch = metaPart.match(/\*'''Venue:'''\s*([^\n*]+)/i);
      const levelMatch = metaPart.match(/\*'''Level:'''\s*([^\n*]+)/i);
      const prizeMatch = metaPart.match(/\*'''Prize:'''\s*([^\n*]+)/i);

      const level = levelMatch ? cleanWikiText(levelMatch[1]) : 'International Series';
      const prizeMoney = prizeMatch ? cleanWikiText(prizeMatch[1]) : null;
      const { startDate, endDate } = parseWikiDateRange(
        datesMatch ? datesMatch[1] : '',
        year,
        mondayIso,
        sundayIso,
      );

      events.push({
        name,
        host: hostMatch ? cleanWikiText(hostMatch[1]) : '',
        venue: venueMatch ? cleanWikiText(venueMatch[1]) : '',
        level,
        prizeMoney,
        gradeCode: classifyBwfGrade(name, level, prizeMoney ?? '', startDate),
        startDate,
        endDate,
        wikiUrl: `https://en.wikipedia.org/wiki/${pageTitle}`,
        drawPageTitle,
      });
    }

    return { events, rawWeekBlock: weekBlock };
  } catch {
    return { events: [], rawWeekBlock: '' };
  }
}

/**
 * Parse BOTH:
 * 1) Full draw results from 52 weeks ago (Clause 2.2 expiring points — Champion, Finalist, SF, QF, R16, R32)
 *    plus Winner/Runner-up fallback for events without draw pages.
 * 2) Still-active World Tour draw results from the remainder of the previous calendar year
 *    (strictly after the expiring week through Dec 31 of prevYear) so the 52-week rolling window
 *    for every player is complete even when player profile tabs only show the current calendar year.
 */
async function fetchPrevYearRollingWindow(window: TournamentWeekWindow): Promise<{
  expiringByDiscipline: Record<DisciplineCode, ExpiringResult[]>;
  prevYearActiveByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]>;
}> {
  const expiringByDiscipline: Record<DisciplineCode, ExpiringResult[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };
  const prevYearActiveByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };

  try {
    // 52 weeks = 364 days prior to Monday
    const [y, m, d] = window.weekStart.split('-').map(Number);
    const prevMonday = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    prevMonday.setUTCDate(prevMonday.getUTCDate() - 364);
    const prevSunday = new Date(prevMonday);
    prevSunday.setUTCDate(prevMonday.getUTCDate() + 6);

    const prevYear = prevMonday.getUTCFullYear();
    const prevMondayIso = formatUtcIsoDate(prevMonday);
    const prevSundayIso = formatUtcIsoDate(prevSunday);

    const pageTitle = `${prevYear}_BWF_season`;
    const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': WIKI_USER_AGENT },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return { expiringByDiscipline, prevYearActiveByDiscipline };
    const json = (await res.json()) as { parse?: { wikitext?: { '*'?: string } } };
    const wt = json.parse?.wikitext?.['*'] ?? '';
    if (!wt) return { expiringByDiscipline, prevYearActiveByDiscipline };

    const mondayLabel = formatWikiMondayLabel(prevMondayIso);
    const escapedLabel = mondayLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const weekStartRegex = new RegExp(`rowspan="\\d+"\\s*\\|\\s*${escapedLabel}\\b`, 'i');
    const match = weekStartRegex.exec(wt);
    if (!match) return { expiringByDiscipline, prevYearActiveByDiscipline };

    const after = wt.slice(match.index);
    const nextWeekRegex = /\n\|-\s*valign="top"\s*\n\|\s*rowspan="\d+"\s*\|\s*\d{1,2}\s+[A-Z][a-z]+/;
    const nextMatch = nextWeekRegex.exec(after.slice(40));
    const expiringWeekBlock = nextMatch ? after.slice(0, nextMatch.index + 40) : after.slice(0, 12000);
    const remainingYearBlock = nextMatch ? after.slice(nextMatch.index + 40) : '';

    const discOrder: DisciplineCode[] = ['MS', 'WS', 'MD', 'WD', 'XD'];

    // --- PART A: EXPIRING WEEK (52 weeks ago) ---
    const expChunks = expiringWeekBlock.split(/bgcolor="#[A-Fa-f0-9]{6}"\s+rowspan="10"\s*\|/);
    const expiringDrawTasks: Array<{
      tournamentName: string;
      gradeCode: BwfGradeCode;
      drawPageTitle: string;
      startDate: string;
      endDate: string;
    }> = [];

    for (let i = 1; i < expChunks.length; i++) {
      const chunk = expChunks[i];
      const firstLine = (chunk.trimStart().split('\n')[0] ?? '').trim();
      const titleMatch = firstLine.match(/'''\[\[(?:[^|\]]+\|)?([^\]]+)\]\]'''/);
      const drawLinkMatch = firstLine.match(/\(\[\[([^|\]]+)(?:\|[^\]]+)?\]\]\)/);
      const levelMatch = chunk.match(/\*'''Level:'''\s*([^\n*]+)/i);
      const prizeMatch = chunk.match(/\*'''Prize:'''\s*([^\n*]+)/i);
      const tournamentName = titleMatch ? titleMatch[1].trim() : '';
      if (!tournamentName || isExcludedNonWorldRankingEvent(tournamentName)) continue;

      const gradeCode = classifyBwfGrade(
        tournamentName,
        levelMatch ? cleanWikiText(levelMatch[1]) : '',
        prizeMatch ? cleanWikiText(prizeMatch[1]) : '',
        prevMondayIso,
      );

      if (drawLinkMatch) {
        expiringDrawTasks.push({
          tournamentName: `${prevYear} ${tournamentName}`,
          gradeCode,
          drawPageTitle: drawLinkMatch[1].trim(),
          startDate: prevMondayIso,
          endDate: prevSundayIso,
        });
        continue;
      }

      // Fallback for lower-tier events without draw pages: extract Winner & Runner-up rows
      const winnerRunnerPairs: Array<{ winner: string; runnerUp: string }> = [];
      const rowSegments = chunk.split(/\n\|-\s*(?:valign="top")?\s*\n/);
      for (const seg of rowSegments) {
        if (/colspan="2"|'''Score:'''/i.test(seg)) continue;
        const cells = seg
          .split(/\n\|\s*(?=(?:'''|\{\{flag))/)
          .filter((c) => /\{\{flag/i.test(c));
        if (cells.length >= 2) {
          const extractNames = (cell: string) =>
            [...cell.matchAll(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g)]
              .map((lm) => lm[1].trim())
              .filter((n) => n && !n.includes(':'))
              .join(' / ');
          const w = extractNames(cells[0]);
          const r = extractNames(cells[1]);
          if (w || r) winnerRunnerPairs.push({ winner: w, runnerUp: r });
        }
      }

      for (let dIdx = 0; dIdx < Math.min(5, winnerRunnerPairs.length); dIdx++) {
        const disc = discOrder[dIdx];
        const pair = winnerRunnerPairs[dIdx];
        if (pair.winner) {
          expiringByDiscipline[disc].push({
            competitorName: pair.winner,
            normalizedKey: normalizePlayerKey(pair.winner),
            tokenKey: sortedTokensKey(pair.winner),
            discipline: disc,
            tournamentName: `${prevYear} ${tournamentName}`,
            expiringPoints: getPointsForFinish(gradeCode, 0, prevMondayIso),
            lastYearFinish: 'Defending Champion',
            resultUrl: `https://en.wikipedia.org/wiki/${pageTitle}`,
          });
        }
        if (pair.runnerUp) {
          expiringByDiscipline[disc].push({
            competitorName: pair.runnerUp,
            normalizedKey: normalizePlayerKey(pair.runnerUp),
            tokenKey: sortedTokensKey(pair.runnerUp),
            discipline: disc,
            tournamentName: `${prevYear} ${tournamentName}`,
            expiringPoints: getPointsForFinish(gradeCode, 1, prevMondayIso),
            lastYearFinish: 'Defending Finalist',
            resultUrl: `https://en.wikipedia.org/wiki/${pageTitle}`,
          });
        }
      }
    }

    // --- PART B: STILL-ACTIVE REMAINING PREV-YEAR WORLD TOUR EVENTS (after expiring week through Dec 31) ---
    const activePrevDrawTasks: Array<{
      tournamentName: string;
      gradeCode: BwfGradeCode;
      drawPageTitle: string;
    }> = [];

    if (remainingYearBlock && prevYear < window.year) {
      const remChunks = remainingYearBlock.split(/bgcolor="#[A-Fa-f0-9]{6}"\s+rowspan="10"\s*\|/);
      for (let i = 1; i < remChunks.length && activePrevDrawTasks.length < 5; i++) {
        const chunk = remChunks[i];
        const firstLine = (chunk.trimStart().split('\n')[0] ?? '').trim();
        const titleMatch = firstLine.match(/'''\[\[(?:[^|\]]+\|)?([^\]]+)\]\]'''/);
        const drawLinkMatch = firstLine.match(/\(\[\[([^|\]]+)(?:\|[^\]]+)?\]\]\)/);
        if (!titleMatch || !drawLinkMatch) continue;
        const tournamentName = titleMatch[1].trim();
        if (!tournamentName || isExcludedNonWorldRankingEvent(tournamentName)) continue;

        const levelMatch = chunk.match(/\*'''Level:'''\s*([^\n*]+)/i);
        const prizeMatch = chunk.match(/\*'''Prize:'''\s*([^\n*]+)/i);
        const gradeCode = classifyBwfGrade(
          tournamentName,
          levelMatch ? cleanWikiText(levelMatch[1]) : '',
          prizeMatch ? cleanWikiText(prizeMatch[1]) : '',
          prevYear,
        );

        activePrevDrawTasks.push({
          tournamentName: `${prevYear} ${tournamentName}`,
          gradeCode,
          drawPageTitle: drawLinkMatch[1].trim(),
        });
      }
    }

    // Fetch all needed previous-year draw pages in parallel (typically 1 expiring + 2-3 still-active Dec draws)
    const [expDrawResults, activeDrawResults] = await Promise.all([
      Promise.all(
        expiringDrawTasks.map(async (task) => ({
          task,
          matchesByDisc: await fetchWikiDrawPageMatches(task.drawPageTitle, task.endDate),
        })),
      ),
      Promise.all(
        activePrevDrawTasks.map(async (task) => ({
          task,
          matchesByDisc: await fetchWikiDrawPageMatches(task.drawPageTitle, `${prevYear}-12-15`),
        })),
      ),
    ]);

    const makeDummyTournament = (
      id: string,
      name: string,
      gradeCode: BwfGradeCode,
      drawUrl: string,
    ): CurrentWeekTournament => {
      const row = getBwfPointsRow(gradeCode, prevMondayIso);
      return {
        id,
        name,
        gradeCode,
        gradeLabel: row.gradeGroup,
        levelLabel: row.levelLabel,
        host: '',
        venue: '',
        startDate: prevMondayIso,
        endDate: prevSundayIso,
        prizeMoney: null,
        winnerPoints: row.points[0],
        runnerUpPoints: row.points[1],
        semiPoints: row.points[2],
        qfPoints: row.points[3],
        bwfResultsUrl: drawUrl,
        sourceUrl: drawUrl,
        matchCount: 0,
        status: 'Completed',
        activeDisciplines: [],
      };
    };

    for (const { task, matchesByDisc } of expDrawResults) {
      const drawUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(task.drawPageTitle.replace(/ /g, '_'))}`;
      const dummyTour = makeDummyTournament(
        `exp-${slugifyTournament(task.tournamentName)}`,
        task.tournamentName,
        task.gradeCode,
        drawUrl,
      );
      for (const disc of discOrder) {
        const mList = matchesByDisc[disc];
        if (mList.length === 0) continue;
        const progress = evaluateDisciplineProgress(mList, dummyTour, disc, drawUrl);
        for (const p of progress) {
          const finishLabel =
            p.finishIndex === 0
              ? 'Defending Champion'
              : p.finishIndex === 1
                ? 'Defending Finalist'
                : p.finishIndex === 2
                  ? 'Defending Semifinalist'
                  : p.finishIndex === 3
                    ? 'Defending Quarterfinalist'
                    : `Defending ${p.roundLabel}`;
          expiringByDiscipline[disc].push({
            competitorName: p.competitorName,
            normalizedKey: p.normalizedKey,
            tokenKey: p.tokenKey,
            discipline: disc,
            tournamentName: task.tournamentName,
            expiringPoints: p.earnedPoints,
            lastYearFinish: finishLabel,
            resultUrl: drawUrl,
          });
        }
      }
    }

    for (const { task, matchesByDisc } of activeDrawResults) {
      const drawUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(task.drawPageTitle.replace(/ /g, '_'))}`;
      const dummyTour = makeDummyTournament(
        `prev-${slugifyTournament(task.tournamentName)}`,
        task.tournamentName,
        task.gradeCode,
        drawUrl,
      );
      for (const disc of discOrder) {
        const mList = matchesByDisc[disc];
        if (mList.length === 0) continue;
        const progress = evaluateDisciplineProgress(mList, dummyTour, disc, drawUrl);
        prevYearActiveByDiscipline[disc].push(...progress);
      }
    }
  } catch {
    // Non-fatal; continue without previous-year overlay
  }

  return { expiringByDiscipline, prevYearActiveByDiscipline };
}

// ============================================================================
// STEP 3: LIVE CURRENT-WEEK TOURNAMENT RESULTS PARSER (BADONAVI)
// ============================================================================

interface BadonaviTournamentListing {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  host: string;
  detailPath: string;
}

function parseBadonaviDateRange(raw: string): { startDate: string; endDate: string } | null {
  // Formats: "2026/11/24～29" or "2026/11/28～12/03" or "2026/11/28～2026/12/03"
  const cleaned = raw.replace(/\s+/g, '').replace(/[-~～]/g, '～');
  const full = cleaned.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})～(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (full) {
    return {
      startDate: `${full[1]}-${full[2].padStart(2, '0')}-${full[3].padStart(2, '0')}`,
      endDate: `${full[4]}-${full[5].padStart(2, '0')}-${full[6].padStart(2, '0')}`,
    };
  }
  const crossMonth = cleaned.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})～(\d{1,2})\/(\d{1,2})/);
  if (crossMonth) {
    const startM = Number(crossMonth[2]);
    const endM = Number(crossMonth[4]);
    const endY = endM < startM ? Number(crossMonth[1]) + 1 : Number(crossMonth[1]);
    return {
      startDate: `${crossMonth[1]}-${crossMonth[2].padStart(2, '0')}-${crossMonth[3].padStart(2, '0')}`,
      endDate: `${endY}-${crossMonth[4].padStart(2, '0')}-${crossMonth[5].padStart(2, '0')}`,
    };
  }
  const sameMonth = cleaned.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})～(\d{1,2})/);
  if (sameMonth) {
    return {
      startDate: `${sameMonth[1]}-${sameMonth[2].padStart(2, '0')}-${sameMonth[3].padStart(2, '0')}`,
      endDate: `${sameMonth[1]}-${sameMonth[2].padStart(2, '0')}-${sameMonth[4].padStart(2, '0')}`,
    };
  }
  const single = cleaned.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (single) {
    const iso = `${single[1]}-${single[2].padStart(2, '0')}-${single[3].padStart(2, '0')}`;
    return { startDate: iso, endDate: iso };
  }
  return null;
}

const BADONAVI_MAX_CONCURRENCY = 2;
const BADONAVI_MIN_GAP_MS = 140;
let badonaviInFlight = 0;
let badonaviLastStartMs = 0;
const badonaviQueue: Array<() => void> = [];

async function acquireBadonaviSlot(): Promise<void> {
  if (badonaviInFlight >= BADONAVI_MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => badonaviQueue.push(resolve));
  }
  badonaviInFlight += 1;
  const now = Date.now();
  const waitMs = Math.max(0, badonaviLastStartMs + BADONAVI_MIN_GAP_MS - now);
  badonaviLastStartMs = now + waitMs;
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

function releaseBadonaviSlot(): void {
  badonaviInFlight = Math.max(0, badonaviInFlight - 1);
  const next = badonaviQueue.shift();
  if (next) next();
}

export async function fetchBadonavi(url: string, timeoutMs = 9000): Promise<Response> {
  await acquireBadonaviSlot();
  try {
    return await fetch(url, {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } finally {
    releaseBadonaviSlot();
  }
}

async function discoverBadonaviCurrentWeekTournaments(
  window: TournamentWeekWindow,
): Promise<BadonaviTournamentListing[]> {
  const found: BadonaviTournamentListing[] = [];
  const seenIds = new Set<string>();

  for (const offset of [0, 5, 10, 15]) {
    const url =
      offset === 0
        ? 'https://en.badminton-navi.net/matches'
        : `https://en.badminton-navi.net/matches/index/${offset}`;
    try {
      const res = await fetchBadonavi(url, 8000);
      if (!res.ok) break;
      const html = await res.text();

      // Split into tournament cards by dayTtl heading
      const cardSources = html.split(/<div class="dayTtl">/i).slice(1);

      let oldestEndInPage = '9999-99-99';

      for (const block of cardSources) {
        const titleMatch = block.match(/href="(\/matches\/detail\/(\d+))"[^>]*>([\s\S]*?)<\/a>/i);
        if (!titleMatch) continue;
        const detailPath = titleMatch[1];
        const id = titleMatch[2];
        const name = decodeHtmlEntities(titleMatch[3].replace(/<[^>]+>/g, ''));
        if (!name || seenIds.has(id)) continue;

        const timeMatch = block.match(/Time<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i);
        const placeMatch = block.match(/Place<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i);
        const parsedRange = timeMatch
          ? parseBadonaviDateRange(decodeHtmlEntities(timeMatch[1].replace(/<[^>]+>/g, '')))
          : null;
        if (!parsedRange) continue;

        if (parsedRange.endDate < oldestEndInPage) {
          oldestEndInPage = parsedRange.endDate;
        }

        if (isExcludedNonWorldRankingEvent(name)) continue;

        if (datesOverlap(parsedRange.startDate, parsedRange.endDate, window.weekStart, window.weekEnd)) {
          seenIds.add(id);
          found.push({
            id,
            name,
            startDate: parsedRange.startDate,
            endDate: parsedRange.endDate,
            host: placeMatch
              ? decodeHtmlEntities(placeMatch[1].replace(/<[^>]+>/g, ''))
              : '',
            detailPath,
          });
        }
      }

      // Stop scanning older pages once we've moved completely before the Monday of current week
      if (oldestEndInPage < window.weekStart) {
        break;
      }
    } catch {
      break;
    }
  }

  return found;
}

function mapEventHeaderToDiscipline(header: string): DisciplineCode | null {
  const lower = header.toLowerCase();
  if (/u1[13579]|u2[13]|junior/.test(lower)) return null;
  if (lower.includes("women's singles") || lower.includes('women singles')) return 'WS';
  if (lower.includes("women's doubles") || lower.includes('women doubles')) return 'WD';
  if (lower.includes('mixed doubles')) return 'XD';
  if (/\bmen'?s\s+singles\b|\bmen\s+singles\b/.test(lower)) return 'MS';
  if (/\bmen'?s\s+doubles\b|\bmen\s+doubles\b/.test(lower)) return 'MD';
  return null;
}

function parseRoundTier(roundRaw: string): number {
  const lower = roundRaw.toLowerCase().trim();
  if (/qualif/i.test(lower)) return 7;
  if (/^final$|\bfinals\b/i.test(lower) && !/semi|quarter/i.test(lower)) return 0;
  if (/semi/i.test(lower)) return 1;
  if (/quarter/i.test(lower)) return 2;
  if (/\b16\b|third round|\bround\s*3\b|best\s*16/i.test(lower)) return 3;
  if (/\b32\b|second round|\bround\s*2\b|best\s*32/i.test(lower)) return 4;
  if (/\b64\b|first round|\bround\s*1\b|best\s*64/i.test(lower)) return 5;
  if (/\b128\b|best\s*128/i.test(lower)) return 6;
  return 5;
}

function parseBadonaviResultSections(html: string): ParsedMatch[] {
  const matches: ParsedMatch[] = [];
  const listMatch = html.match(/<div class="resultList">([\s\S]*?)(?:<div class="pager"|<\/div>\s*<\/div>\s*<\/div>)/i);
  const body = listMatch ? listMatch[1] : html;
  const sections = body.match(/<section>[\s\S]*?<\/section>/gi) ?? [];

  for (const sec of sections) {
    const roundMatch = sec.match(/<div class="text-left"[^>]*>[\s\S]*?<b>([\s\S]*?)<\/b>/i);
    const dateMatch = sec.match(/(\d{4}-\d{2}-\d{2})/);
    const roundRaw = roundMatch ? decodeHtmlEntities(roundMatch[1].replace(/<[^>]+>/g, '')) : '';
    const matchDate = dateMatch ? dateMatch[1] : '';

    const leftMatch = sec.match(/<div class="playerLeft[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<div class="resultInfo/i);
    const infoMatch = sec.match(/<div class="resultInfo[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<div class="playerRight/i);
    const rightMatch = sec.match(/<div class="playerRight[^"]*"[^>]*>([\s\S]*?)<\/section>/i);

    if (!leftMatch || !rightMatch) continue;

    const extractSide = (sideHtml: string) => {
      const names = [...sideHtml.matchAll(/<h3[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/gi)]
        .map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')))
        .filter(Boolean);
      const countryMatch = sideHtml.match(/<p[^>]*>\s*([A-Za-z\s.&'-]+?)(?:<br|<\/p>)/i);
      const country = countryMatch ? decodeHtmlEntities(countryMatch[1]) : '';
      return { names, country };
    };

    const left = extractSide(leftMatch[1]);
    const right = extractSide(rightMatch[1]);
    if (left.names.length === 0 || right.names.length === 0) continue;

    // Extract game scores and who won
    const infoHtml = infoMatch ? infoMatch[1] : '';
    const gameCounts = [...infoHtml.matchAll(/<p[^>]*>[\s\S]*?(\d+)[\s\S]*?<\/p>/gi)].map((m) =>
      Number(m[1]),
    );
    const setScores = [...infoHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
      .map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s*-\s*/g, '-'))
      .filter((s) => /\d+-\d+/.test(s));

    const leftGames = gameCounts[0] ?? 0;
    const rightGames = gameCounts[1] ?? 0;
    const isWalkover =
      /walkover|w\.o\.|retired|ret\./i.test(sec) || (leftGames === 0 && rightGames === 0 && setScores.length === 0);

    // If match has not started / no score recorded at all and no winner indicated, skip
    const leftWon = leftGames >= rightGames;
    if (leftGames === 0 && rightGames === 0 && !/<em>/.test(infoHtml) && !isWalkover) {
      continue;
    }

    matches.push({
      roundRaw: roundRaw || 'Main Draw',
      roundTier: parseRoundTier(roundRaw),
      matchDate,
      winnerNames: leftWon ? left.names : right.names,
      loserNames: leftWon ? right.names : left.names,
      winnerCountry: leftWon ? left.country : right.country,
      loserCountry: leftWon ? right.country : left.country,
      score: setScores.join(', ') || (isWalkover ? 'Walkover' : `${leftGames}-${rightGames}`),
      isWalkover,
    });
  }

  return matches;
}

async function fetchAllMatchesForEvent(
  eventPath: string,
  maxPages = 8,
): Promise<ParsedMatch[]> {
  const allMatches: ParsedMatch[] = [];
  const seenOffsets = new Set<number>([0]);

  const firstUrl = `https://en.badminton-navi.net${eventPath}`;
  const firstRes = await fetchBadonavi(firstUrl, 8000);
  if (!firstRes.ok) return [];
  const firstHtml = await firstRes.text();
  allMatches.push(...parseBadonaviResultSections(firstHtml));

  // Discover pagination offsets (/10, /20, /30...)
  const escapedPath = eventPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pageRegex = new RegExp(`href="${escapedPath}/(\\d+)"`, 'gi');
  const offsets: number[] = [];
  let pm: RegExpExecArray | null;
  while ((pm = pageRegex.exec(firstHtml)) !== null) {
    const off = Number(pm[1]);
    if (Number.isFinite(off) && off > 0 && !seenOffsets.has(off)) {
      seenOffsets.add(off);
      offsets.push(off);
    }
  }
  offsets.sort((a, b) => a - b);

  // Fetch up to (maxPages - 1) additional pages politely via shared Badonavi rate-limiter
  const extraOffsets = offsets.slice(0, Math.max(0, maxPages - 1));
  for (const off of extraOffsets) {
    try {
      const r = await fetchBadonavi(`https://en.badminton-navi.net${eventPath}/${off}`, 8000);
      if (!r.ok) break;
      const pageMatches = parseBadonaviResultSections(await r.text());
      allMatches.push(...pageMatches);
    } catch {
      break;
    }
  }

  return allMatches;
}

async function fetchBadonaviTournamentMatches(
  listing: BadonaviTournamentListing,
  maxPages = 8,
): Promise<{
  matchesByDisc: Record<DisciplineCode, ParsedMatch[]>;
  eventUrlByDisc: Partial<Record<DisciplineCode, string>>;
}> {
  const matchesByDisc: Record<DisciplineCode, ParsedMatch[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };
  const eventUrlByDisc: Partial<Record<DisciplineCode, string>> = {};

  try {
    const detailRes = await fetchBadonavi(`https://en.badminton-navi.net${listing.detailPath}`, 8000);
    if (!detailRes.ok) return { matchesByDisc, eventUrlByDisc };

    const detailHtml = await detailRes.text();
    const h2Regex = /<h2[^>]*id="(\d+)"[^>]*>([\s\S]*?)<\/h2>/gi;
    const eventLinks: Array<{ discipline: DisciplineCode; eventPath: string }> = [];
    let hm: RegExpExecArray | null;
    while ((hm = h2Regex.exec(detailHtml)) !== null) {
      const eventId = hm[1];
      const titleText = decodeHtmlEntities(hm[2].replace(/<[^>]+>/g, ''));
      const disc = mapEventHeaderToDiscipline(titleText);
      if (!disc) continue;
      const eventPath = `/matches/result/${listing.id}/${eventId}`;
      if (!eventLinks.some((e) => e.discipline === disc)) {
        eventLinks.push({ discipline: disc, eventPath });
      }
    }

    for (const { discipline, eventPath } of eventLinks) {
      const matches = await fetchAllMatchesForEvent(eventPath, maxPages);
      if (matches.length > 0) {
        matchesByDisc[discipline] = matches;
        eventUrlByDisc[discipline] = `https://en.badminton-navi.net${eventPath}`;
      }
    }
  } catch {
    // Non-fatal
  }

  return { matchesByDisc, eventUrlByDisc };
}

/**
 * Compute every competitor's achieved BWF Section 5.3.3.1 V6.0 round & points
 * from the completed matches of a tournament discipline.
 *
 * Rules applied:
 * - Winning Final (roundTier 0) => finishIndex 0 (Winner)
 * - Losing Final (roundTier 0) => finishIndex 1 (Runner-up)
 * - Winning Semi-final (roundTier 1) => guaranteed at least finishIndex 1 (Finalist)
 * - Losing Semi-final (roundTier 1) => finishIndex 2 (3–4)
 * - Winning Quarter-final (roundTier 2) => guaranteed at least finishIndex 2 (SF)
 * - Losing Quarter-final (roundTier 2) => finishIndex 3 (5–8)
 * - Winning R16 (roundTier 3) => guaranteed at least finishIndex 3 (QF)
 * - Losing R16 (roundTier 3) => finishIndex 4 (9–16)
 * - Winning R32 (roundTier 4) => guaranteed at least finishIndex 4 (R16)
 * - Losing R32 (roundTier 4) => finishIndex 5 (17–32)
 * - Losing R64 (roundTier 5) => finishIndex 6 (33–64)
 * - Qualification match losses (roundTier 7) => finishIndex 6/7 (no main draw points beyond Q)
 * - Clause 4.2.1/4.2.3: Winning at least 1 match guarantees the next round's minimum points.
 */
function isPlaceholderCompetitorName(name: string): boolean {
  const cleaned = name.trim().toLowerCase();
  if (cleaned.length < 2) return true;
  return /^(bye|tbd|tba|n\/a|unknown|qualifier|qual\.?|q\d+|a[12]|b[12]|winner\b|loser\b|walkover|w\.?o\.?|\?+)$/i.test(
    cleaned,
  );
}

function roundTierToShortLabel(roundTier: number): string {
  switch (roundTier) {
    case 0:
      return 'Final';
    case 1:
      return 'SF';
    case 2:
      return 'QF';
    case 3:
      return 'R16';
    case 4:
      return 'R32';
    case 5:
      return 'R64';
    default:
      return 'R128';
  }
}

export function evaluateDisciplineProgress(
  matches: ParsedMatch[],
  tournament: CurrentWeekTournament,
  discipline: DisciplineCode,
  eventResultUrl: string,
): PlayerTournamentProgress[] {
  const tournamentDateRef = tournament.startDate || tournament.endDate || tournament.name;
  const is2027 = isBwf2027RulesEffective(tournamentDateRef);
  const wtfPts = getWtfStagePoints(tournamentDateRef);
  const gradeRow = getBwfPointsRow(tournament.gradeCode, tournamentDateRef);
  const isWorldTourFinals = tournament.gradeCode === 'G2L1';
  const is2027Super1000Singles =
    is2027 &&
    (discipline === 'MS' || discipline === 'WS') &&
    (tournament.gradeCode === 'G2L2' ||
      tournament.gradeCode === 'G2L2_250K' ||
      tournament.gradeCode === 'G2L2_500K') &&
    !/asia/i.test(tournament.name);

  const byCompetitor = new Map<
    string,
    {
      name: string;
      country: string;
      bestFinishIndex: number;
      matchesWon: number;
      matchesLost: number;
      wonFinal: boolean;
      lostFinal: boolean;
      hasEliminatingLoss: boolean;
      lostByWalkover: boolean;
      hasDns: boolean;
      bestWinTier: number;
      bestLossTier: number;
      scheduledNextTier: number;
      groupWins: number;
      groupLosses: number;
      hasScheduledGroup: boolean;
      inKnockoutSF: boolean;
      lostKnockoutSF: boolean;
      inKnockoutStage: boolean;
    }
  >();

  const ensurePlayer = (names: string[], country: string) => {
    const cleanNames = names.filter((n) => !isPlaceholderCompetitorName(n));
    if (cleanNames.length === 0) return null;
    const displayName = cleanNames.join(' / ');
    const key = normalizePlayerKey(displayName);
    if (!key) return null;
    let rec = byCompetitor.get(key);
    if (!rec) {
      rec = {
        name: displayName,
        country,
        bestFinishIndex: 8,
        matchesWon: 0,
        matchesLost: 0,
        wonFinal: false,
        lostFinal: false,
        hasEliminatingLoss: false,
        lostByWalkover: false,
        hasDns: false,
        bestWinTier: 99,
        bestLossTier: 99,
        scheduledNextTier: 99,
        groupWins: 0,
        groupLosses: 0,
        hasScheduledGroup: false,
        inKnockoutSF: false,
        lostKnockoutSF: false,
        inKnockoutStage: false,
      };
      byCompetitor.set(key, rec);
    } else if (!rec.country && country) {
      rec.country = country;
    }
    return rec;
  };

  let minCompletedRoundTier = 99;
  let anyDisciplineChampion = false;
  let anyKnockoutStarted = false;
  let anySuper1000KnockoutStarted = false;

  interface GroupMatchStat {
    winnerKey: string;
    loserKey: string;
    groupTag: string;
    gamesW: number;
    gamesL: number;
    ptsW: number;
    ptsL: number;
    isWalkover: boolean;
  }
  const groupMatchStats: GroupMatchStat[] = [];
  const parseMatchSetStats = (
    score: string,
    isWalkover: boolean,
  ): { gamesW: number; gamesL: number; ptsW: number; ptsL: number } => {
    // Supports both 2026 3x21 (e.g. 21-15, 30-29) and 2027 3x15 (e.g. 15-10, 21-20) scoring systems
    const sets = [...score.matchAll(/(\d+)\s*[–-]\s*(\d+)/g)]
      .map((m) => [Number(m[1]), Number(m[2])] as const)
      .filter(([a, b]) => Math.max(a, b) >= 11 && Math.max(a, b) <= 35);
    if (sets.length > 0) {
      let gamesW = 0;
      let gamesL = 0;
      let ptsW = 0;
      let ptsL = 0;
      for (const [a, b] of sets) {
        ptsW += a;
        ptsL += b;
        if (a > b) gamesW += 1;
        else if (b > a) gamesL += 1;
      }
      if (gamesW >= gamesL) {
        return { gamesW, gamesL, ptsW, ptsL };
      }
      // If an upstream feed listed loser's score first, orient to winner-loser order
      return { gamesW: gamesL, gamesL: gamesW, ptsW: ptsL, ptsL: ptsW };
    }
    return isWalkover
      ? { gamesW: 0, gamesL: 0, ptsW: 0, ptsL: 0 }
      : { gamesW: 2, gamesL: 0, ptsW: 0, ptsL: 0 };
  };

  // Pass 1: Completed matches
  for (const m of matches) {
    if (m.isScheduled) continue;
    // Ignore qualification matches unless no main-draw finish exists
    const isQual = m.roundTier >= 7;

    const winner = ensurePlayer(m.winnerNames, m.winnerCountry);
    const loser = ensurePlayer(m.loserNames, m.loserCountry);

    if (!isQual) {
      const isGroupMatch =
        (isWorldTourFinals && m.roundTier >= 2) ||
        /\bgroup\b|\bround\s*robin\b|\bpool\b/i.test(m.roundRaw);
      const isMatchDns = m.isDns === true || /\bdns\b|did\s+not\s+show/i.test(m.score);

      if (m.roundTier < minCompletedRoundTier) {
        minCompletedRoundTier = m.roundTier;
      }
      if (m.roundTier <= 1) {
        anyKnockoutStarted = true;
      }
      if (is2027Super1000Singles && !isGroupMatch && m.roundTier <= 3) {
        anySuper1000KnockoutStarted = true;
      }
      if (m.roundTier === 0) {
        anyDisciplineChampion = true;
      }

      if ((isWorldTourFinals || is2027Super1000Singles) && isGroupMatch && winner && loser) {
        const wKey = normalizePlayerKey(winner.name);
        const lKey = normalizePlayerKey(loser.name);
        if (wKey && lKey && wKey !== lKey) {
          const stats = parseMatchSetStats(m.score, m.isWalkover);
          const groupTagMatch = m.roundRaw.match(/\bgroup\s+[a-z0-9]+\b/i);
          groupMatchStats.push({
            winnerKey: wKey,
            loserKey: lKey,
            groupTag: groupTagMatch ? groupTagMatch[0].toLowerCase() : '',
            ...stats,
            isWalkover: m.isWalkover,
          });
        }
      }

      if (winner) {
        winner.matchesWon += 1;
        if (isGroupMatch) {
          winner.groupWins += 1;
        } else if (is2027Super1000Singles && m.roundTier <= 3) {
          winner.inKnockoutStage = true;
        }
        if (m.roundTier <= 1) {
          winner.inKnockoutSF = true;
        }
        // Winner's minimum guaranteed finish index = roundTier (Final win=0, SF win=1, QF win=2, R16 win=3, R32 win=4)
        const winnerFinish = Math.max(0, m.roundTier);
        if (winnerFinish < winner.bestFinishIndex) {
          winner.bestFinishIndex = winnerFinish;
        }
        if (m.roundTier < winner.bestWinTier) {
          winner.bestWinTier = m.roundTier;
        }
        if (m.roundTier === 0) {
          winner.wonFinal = true;
        }
      }

      if (loser) {
        loser.matchesLost += 1;
        if (m.isWalkover) {
          loser.lostByWalkover = true;
        }
        if (isMatchDns) {
          loser.hasDns = true;
        }
        if (isGroupMatch) {
          loser.groupLosses += 1;
        } else {
          loser.hasEliminatingLoss = true;
          if (is2027Super1000Singles && m.roundTier <= 3) {
            loser.inKnockoutStage = true;
          }
        }
        if (m.roundTier === 1) {
          loser.inKnockoutSF = true;
          loser.lostKnockoutSF = true;
        }
        if (m.roundTier === 0) {
          loser.inKnockoutSF = true;
          loser.lostFinal = true;
        }
        // Loser's finish index = roundTier + 1 (Final loss=1, SF loss=2, QF loss=3, R16 loss=4, R32 loss=5)
        const loserFinish = Math.min(7, m.roundTier + 1);
        if (loserFinish < loser.bestFinishIndex) {
          loser.bestFinishIndex = loserFinish;
        }
        if (m.roundTier < loser.bestLossTier) {
          loser.bestLossTier = m.roundTier;
        }
      }
    }
  }

  const isTournamentOngoing = tournament.status !== 'Completed' && !anyDisciplineChampion;

  // Pass 2: Scheduled / upcoming main-draw matches in an ongoing tournament
  if (isTournamentOngoing) {
    for (const m of matches) {
      if (!m.isScheduled || m.roundTier >= 7) continue;
      const isGroupMatch =
        (isWorldTourFinals && m.roundTier >= 2) ||
        /\bgroup\b|\bround\s*robin\b|\bpool\b/i.test(m.roundRaw);
      const sideA = ensurePlayer(m.winnerNames, m.winnerCountry);
      const sideB = ensurePlayer(m.loserNames, m.loserCountry);
      if (m.roundTier <= 1 && (sideA || sideB)) {
        anyKnockoutStarted = true;
      }
      if (is2027Super1000Singles && !isGroupMatch && m.roundTier <= 3 && (sideA || sideB)) {
        anySuper1000KnockoutStarted = true;
      }
      if (sideA) {
        if (m.roundTier < sideA.scheduledNextTier) {
          sideA.scheduledNextTier = m.roundTier;
        }
        if (isGroupMatch) sideA.hasScheduledGroup = true;
        if (m.roundTier <= 1) sideA.inKnockoutSF = true;
        if (is2027Super1000Singles && !isGroupMatch && m.roundTier <= 3) sideA.inKnockoutStage = true;
      }
      if (sideB) {
        if (m.roundTier < sideB.scheduledNextTier) {
          sideB.scheduledNextTier = m.roundTier;
        }
        if (isGroupMatch) sideB.hasScheduledGroup = true;
        if (m.roundTier <= 1) sideB.inKnockoutSF = true;
        if (is2027Super1000Singles && !isGroupMatch && m.roundTier <= 3) sideB.inKnockoutStage = true;
      }
    }
  }

  // Determine the deepest (first) main-draw round present in this discipline
  // (e.g., tier 4 = R32 in a 32-draw => finishIndex 5; tier 5 = R64 in a 64-draw => finishIndex 6).
  let maxMainDrawTier = 4;
  for (const m of matches) {
    if (m.roundTier < 7 && m.roundTier > maxMainDrawTier) {
      maxMainDrawTier = m.roundTier;
    }
  }
  const firstRoundFinishIndex = Math.min(7, Math.max(5, maxMainDrawTier + 1));

  // Round-robin group placement using BWF GCR 16.2 (Wins -> Head-to-Head -> Game Diff -> Point Diff):
  // - For BWF World Tour Finals (G2L1): 3rd = group3rd (8,900 in 2026 / 10,050 in 2027), 4th = group4th (7,800 / 8,800).
  // - For 2027 Super 1000 Singles (48-player 16 groups of 3 -> top 1 to R16): 2nd = 17-32 (finishIndex 5), 3rd = 33-64 (finishIndex 6).
  const wtfEliminatedGroupRank = new Map<string, 3 | 4>();
  const s1000EliminatedGroupRank = new Map<string, 2 | 3>();
  const hasSuper1000GroupStage = is2027Super1000Singles && groupMatchStats.length > 0;

  if ((isWorldTourFinals || hasSuper1000GroupStage) && groupMatchStats.length > 0) {
    // Partition group players into groups via explicit groupTag or connected components of group matches
    const adj = new Map<string, Set<string>>();
    const h2hWinner = new Map<string, string>(); // `${a}|${b}` -> winnerKey
    const withdrawnKeys = new Set<string>();
    const groupStatsByKey = new Map<
      string,
      { wins: number; played: number; gameDiff: number; pointDiff: number }
    >();
    const ensureStat = (k: string) => {
      let s = groupStatsByKey.get(k);
      if (!s) {
        s = { wins: 0, played: 0, gameDiff: 0, pointDiff: 0 };
        groupStatsByKey.set(k, s);
      }
      return s;
    };

    for (const gm of groupMatchStats) {
      if (!adj.has(gm.winnerKey)) adj.set(gm.winnerKey, new Set());
      if (!adj.has(gm.loserKey)) adj.set(gm.loserKey, new Set());
      adj.get(gm.winnerKey)!.add(gm.loserKey);
      adj.get(gm.loserKey)!.add(gm.winnerKey);

      const pairKey = [gm.winnerKey, gm.loserKey].sort().join('|');
      h2hWinner.set(pairKey, gm.winnerKey);

      if (gm.isWalkover) {
        withdrawnKeys.add(gm.loserKey);
      }
      const ws = ensureStat(gm.winnerKey);
      const ls = ensureStat(gm.loserKey);
      ws.wins += 1;
      ws.played += 1;
      ws.gameDiff += gm.gamesW - gm.gamesL;
      ws.pointDiff += gm.ptsW - gm.ptsL;
      ls.played += 1;
      ls.gameDiff += gm.gamesL - gm.gamesW;
      ls.pointDiff += gm.ptsL - gm.ptsW;
    }

    const rankClusterGcr16 = (keys: string[]): string[] => {
      if (keys.length <= 1) return keys;
      if (keys.length === 2) {
        const [a, b] = keys;
        const sa = ensureStat(a);
        const sb = ensureStat(b);
        const aW = withdrawnKeys.has(a) ? 1 : 0;
        const bW = withdrawnKeys.has(b) ? 1 : 0;
        if (aW !== bW) return aW < bW ? [a, b] : [b, a];
        if (sa.wins !== sb.wins) return sa.wins > sb.wins ? [a, b] : [b, a];
        const h2h = h2hWinner.get([a, b].sort().join('|'));
        if (h2h === a) return [a, b];
        if (h2h === b) return [b, a];
        if (sa.gameDiff !== sb.gameDiff) return sa.gameDiff > sb.gameDiff ? [a, b] : [b, a];
        if (sa.pointDiff !== sb.pointDiff) return sa.pointDiff > sb.pointDiff ? [a, b] : [b, a];
        return [a, b];
      }

      // Partition by (not-withdrawn, wins) first, then resolve sub-ties by H2H (if 2) or GD -> PD
      const sortByMetric = (
        subset: string[],
        metric: (k: string) => number,
        nextLevel: (tied: string[]) => string[],
      ): string[] => {
        if (subset.length <= 1) return subset;
        if (subset.length === 2) {
          const m0 = metric(subset[0]);
          const m1 = metric(subset[1]);
          if (m0 !== m1) return m0 > m1 ? subset : [subset[1], subset[0]];
          const h2h = h2hWinner.get([...subset].sort().join('|'));
          if (h2h === subset[0]) return subset;
          if (h2h === subset[1]) return [subset[1], subset[0]];
          return nextLevel(subset);
        }
        const groups = new Map<number, string[]>();
        for (const k of subset) {
          const val = metric(k);
          const arr = groups.get(val);
          if (arr) arr.push(k);
          else groups.set(val, [k]);
        }
        const orderedVals = [...groups.keys()].sort((a, b) => b - a);
        const res: string[] = [];
        for (const v of orderedVals) {
          const bucket = groups.get(v)!;
          if (bucket.length === 1) {
            res.push(bucket[0]);
          } else if (bucket.length === 2) {
            const h2h = h2hWinner.get([...bucket].sort().join('|'));
            if (h2h === bucket[0]) res.push(bucket[0], bucket[1]);
            else if (h2h === bucket[1]) res.push(bucket[1], bucket[0]);
            else res.push(...nextLevel(bucket));
          } else {
            res.push(...nextLevel(bucket));
          }
        }
        return res;
      };

      const nonWithdrawn = keys.filter((k) => !withdrawnKeys.has(k));
      const withdrawn = keys.filter((k) => withdrawnKeys.has(k));
      const rankNonWithdrawn = sortByMetric(
        nonWithdrawn,
        (k) => ensureStat(k).wins,
        (tiedWins) =>
          sortByMetric(
            tiedWins,
            (k) => ensureStat(k).gameDiff,
            (tiedGd) =>
              sortByMetric(
                tiedGd,
                (k) => ensureStat(k).pointDiff,
                (stillTied) => stillTied,
              ),
          ),
      );
      return [...rankNonWithdrawn, ...withdrawn];
    };

    const visited = new Set<string>();
    for (const startKey of adj.keys()) {
      if (visited.has(startKey)) continue;
      const comp: string[] = [];
      const queue = [startKey];
      visited.add(startKey);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        comp.push(cur);
        for (const nxt of adj.get(cur) ?? []) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }

      const rankedGroup = rankClusterGcr16(comp);
      if (isWorldTourFinals) {
        const eliminatedInThisGroup = rankedGroup.filter((k) => {
          const rec = byCompetitor.get(k);
          return (
            rec &&
            !rec.wonFinal &&
            !rec.lostFinal &&
            !rec.inKnockoutSF &&
            !rec.lostKnockoutSF &&
            rec.bestWinTier > 1
          );
        });

        if (eliminatedInThisGroup.length >= 2) {
          wtfEliminatedGroupRank.set(eliminatedInThisGroup[0], 3);
          for (let idx = 1; idx < eliminatedInThisGroup.length; idx++) {
            wtfEliminatedGroupRank.set(eliminatedInThisGroup[idx], 4);
          }
        } else if (eliminatedInThisGroup.length === 1) {
          const onlyKey = eliminatedInThisGroup[0];
          const pos = rankedGroup.indexOf(onlyKey);
          wtfEliminatedGroupRank.set(onlyKey, pos <= 2 ? 3 : 4);
        }
      } else if (hasSuper1000GroupStage) {
        const eliminatedInThisGroup = rankedGroup.filter((k) => {
          const rec = byCompetitor.get(k);
          return rec && !rec.inKnockoutStage && !rec.wonFinal && !rec.lostFinal;
        });
        if (eliminatedInThisGroup.length >= 2) {
          // 16 groups of 3: 1st advances to R16, 2nd finishes 17-32 (finishIndex 5), 3rd finishes 33-64 (finishIndex 6)
          s1000EliminatedGroupRank.set(eliminatedInThisGroup[0], 2);
          for (let idx = 1; idx < eliminatedInThisGroup.length; idx++) {
            s1000EliminatedGroupRank.set(eliminatedInThisGroup[idx], 3);
          }
        } else if (eliminatedInThisGroup.length === 1) {
          const onlyKey = eliminatedInThisGroup[0];
          const pos = rankedGroup.indexOf(onlyKey);
          s1000EliminatedGroupRank.set(onlyKey, pos <= 1 ? 2 : 3);
        }
      }
    }
  }

  const out: PlayerTournamentProgress[] = [];
  for (const [key, rec] of byCompetitor.entries()) {
    const hasCompletedMainDraw = rec.bestFinishIndex <= 7;
    const hasScheduledMainDraw = rec.scheduledNextTier <= 6;
    if (!hasCompletedMainDraw && !hasScheduledMainDraw) continue;

    // BWF Section 5.3.3.1 (Effective 1 January 2027) Clause 4.5:
    // Players/pairs who do not show (DNS) for an event during a tournament forfeit all ranking points
    // for any matches already completed in that event.
    if (is2027 && rec.hasDns) {
      out.push({
        competitorName: rec.name,
        normalizedKey: key,
        tokenKey: sortedTokensKey(rec.name),
        countryName: rec.country,
        discipline,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        gradeCode: tournament.gradeCode,
        gradeLabel: gradeRow.levelLabel,
        finishIndex: 7,
        roundLabel: 'DNS',
        status: 'Eliminated',
        earnedPoints: 0,
        matchesWon: rec.matchesWon,
        matchesLost: rec.matchesLost,
        isStillInTournament: false,
        nextRoundLabel: null,
        nextMatchPoints: null,
        maxTournamentPoints: null,
        resultUrl: eventResultUrl,
        bwfResultsUrl: tournament.bwfResultsUrl,
      });
      continue;
    }

    // Dedicated BWF World Tour Finals (G2L1) 8-player Group Stage + Knockout scoring:
    // 2026 V6.0: Winner=14,000 | Runner-up=12,000 | SF=10,000 | 3rd=8,900 | 4th=7,800
    // 2027 V1.0: Winner=16,000 | Runner-up=13,600 | SF=11,300 | 3rd=10,050 | 4th=8,800
    if (isWorldTourFinals) {
      let earnedPoints = 0;
      let finishIndex = 3;
      let roundLabel = 'Scheduled · Group';
      let status: PlayerTournamentProgress['status'] = 'In Contention';
      let isStillInTournament = false;
      let nextRoundLabel: string | null = null;
      let nextMatchPoints: number | null = null;
      let maxTournamentPoints: number | null = null;

      if (rec.wonFinal) {
        earnedPoints = wtfPts.winner;
        finishIndex = 0;
        roundLabel = 'Champion';
        status = 'Champion';
      } else if (rec.lostFinal) {
        earnedPoints = wtfPts.runnerUp;
        finishIndex = 1;
        roundLabel = 'Runner-up';
        status = 'Finalist';
      } else if (rec.bestWinTier === 1) {
        earnedPoints = wtfPts.runnerUp;
        finishIndex = 1;
        isStillInTournament = isTournamentOngoing;
        roundLabel = isStillInTournament ? 'Finalist (min. RU)' : 'Runner-up';
        status = 'Finalist';
        if (isStillInTournament) {
          nextRoundLabel = 'Final';
          nextMatchPoints = wtfPts.winner;
          maxTournamentPoints = wtfPts.winner;
        }
      } else if (rec.lostKnockoutSF) {
        earnedPoints = wtfPts.semi;
        finishIndex = 2;
        roundLabel = 'SF (3–4)';
        status = 'Eliminated';
      } else if (rec.inKnockoutSF) {
        earnedPoints = wtfPts.semi;
        finishIndex = 2;
        isStillInTournament = isTournamentOngoing;
        roundLabel = isStillInTournament ? 'Semifinalist' : 'SF (3–4)';
        status = isStillInTournament ? 'In Contention' : 'Eliminated';
        if (isStillInTournament) {
          nextRoundLabel = 'SF';
          nextMatchPoints = wtfPts.runnerUp;
          maxTournamentPoints = wtfPts.winner;
        }
      } else {
        const groupPlayed = rec.groupWins + rec.groupLosses;
        const eliminatedInGroup =
          !isTournamentOngoing ||
          anyKnockoutStarted ||
          (groupPlayed >= 3 && !rec.hasScheduledGroup && rec.groupWins < 2);

        if (groupPlayed === 0) {
          if (!isTournamentOngoing || anyKnockoutStarted) continue;
          earnedPoints = 0;
          finishIndex = 4;
          roundLabel = 'Scheduled · Group';
          status = 'In Contention';
          isStillInTournament = true;
          nextRoundLabel = 'Group';
          nextMatchPoints = wtfPts.group3rd;
          maxTournamentPoints = wtfPts.winner;
        } else if (eliminatedInGroup) {
          const exactGroupPlace =
            wtfEliminatedGroupRank.get(key) ?? (rec.groupWins >= 1 ? 3 : 4);
          earnedPoints = exactGroupPlace === 3 ? wtfPts.group3rd : wtfPts.group4th;
          finishIndex = 3;
          roundLabel = exactGroupPlace === 3 ? 'Group (3rd)' : 'Group (4th)';
          status = 'Eliminated';
        } else {
          earnedPoints =
            rec.groupWins >= 2
              ? wtfPts.semi
              : rec.groupWins === 1
                ? wtfPts.group3rd
                : wtfPts.group4th;
          finishIndex = rec.groupWins >= 2 ? 2 : 3;
          roundLabel = rec.groupWins >= 2 ? 'Semifinalist' : 'Group Stage';
          status = 'In Contention';
          isStillInTournament = true;
          nextRoundLabel = rec.groupWins >= 2 && !rec.hasScheduledGroup ? 'SF' : 'Group';
          nextMatchPoints =
            rec.groupWins >= 2
              ? wtfPts.runnerUp
              : rec.groupWins === 1
                ? wtfPts.semi
                : wtfPts.group3rd;
          maxTournamentPoints = wtfPts.winner;
        }
      }

      out.push({
        competitorName: rec.name,
        normalizedKey: key,
        tokenKey: sortedTokensKey(rec.name),
        countryName: rec.country,
        discipline,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        gradeCode: tournament.gradeCode,
        gradeLabel: gradeRow.levelLabel,
        finishIndex,
        roundLabel,
        status,
        earnedPoints,
        matchesWon: rec.matchesWon,
        matchesLost: rec.matchesLost,
        isStillInTournament,
        nextRoundLabel,
        nextMatchPoints,
        maxTournamentPoints,
        resultUrl: eventResultUrl,
        bwfResultsUrl: tournament.bwfResultsUrl,
      });
      continue;
    }

    // 2027 Super 1000 Singles (48-player format: 16 groups of 3 -> top 1 advances to R16 knockout)
    // Per Clause 4.2.8: group 2nd place = 17-32 (finishIndex 5), group 3rd place = 33-64 (finishIndex 6).
    if (
      hasSuper1000GroupStage &&
      !rec.inKnockoutStage &&
      (rec.groupWins + rec.groupLosses > 0 || rec.hasScheduledGroup)
    ) {
      const groupPlayed = rec.groupWins + rec.groupLosses;
      const eliminatedInGroup =
        !isTournamentOngoing ||
        anySuper1000KnockoutStarted ||
        (groupPlayed >= 2 && !rec.hasScheduledGroup && rec.groupWins < 2);

      if (eliminatedInGroup && groupPlayed > 0) {
        const place = s1000EliminatedGroupRank.get(key) ?? (rec.groupWins >= 1 ? 2 : 3);
        const finishIdx = place === 2 ? 5 : 6;
        const lostOnlyByWalkover = rec.matchesWon === 0 && rec.lostByWalkover;
        const earnedPoints = lostOnlyByWalkover
          ? 0
          : getPointsForFinish(tournament.gradeCode, finishIdx, tournamentDateRef);
        out.push({
          competitorName: rec.name,
          normalizedKey: key,
          tokenKey: sortedTokensKey(rec.name),
          countryName: rec.country,
          discipline,
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          gradeCode: tournament.gradeCode,
          gradeLabel: gradeRow.levelLabel,
          finishIndex: finishIdx,
          roundLabel: lostOnlyByWalkover ? 'Walkover' : place === 2 ? 'Group (2nd)' : 'Group (3rd)',
          status: 'Eliminated',
          earnedPoints,
          matchesWon: rec.matchesWon,
          matchesLost: rec.matchesLost,
          isStillInTournament: false,
          nextRoundLabel: null,
          nextMatchPoints: null,
          maxTournamentPoints: null,
          resultUrl: eventResultUrl,
          bwfResultsUrl: tournament.bwfResultsUrl,
        });
        continue;
      }
    }

    // Standard knockout draw evaluation
    const isEliminated =
      rec.lostFinal ||
      (rec.hasEliminatingLoss &&
        !(rec.bestWinTier < rec.bestLossTier) &&
        !(rec.scheduledNextTier < rec.bestLossTier));

    if (hasCompletedMainDraw) {
      // BWF Section 5.3.3.1 (Effective 1 January 2027) Clause 4.4:
      // Player/pair losing by walkover without having won an earlier match receives 0 World Ranking points.
      // (Clause 4.2.4 still awards R2 loser points if the player won R1 by walkover and gave a walkover in R2.)
      if (is2027 && rec.matchesWon === 0 && rec.lostByWalkover && isEliminated) {
        out.push({
          competitorName: rec.name,
          normalizedKey: key,
          tokenKey: sortedTokensKey(rec.name),
          countryName: rec.country,
          discipline,
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          gradeCode: tournament.gradeCode,
          gradeLabel: gradeRow.levelLabel,
          finishIndex: Math.min(7, rec.bestFinishIndex),
          roundLabel: 'Walkover',
          status: 'Eliminated',
          earnedPoints: 0,
          matchesWon: rec.matchesWon,
          matchesLost: rec.matchesLost,
          isStillInTournament: false,
          nextRoundLabel: null,
          nextMatchPoints: null,
          maxTournamentPoints: null,
          resultUrl: eventResultUrl,
          bwfResultsUrl: tournament.bwfResultsUrl,
        });
        continue;
      }

      // BWF Clause 4.2.1: If player had 0 wins and lost their opening match after a bye
      // (i.e., lost in a round later than the first round of the draw), step back one round.
      let adjustedFinish = rec.bestFinishIndex;
      if (rec.matchesWon === 0 && rec.hasEliminatingLoss && adjustedFinish < firstRoundFinishIndex) {
        adjustedFinish = Math.min(firstRoundFinishIndex, adjustedFinish + 1);
      }

      const earnedPoints = getPointsForFinish(
        tournament.gradeCode,
        adjustedFinish,
        tournamentDateRef,
      );
      const rawOngoing = isTournamentOngoing && !rec.wonFinal && !isEliminated;
      const nextRoundTier =
        rec.scheduledNextTier <= 6 && rec.scheduledNextTier < adjustedFinish
          ? rec.scheduledNextTier
          : Math.max(0, adjustedFinish - 1);
      // Guard against stale unrecorded losses from rounds already 2+ stages behind completed matches
      const isStaleRound = minCompletedRoundTier < 99 && nextRoundTier > minCompletedRoundTier + 1;
      const isStillInTournament = rawOngoing && !isStaleRound;

      const status: PlayerTournamentProgress['status'] = rec.wonFinal
        ? 'Champion'
        : rec.lostFinal || (adjustedFinish === 1 && isStillInTournament)
          ? 'Finalist'
          : isStillInTournament
            ? 'In Contention'
            : 'Eliminated';

      const nextMatchPoints = isStillInTournament
        ? getPointsForFinish(tournament.gradeCode, nextRoundTier, tournamentDateRef)
        : null;
      const maxTournamentPoints = isStillInTournament
        ? getPointsForFinish(tournament.gradeCode, 0, tournamentDateRef)
        : null;

      out.push({
        competitorName: rec.name,
        normalizedKey: key,
        tokenKey: sortedTokensKey(rec.name),
        countryName: rec.country,
        discipline,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        gradeCode: tournament.gradeCode,
        gradeLabel: gradeRow.levelLabel,
        finishIndex: adjustedFinish,
        roundLabel: finishIndexToLabel(adjustedFinish, isStillInTournament),
        status,
        earnedPoints,
        matchesWon: rec.matchesWon,
        matchesLost: rec.matchesLost,
        isStillInTournament,
        nextRoundLabel: isStillInTournament ? roundTierToShortLabel(nextRoundTier) : null,
        nextMatchPoints,
        maxTournamentPoints,
        resultUrl: eventResultUrl,
        bwfResultsUrl: tournament.bwfResultsUrl,
      });
    } else if (isTournamentOngoing && !rec.wonFinal && !isEliminated) {
      // Scheduled main-draw competitor who has not completed a match yet
      const nextRoundTier = rec.scheduledNextTier;
      const isStaleRound = minCompletedRoundTier < 99 && nextRoundTier > minCompletedRoundTier + 1;
      if (isStaleRound) continue;

      const nextLabel = roundTierToShortLabel(nextRoundTier);
      out.push({
        competitorName: rec.name,
        normalizedKey: key,
        tokenKey: sortedTokensKey(rec.name),
        countryName: rec.country,
        discipline,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        gradeCode: tournament.gradeCode,
        gradeLabel: gradeRow.levelLabel,
        finishIndex: Math.min(7, nextRoundTier + 1),
        roundLabel: `Scheduled · ${nextLabel}`,
        status: 'In Contention',
        earnedPoints: 0,
        matchesWon: 0,
        matchesLost: 0,
        isStillInTournament: true,
        nextRoundLabel: nextLabel,
        nextMatchPoints: getPointsForFinish(tournament.gradeCode, nextRoundTier, tournamentDateRef),
        maxTournamentPoints: getPointsForFinish(tournament.gradeCode, 0, tournamentDateRef),
        resultUrl: eventResultUrl,
        bwfResultsUrl: tournament.bwfResultsUrl,
      });
    }
  }

  // Sort by highest points earned first, then active players ahead of eliminated ties
  out.sort(
    (a, b) =>
      b.earnedPoints - a.earnedPoints ||
      Number(b.isStillInTournament) - Number(a.isStillInTournament) ||
      a.finishIndex - b.finishIndex,
  );
  return out;
}

// ============================================================================
// STEP 3B: WIKIPEDIA LIVE DRAW BRACKET PARSER (GUARANTEED LIVE FALLBACK)
// ============================================================================

const WIKI_DRAW_HEADINGS: Array<{ code: DisciplineCode; header: string }> = [
  { code: 'MS', header: "== Men's singles ==" },
  { code: 'WS', header: "== Women's singles ==" },
  { code: 'MD', header: "== Men's doubles ==" },
  { code: 'WD', header: "== Women's doubles ==" },
  { code: 'XD', header: '== Mixed doubles ==' },
];

function extractWikiCompetitors(cellValue: string): {
  names: string[];
  country: string;
  isBoldWinner: boolean;
} {
  const isBoldWinner = /'''/.test(cellValue);
  const flagMatch = cellValue.match(/\{\{(?:flagicon|bd)\|([A-Z]{3})/i);
  const country = flagMatch ? flagMatch[1].toUpperCase() : '';

  const links = [...cellValue.matchAll(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g)]
    .map((m) => {
      const fullTitle = m[1].trim().replace(/\s*\([^)]*\)\s*$/, '').trim();
      const display = (m[2] ?? m[1]).trim();
      // Prefer full Wikipedia title (avoid abbreviated "P B Shujiwo") unless title is generic
      return fullTitle.length >= display.length ? fullTitle : display;
    })
    .filter((n) => n.length >= 2 && !n.includes(':') && !isPlaceholderCompetitorName(n));

  if (links.length > 0) {
    return { names: links.slice(0, 2), country, isBoldWinner };
  }

  // Plain-text competitor without wiki link
  const plainParts = cellValue
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/''+/g, '')
    .split(/<br\s*\/?\s*>/i)
    .map((s) => s.replace(/<[^>]+>/g, '').trim())
    .filter((s) => s.length >= 3 && !/^&nbsp;$/i.test(s) && !isPlaceholderCompetitorName(s));

  return { names: plainParts.slice(0, 2), country, isBoldWinner };
}

function explicitWikiRoundTier(roundLabel: string): number | null {
  const lower = roundLabel.toLowerCase();
  if (/^final$|\bfinals\b/.test(lower) && !/semi|quarter/.test(lower)) return 0;
  if (/semi/.test(lower)) return 1;
  if (/quarter/.test(lower)) return 2;
  if (/round of 16|round 16|\br16\b/.test(lower)) return 3;
  if (/round of 32|round 32|\br32\b/.test(lower)) return 4;
  if (/round of 64|round 64|\br64\b/.test(lower)) return 5;
  if (/round of 128|round 128|\br128\b/.test(lower)) return 6;
  return null;
}

function mapWikiBracketRoundTier(
  roundNumber: number,
  roundLabel: string,
  roundLabels: Record<number, string>,
  bracketText: string,
  isFinalsBracket: boolean,
): number {
  const explicit = explicitWikiRoundTier(roundLabel);
  if (explicit !== null) return explicit;

  // Anchor relative labels ("First round", "Second round", "Third round") off the latest explicit
  // round label in the same bracket template (e.g. RD4=Quarter-finals => RD3=R16, RD2=R32, RD1=R64;
  // RD3=Quarter-finals => RD2=R16, RD1=R32; RD4=Final => RD3=SF, RD2=QF, RD1=R16).
  let anchorRound = -1;
  let anchorTier = -1;
  for (const [rKey, label] of Object.entries(roundLabels)) {
    const rNum = Number(rKey);
    const tier = explicitWikiRoundTier(label);
    if (tier !== null && rNum > anchorRound) {
      anchorRound = rNum;
      anchorTier = tier;
    }
  }
  if (anchorRound !== -1) {
    return Math.max(0, Math.min(6, anchorTier + (anchorRound - roundNumber)));
  }

  // Fallback when no explicit anchor round label exists in the bracket
  const lower = roundLabel.toLowerCase();
  const is64DrawSection =
    /16TeamBracket/i.test(bracketText) ||
    Object.values(roundLabels).some((l) => /third round/i.test(l));

  if (is64DrawSection) {
    if (/fourth round/.test(lower)) return 2;
    if (/third round/.test(lower)) return 3;
    if (/second round/.test(lower)) return 4;
    if (/first round/.test(lower)) return 5;
    return 5;
  }

  if (/third round/.test(lower)) return 2;
  if (/second round/.test(lower)) return 3; // In 32-draw (8TeamBracket), Second round = R16
  if (/first round/.test(lower)) return 4; // In 32-draw (8TeamBracket), First round = R32
  return isFinalsBracket ? 1 : 4;
}

function parseWikiBracketMatches(
  bracketText: string,
  matchDate: string,
  includeScheduled = false,
): ParsedMatch[] {
  const matches: ParsedMatch[] = [];
  const isFinalsBracket = /4TeamBracket/i.test(bracketText);

  // Extract RD1..RD5 labels
  const roundLabels: Record<number, string> = {};
  for (const r of [1, 2, 3, 4, 5]) {
    const rm = bracketText.match(new RegExp(`\\|\\s*RD${r}\\s*=\\s*([^|\\n}]+)`, 'i'));
    if (rm) roundLabels[r] = rm[1].trim();
  }

  // Extract RD{r}-team{k} and RD{r}-score{k}-{g} (use [ \t]* so empty lines never swallow the next line)
  const fields = new Map<string, string>();
  const fieldRegex = /\|\s*(RD\d+-(?:team|score)\d+(?:-\d+)?)[ \t]*=[ \t]*([^\n]*)/gi;
  let fm: RegExpExecArray | null;
  while ((fm = fieldRegex.exec(bracketText)) !== null) {
    fields.set(fm[1].toUpperCase(), fm[2].trim());
  }

  for (const r of [1, 2, 3, 4, 5]) {
    const roundRaw = roundLabels[r] ?? (isFinalsBracket ? (r === 1 ? 'Semi-finals' : r === 2 ? 'Final' : '') : '');
    if (!roundRaw) continue;
    const roundTier = mapWikiBracketRoundTier(r, roundRaw, roundLabels, bracketText, isFinalsBracket);

    for (let slot = 1; slot <= 16; slot += 2) {
      const teamAVal = fields.get(`RD${r}-TEAM${slot}`) ?? '';
      const teamBVal = fields.get(`RD${r}-TEAM${slot + 1}`) ?? '';
      if (!teamAVal && !teamBVal) continue;

      const compA = extractWikiCompetitors(teamAVal);
      const compB = extractWikiCompetitors(teamBVal);

      // Check scores to confirm match has actually been played
      const scoresA: string[] = [];
      const scoresB: string[] = [];
      let aGames = 0;
      let bGames = 0;
      let isWalkover = false;

      for (let g = 1; g <= 3; g++) {
        const sA = (fields.get(`RD${r}-SCORE${slot}-${g}`) ?? '').replace(/''+/g, '').trim();
        const sB = (fields.get(`RD${r}-SCORE${slot + 1}-${g}`) ?? '').replace(/''+/g, '').trim();
        if (/w\/o|ret/i.test(sA) || /w\/o|ret/i.test(sB)) {
          isWalkover = true;
        }
        if (sA && sB) {
          scoresA.push(sA);
          scoresB.push(sB);
          const nA = Number(sA.replace(/[^0-9]/g, ''));
          const nB = Number(sB.replace(/[^0-9]/g, ''));
          if (Number.isFinite(nA) && Number.isFinite(nB) && (nA > 0 || nB > 0)) {
            if (nA > nB) aGames++;
            else if (nB > nA) bGames++;
          }
        }
      }

      const isCompleted =
        compA.isBoldWinner || compB.isBoldWinner || aGames > 0 || bGames > 0 || isWalkover;

      if (!isCompleted) {
        if (!includeScheduled || roundTier >= 7) continue;
        if (compA.names.length === 0 && compB.names.length === 0) continue;
        const hasBye = /\bbye\b/i.test(teamAVal) || /\bbye\b/i.test(teamBVal);
        const effectiveScheduledTier = hasBye ? Math.max(0, roundTier - 1) : roundTier;
        matches.push({
          roundRaw,
          roundTier: effectiveScheduledTier,
          matchDate,
          winnerNames: compA.names,
          loserNames: compB.names,
          winnerCountry: compA.country,
          loserCountry: compB.country,
          score: '',
          isWalkover: false,
          isScheduled: true,
        });
        continue;
      }

      if (compA.names.length === 0 || compB.names.length === 0) continue;

      const aWon = compA.isBoldWinner || (!compB.isBoldWinner && aGames >= bGames);
      const scorePairs = scoresA.map((s, idx) => `${s}-${scoresB[idx] ?? ''}`);

      matches.push({
        roundRaw,
        roundTier,
        matchDate,
        winnerNames: aWon ? compA.names : compB.names,
        loserNames: aWon ? compB.names : compA.names,
        winnerCountry: aWon ? compA.country : compB.country,
        loserCountry: aWon ? compB.country : compA.country,
        score: scorePairs.join(', ') || (isWalkover ? 'w/o' : ''),
        isWalkover,
      });
    }
  }

  return matches;
}

function stripWikiCellAttr(cell: string): string {
  // Strip leading table-cell attributes (e.g. `style="text-align:right" | ...`) without breaking `[[link|display]]`
  let sq = 0;
  let cu = 0;
  for (let i = 0; i < cell.length; i++) {
    const ch = cell[i];
    const next = cell[i + 1];
    if (ch === '[' && next === '[') {
      sq += 1;
      i += 1;
    } else if (ch === ']' && next === ']') {
      sq = Math.max(0, sq - 1);
      i += 1;
    } else if (ch === '{' && next === '{') {
      cu += 1;
      i += 1;
    } else if (ch === '}' && next === '}') {
      cu = Math.max(0, cu - 1);
      i += 1;
    } else if (ch === '|' && sq === 0 && cu === 0) {
      return cell.slice(i + 1).trim();
    }
  }
  return cell.trim();
}

function parseWikiGroupStageMatches(
  sectionText: string,
  matchDate: string,
  includeScheduled = false,
): ParsedMatch[] {
  const matches: ParsedMatch[] = [];
  const groupStarts = [...sectionText.matchAll(/(?:^|\n)===\s*(Group\s+[A-Z0-9]+)\s*===/gi)];
  if (groupStarts.length === 0) return matches;

  for (let g = 0; g < groupStarts.length; g++) {
    const groupLabel = groupStarts[g][1].trim();
    const start = groupStarts[g].index ?? 0;
    const afterStart = sectionText.slice(start + groupStarts[g][0].length);
    const nextHeadingIdx = afterStart.search(/\n=={1,3}\s*[^=\n]/);
    const groupChunk = nextHeadingIdx === -1 ? afterStart : afterStart.slice(0, nextHeadingIdx);

    const tables = [...groupChunk.matchAll(/\{\|[\s\S]*?\|\}/g)];
    for (const tMatch of tables) {
      const tableText = tMatch[0];
      // Identify the match results/schedule table (contains Player 1 / Score / Player 2 headers)
      if (!/Score/i.test(tableText) || !/Player\s*1|Team\s*1/i.test(tableText)) {
        continue;
      }

      const rows = tableText.split(/\n\|-[^\n]*/);
      for (const row of rows) {
        if (!row.includes('[[') && !row.includes('flagicon')) continue;
        const rawCells: string[] = [];
        for (const line of row.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('!') || trimmed.startsWith('{|') || trimmed === '|}') {
            continue;
          }
          if (trimmed.startsWith('|')) {
            for (const part of trimmed.slice(1).split('||')) {
              rawCells.push(part.trim());
            }
          } else if (rawCells.length > 0) {
            rawCells[rawCells.length - 1] += ` ${trimmed}`;
          }
        }
        if (rawCells.length < 3) continue;

        // Rows with a date cell (e.g. `rowspan="2" | 9 Dec`) shift player1/score/player2 by 1
        const hasDateCell =
          /rowspan=/i.test(rawCells[0]) ||
          /^\d{1,2}\s+[A-Za-z]{3,9}\b/.test(stripWikiCellAttr(rawCells[0]));
        const offset = hasDateCell ? 1 : 0;
        if (rawCells.length < offset + 3) continue;

        const p1Raw = stripWikiCellAttr(rawCells[offset] ?? '');
        const scoreRaw = stripWikiCellAttr(rawCells[offset + 1] ?? '');
        const p2Raw = stripWikiCellAttr(rawCells[offset + 2] ?? '');

        const comp1 = extractWikiCompetitors(p1Raw);
        const comp2 = extractWikiCompetitors(p2Raw);
        if (comp1.names.length === 0 || comp2.names.length === 0) continue;

        const scoreClean = scoreRaw
          .replace(/''+/g, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const isWalkover = /w\/o|walkover|ret/i.test(scoreClean);
        const gameScoreMatch = scoreClean.match(/(\d+)\s*[–-]\s*(\d+)/);

        const setScores = rawCells
          .slice(offset + 3, offset + 6)
          .map((c) => stripWikiCellAttr(c).replace(/''+/g, '').replace(/<[^>]+>/g, '').trim())
          .filter((s) => /\d+\s*[–-]\s*\d+/.test(s));

        const g1 = gameScoreMatch ? Number(gameScoreMatch[1]) : 0;
        const g2 = gameScoreMatch ? Number(gameScoreMatch[2]) : 0;
        const isCompleted =
          comp1.isBoldWinner ||
          comp2.isBoldWinner ||
          (gameScoreMatch !== null && (g1 > 0 || g2 > 0)) ||
          setScores.length > 0 ||
          isWalkover;

        if (!isCompleted) {
          if (!includeScheduled) continue;
          matches.push({
            roundRaw: groupLabel,
            roundTier: 2,
            matchDate,
            winnerNames: comp1.names,
            loserNames: comp2.names,
            winnerCountry: comp1.country,
            loserCountry: comp2.country,
            score: '',
            isWalkover: false,
            isScheduled: true,
          });
          continue;
        }

        const p1Won = comp1.isBoldWinner || (!comp2.isBoldWinner && g1 >= g2);
        const orientedSetScores = p1Won
          ? setScores
          : setScores.map((s) => s.replace(/(\d+)\s*([–-])\s*(\d+)/, '$3$2$1'));
        matches.push({
          roundRaw: groupLabel,
          roundTier: 2,
          matchDate,
          winnerNames: p1Won ? comp1.names : comp2.names,
          loserNames: p1Won ? comp2.names : comp1.names,
          winnerCountry: p1Won ? comp1.country : comp2.country,
          loserCountry: p1Won ? comp2.country : comp1.country,
          score: orientedSetScores.join(', ') || scoreClean || (isWalkover ? 'w/o' : ''),
          isWalkover,
        });
      }
    }
  }

  return matches;
}

async function fetchWikiDrawPageMatches(
  drawPageTitle: string,
  matchDate: string,
  includeScheduled = false,
): Promise<Record<DisciplineCode, ParsedMatch[]>> {
  const out: Record<DisciplineCode, ParsedMatch[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };

  try {
    const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(drawPageTitle)}&prop=wikitext&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': WIKI_USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return out;
    const json = (await res.json()) as { parse?: { wikitext?: { '*'?: string } } };
    const wt = json.parse?.wikitext?.['*'] ?? '';
    if (!wt) return out;

    for (const { code, header } of WIKI_DRAW_HEADINGS) {
      const escapedHeader = header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const h2Match = new RegExp(`(?:^|\\n)${escapedHeader}[ \\t]*(?:\\n|$)`).exec(wt);
      if (!h2Match) continue;
      const after = wt.slice(h2Match.index + h2Match[0].length);
      const nextH2 = after.search(/\n==[^=]/);
      const section = nextH2 === -1 ? after : after.slice(0, nextH2);

      // Parse Group A / Group B round-robin tables (e.g. BWF World Tour Finals)
      out[code].push(...parseWikiGroupStageMatches(section, matchDate, includeScheduled));

      // Find all knockout bracket templates in this discipline section
      const bracketStarts = [...section.matchAll(/\{\{(?:4|8|16)TeamBracket[^}]*\n/gi)];
      for (let b = 0; b < bracketStarts.length; b++) {
        const start = bracketStarts[b].index ?? 0;
        const end = b + 1 < bracketStarts.length ? (bracketStarts[b + 1].index ?? section.length) : section.length;
        const chunk = section.slice(start, end);
        out[code].push(...parseWikiBracketMatches(chunk, matchDate, includeScheduled));
      }
    }
  } catch {
    // Non-fatal
  }

  return out;
}

// ============================================================================
// STEP 3C: BADMINTONPEOPLE.COM LIVE TOURNAMENT RESULTS & PLAYER 52-WEEK HISTORY
// ============================================================================

interface BadmintonPeopleTournamentCard {
  name: string;
  levelCode: string;
  host: string;
  startDate: string;
  endDate: string;
  prizeMoney: string | null;
  slugPath: string;
}

const ISO2_TO_BWF_NOC: Record<string, string> = {
  dz: 'ALG',
  au: 'AUS',
  at: 'AUT',
  az: 'AZE',
  bh: 'BRN',
  bd: 'BAN',
  be: 'BEL',
  br: 'BRA',
  bg: 'BUL',
  ca: 'CAN',
  cl: 'CHI',
  cn: 'CHN',
  tw: 'TPE',
  co: 'COL',
  hr: 'CRO',
  cu: 'CUB',
  cz: 'CZE',
  dk: 'DEN',
  do: 'DOM',
  ec: 'ECU',
  eg: 'EGY',
  sv: 'ESA',
  'gb-eng': 'ENG',
  ee: 'EST',
  fi: 'FIN',
  fr: 'FRA',
  de: 'GER',
  gb: 'GBR',
  gt: 'GUA',
  hk: 'HKG',
  hu: 'HUN',
  in: 'IND',
  id: 'INA',
  ie: 'IRL',
  il: 'ISR',
  it: 'ITA',
  jm: 'JAM',
  jp: 'JPN',
  kz: 'KAZ',
  kr: 'KOR',
  la: 'LAO',
  mo: 'MAC',
  my: 'MAS',
  mu: 'MRI',
  mx: 'MEX',
  mm: 'MYA',
  np: 'NEP',
  nl: 'NED',
  nz: 'NZL',
  ng: 'NGR',
  no: 'NOR',
  pk: 'PAK',
  pe: 'PER',
  ph: 'PHI',
  pl: 'POL',
  pt: 'POR',
  'gb-sct': 'SCO',
  rs: 'SRB',
  sg: 'SGP',
  sk: 'SVK',
  si: 'SLO',
  za: 'RSA',
  es: 'ESP',
  lk: 'SRI',
  se: 'SWE',
  ch: 'SUI',
  th: 'THA',
  tt: 'TTO',
  tr: 'TUR',
  ug: 'UGA',
  ua: 'UKR',
  ae: 'UAE',
  us: 'USA',
  vn: 'VIE',
  'gb-wls': 'WAL',
  zm: 'ZAM',
};

function parseHumanDateToIso(dateStr: string): string | null {
  // e.g. "Friday 27 November 2026" or "27 November 2026"
  const m = dateStr.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) return null;
  const mo = MONTH_MAP[m[2].toLowerCase()];
  if (!mo) return null;
  return `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

async function discoverBadmintonPeopleCurrentWeekTournaments(
  window: TournamentWeekWindow,
): Promise<BadmintonPeopleTournamentCard[]> {
  try {
    const res = await fetch('https://www.badmintonpeople.com/badminton-tournaments/', {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const html = await res.text();

    const cards: BadmintonPeopleTournamentCard[] = [];
    const cardRegex =
      /<div class="tdh-ov-card" data-level="([^"]+)"[^>]*>([\s\S]*?)<div class="tdh-ov-action"><a href="([^"]+)"/gi;
    let m: RegExpExecArray | null;
    while ((m = cardRegex.exec(html)) !== null) {
      const levelCode = m[1].trim().toLowerCase();
      const body = m[2];
      const slugPath = m[3].trim();

      const nameMatch = body.match(/<h3 class="tdh-ov-name">([\s\S]*?)<\/h3>/i);
      const name = nameMatch ? decodeHtmlEntities(nameMatch[1].replace(/<[^>]+>/g, '')) : '';
      if (!name || isExcludedNonWorldRankingEvent(name)) continue;

      const metaMatch = body.match(/<div class="tdh-ov-meta">([\s\S]*?)<\/div>/i);
      const metaClean = metaMatch
        ? decodeHtmlEntities(metaMatch[1].replace(/<[^>]+>/g, ' '))
        : '';
      const metaParts = metaClean.split('·').map((s) => s.trim());
      const host = metaParts[0] ?? '';
      const dateRaw = metaParts[1] ?? metaClean;
      const yearMatch = dateRaw.match(/\b(202\d)\b/);
      const cardYear = yearMatch ? Number(yearMatch[1]) : window.year;
      const { startDate, endDate } = parseWikiDateRange(
        dateRaw,
        cardYear,
        window.weekStart,
        window.weekEnd,
      );

      if (!datesOverlap(startDate, endDate, window.weekStart, window.weekEnd)) continue;

      const prizeMatch = body.match(/class="tdh-ov-prize-value"[^>]*>([^<]+)</i);
      const prizeMoney = prizeMatch ? decodeHtmlEntities(prizeMatch[1]) : null;

      cards.push({
        name,
        levelCode,
        host,
        startDate,
        endDate,
        prizeMoney,
        slugPath,
      });
    }

    return cards;
  } catch {
    return [];
  }
}

async function fetchBadmintonPeopleTournamentMatches(
  slugPath: string,
  fallbackDate: string,
): Promise<Record<DisciplineCode, ParsedMatch[]>> {
  const out: Record<DisciplineCode, ParsedMatch[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };

  try {
    const res = await fetch(`https://www.badmintonpeople.com${slugPath}`, {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return out;
    const html = await res.text();

    const panelTags = [...html.matchAll(/<div[^>]*role="tabpanel"[^>]*data-tdh-k="([^"]+)"[^>]*>/gi)];
    for (let i = 0; i < panelTags.length; i++) {
      const k = panelTags[i][1].toUpperCase();
      if (k !== 'MS' && k !== 'WS' && k !== 'MD' && k !== 'WD' && k !== 'XD') continue;
      const disc = k as DisciplineCode;
      const start = panelTags[i].index ?? 0;
      const end = i + 1 < panelTags.length ? (panelTags[i + 1].index ?? html.length) : html.length;
      const slice = html.slice(start, end);

      // Walk through day/round headers and match rows in document order
      const tokenRegex =
        /<div class="tdh-l-m-day tdh-l-kampe-dag[^"]*">([\s\S]*?)<\/div>|<div class="tdh-l-kampe-raekke[\s\S]*?<span class="tdh-l-kampe-hoejre">[\s\S]*?<\/span><\/div><\/div>/gi;

      // Simpler & safer split: split by day headers first
      const dayBlocks = slice.split(/<div class="tdh-l-m-day tdh-l-kampe-dag[^"]*">/i);
      for (let dIdx = 1; dIdx < dayBlocks.length; dIdx++) {
        const block = dayBlocks[dIdx];
        const headerEnd = block.indexOf('</div>');
        if (headerEnd === -1) continue;
        const dayHeader = decodeHtmlEntities(block.slice(0, headerEnd).replace(/<[^>]+>/g, ''));
        const headerParts = dayHeader.split('·').map((s) => s.trim());
        const matchDate = parseHumanDateToIso(headerParts[0] ?? '') ?? fallbackDate;
        const roundRaw = headerParts[headerParts.length - 1] ?? '';
        const isQual = /qualif/i.test(dayHeader);

        const matchChunks = block.slice(headerEnd + 6).split(/<div class="tdh-l-kampe-raekke/i).slice(1);
        for (const chunk of matchChunks) {
          const rundeMatch = chunk.match(/class="tdh-l-kampe-runde"[^>]*>([^<]+)</i);
          const effectiveRound =
            (rundeMatch ? decodeHtmlEntities(rundeMatch[1]) : '') ||
            (headerParts.length >= 2 ? roundRaw : 'Main Draw');
          const roundTier = isQual ? 7 : parseRoundTier(effectiveRound);

          const homeMatch = chunk.match(
            /<span class="tdh-l-m-team tdh-l-m-team-home([^"]*)">([\s\S]*?)<\/span><span class="tdh-l-m-score/i,
          );
          const awayMatch = chunk.match(
            /<span class="tdh-l-m-team tdh-l-m-team-away([^"]*)">([\s\S]*?)<\/span><\/div>/i,
          );
          if (!homeMatch || !awayMatch) continue;

          const extractTeam = (teamHtml: string) => {
            const fullNames = [...teamHtml.matchAll(/<span class="tdh-lt-full">([\s\S]*?)<\/span>/gi)]
              .map((nm) => decodeHtmlEntities(nm[1].replace(/<[^>]+>/g, '')))
              .filter(Boolean);
            const flagMatch = teamHtml.match(/\/flags\/([a-z-]+)\./i);
            const noc = flagMatch ? (ISO2_TO_BWF_NOC[flagMatch[1].toLowerCase()] ?? '') : '';
            return { names: fullNames.slice(0, 2), country: noc };
          };

          const home = extractTeam(homeMatch[2]);
          const away = extractTeam(awayMatch[2]);
          if (home.names.length === 0 || away.names.length === 0) continue;

          const scoreMatch = chunk.match(/<span class="tdh-l-m-score[^"]*">([\s\S]*?)<\/span>/i);
          const scoreClean = scoreMatch
            ? decodeHtmlEntities(scoreMatch[1].replace(/<[^>]+>/g, ''))
            : '';
          const isWalkover = /w\.o\.|walkover|retired|ret\./i.test(chunk);

          // Determine winner: `tdh-lt-loser` marks the losing team; otherwise score sets
          const homeLost = /tdh-lt-loser/i.test(homeMatch[1]);
          const awayLost = /tdh-lt-loser/i.test(awayMatch[1]);
          if (!homeLost && !awayLost && !/\d+-\d+/.test(scoreClean) && !isWalkover) {
            if (roundTier < 7) {
              out[disc].push({
                roundRaw: effectiveRound,
                roundTier,
                matchDate,
                winnerNames: home.names,
                loserNames: away.names,
                winnerCountry: home.country,
                loserCountry: away.country,
                score: '',
                isWalkover: false,
                isScheduled: true,
              });
            }
            continue;
          }

          let homeWon = awayLost && !homeLost;
          if (!homeLost && !awayLost) {
            const sets = [...scoreClean.matchAll(/(\d+)-(\d+)/g)];
            let hG = 0;
            let aG = 0;
            for (const s of sets) {
              if (Number(s[1]) > Number(s[2])) hG++;
              else if (Number(s[2]) > Number(s[1])) aG++;
            }
            homeWon = hG >= aG;
          }

          out[disc].push({
            roundRaw: effectiveRound,
            roundTier,
            matchDate,
            winnerNames: homeWon ? home.names : away.names,
            loserNames: homeWon ? away.names : home.names,
            winnerCountry: homeWon ? home.country : away.country,
            loserCountry: homeWon ? away.country : home.country,
            score: scoreClean || (isWalkover ? 'w/o' : ''),
            isWalkover,
          });
        }
      }
      void tokenRegex;
    }
  } catch {
    // Non-fatal
  }

  return out;
}

// ============================================================================
// EXACT 52-WEEK 10TH-BEST TOURNAMENT FLOOR SOLVER (BWF CLAUSE 5.1 & 5.2)
// ============================================================================

export interface ParsedPriorTournament {
  tournament: string;
  date: string | null;
  gradeCode: BwfGradeCode;
  level: string;
  round: string;
  points: number;
  isCounted?: boolean;
  isExpiring?: boolean;
  url?: string;
}

export interface LiveBreakdownTournament {
  tournament: string;
  date: string | null;
  level: string;
  round: string;
  points: number;
  status: 'counted' | 'live-in' | 'expiring' | 'replaced' | 'outside-top10';
  note?: string;
  isEstimated?: boolean;
  url?: string;
}

export interface LivePointsBreakdown {
  officialPoints: number;
  livePoints: number;
  projectedDelta: number;
  nextPoints?: number | null;
  maxPoints?: number | null;
  nextRoundLabel?: string | null;
  tournamentsCount: number | null;
  countedSlots: number;
  tenthBestFloor: number | null;
  eleventhBestFloor: number | null;
  reconciliationDelta: number;
  weekDisplay: string;
  specVersion: string;
  items: LiveBreakdownTournament[];
  note?: string;
}

export interface PlayerFloorRequest {
  entryId: string;
  name: string;
  profileSlug?: string | null;
  discipline: DisciplineCode;
  countryCode?: string;
  officialPoints: number;
  tournamentsCount?: number;
  extraPriorScores?: number[];
  extraPriorTournaments?: ParsedPriorTournament[];
  includeBreakdown?: boolean;
}

export interface PlayerFloorSolverPartition {
  knownUsedCount: number;
  unshownCount: number;
  unshownPointsTotal: number;
}

export interface PlayerFloorResult {
  tenthBestFloor: number;
  eleventhBestFloor: number;
  countedPriorScores: number[];
  priorTournaments: ParsedPriorTournament[];
  teamEventNames: string[];
  solverPartition: PlayerFloorSolverPartition | null;
  source: 'under-10' | 'profile-exact' | 'heuristic';
}

const PLAYER_FLOOR_TTL_MS = 60 * 60 * 1000;
const playerFloorCache = new Map<string, { expiresAt: number; data: PlayerFloorResult }>();
const playerFloorInFlight = new Map<string, Promise<PlayerFloorResult>>();

interface StoredExtranetBreakdown {
  expiresAt: number;
  data: PlayerFloorResult;
  countryCode: string;
}

const extranetBreakdownStore = new Map<string, StoredExtranetBreakdown>();
const extranetBreakdownByTokens = new Map<string, StoredExtranetBreakdown>();

function normalizeBreakdownCountryCode(countryCode?: string | null): string {
  const code = (countryCode ?? '').trim().toUpperCase();
  return code && code !== 'INT' ? code : '';
}

function normalizeBreakdownLookupKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeBreakdownTokenKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .sort()
    .join(' ');
}

export function buildFloorResultFromExtranetBreakdown(
  officialPoints: number,
  tournamentsCount: number | null | undefined,
  rawItems: ExtranetBreakdownTournament[],
): PlayerFloorResult {
  const mapped: ParsedPriorTournament[] = rawItems
    .filter((t) => t && typeof t.tournament === 'string' && t.tournament.trim() && Number.isFinite(t.points) && t.points >= 0)
    .map((t) => {
      const gradeCode = classifyBwfGrade(t.tournament, '', '', t.date ?? t.tournament);
      return {
        tournament: t.tournament.trim(),
        date: t.date ?? null,
        gradeCode,
        level: shortBwfLevelLabel(gradeCode, t.tournament),
        round: t.round || 'Main Draw',
        points: Math.round(t.points),
        isCounted: t.counted === null ? undefined : t.counted,
        url: t.url,
      };
    });

  const teamEventNames = Array.from(
    new Set(mapped.filter((t) => isTeamEventName(t.tournament)).map((t) => t.tournament)),
  );

  // Sort respecting explicit BWF counted flag first (when validated against officialPoints), else pure top-10 by points
  const flaggedCounted = mapped.filter((t) => t.isCounted === true);
  const flaggedSum = flaggedCounted.reduce((sum, t) => sum + t.points, 0);
  const useExplicitFlags =
    flaggedCounted.length > 0 &&
    flaggedCounted.length <= 10 &&
    (officialPoints <= 0 || Math.abs(flaggedSum - officialPoints) <= 25);

  let countedList: ParsedPriorTournament[];
  let outsideList: ParsedPriorTournament[];

  if (useExplicitFlags) {
    countedList = [...flaggedCounted]
      .sort((a, b) => b.points - a.points || (b.date ?? '').localeCompare(a.date ?? ''))
      .map((t) => ({ ...t, isCounted: true }));
    outsideList = mapped
      .filter((t) => t.isCounted !== true)
      .sort((a, b) => b.points - a.points || (b.date ?? '').localeCompare(a.date ?? ''))
      .map((t) => ({ ...t, isCounted: false }));
  } else {
    const sorted = [...mapped].sort(
      (a, b) => b.points - a.points || (b.date ?? '').localeCompare(a.date ?? ''),
    );
    countedList = [];
    outsideList = [];
    let teamUsed = false;
    for (const item of sorted) {
      const isTeam = isTeamEventName(item.tournament);
      if (countedList.length < 10 && !(isTeam && teamUsed)) {
        countedList.push({ ...item, isCounted: true });
        if (isTeam) teamUsed = true;
      } else {
        outsideList.push({ ...item, isCounted: false });
      }
    }
  }

  const effectiveTotalEvents = Math.max(
    tournamentsCount ?? 0,
    countedList.length + outsideList.length,
  );
  const hasFullTen = countedList.length >= 10 && effectiveTotalEvents >= 10;

  const tenthBestFloor = hasFullTen ? countedList[9].points : 0;
  // BWF Clause 5.2: At most ONE Team Event may be counted in a player's Top 10.
  // If Top 10 already includes a Team Event, any 2nd Team Event in outsideList cannot be #11.
  const countedHasTeam = countedList.some((t) => isTeamEventName(t.tournament));
  const eligibleOutside = countedHasTeam
    ? outsideList.filter((t) => !isTeamEventName(t.tournament))
    : outsideList;
  const eleventhBestFloor =
    hasFullTen && eligibleOutside.length > 0 ? eligibleOutside[0].points : 0;

  const priorTournaments = [...countedList, ...outsideList];
  return {
    tenthBestFloor,
    eleventhBestFloor,
    countedPriorScores: countedList.map((t) => t.points),
    priorTournaments,
    teamEventNames,
    solverPartition: {
      knownUsedCount: countedList.length,
      unshownCount: 0,
      unshownPointsTotal: 0,
    },
    source: !hasFullTen ? 'under-10' : 'profile-exact',
  };
}

export function ingestExtranetPlayerBreakdown(params: {
  discipline: DisciplineCode;
  name: string;
  countryCode?: string | null;
  officialPoints: number;
  tournamentsCount?: number | null;
  tournaments: ExtranetBreakdownTournament[];
}): PlayerFloorResult | null {
  if (!params.name || !Array.isArray(params.tournaments) || params.tournaments.length === 0) {
    return null;
  }
  const result = buildFloorResultFromExtranetBreakdown(
    params.officialPoints,
    params.tournamentsCount,
    params.tournaments,
  );
  const code = normalizeBreakdownCountryCode(params.countryCode);
  const record: StoredExtranetBreakdown = {
    expiresAt: Date.now() + PLAYER_FLOOR_TTL_MS,
    data: result,
    countryCode: code,
  };
  const exactBase = `${params.discipline}:${normalizeBreakdownLookupKey(params.name)}`;
  if (code) {
    extranetBreakdownStore.set(`${exactBase}:${code}`, record);
  }
  const existingExact = extranetBreakdownStore.get(exactBase);
  if (!existingExact || existingExact.expiresAt <= Date.now() || !code || existingExact.countryCode === code) {
    extranetBreakdownStore.set(exactBase, record);
  }

  const tokenPart = normalizeBreakdownTokenKey(params.name);
  if (tokenPart.length > 3) {
    const tokenBase = `${params.discipline}:${tokenPart}`;
    if (code) {
      extranetBreakdownByTokens.set(`${tokenBase}:${code}`, record);
    }
    const existingTok = extranetBreakdownByTokens.get(tokenBase);
    if (!existingTok || existingTok.expiresAt <= Date.now() || !code || existingTok.countryCode === code) {
      extranetBreakdownByTokens.set(tokenBase, record);
    }
  }
  return result;
}

export function getExtranetPlayerFloor(
  discipline: DisciplineCode,
  name: string,
  countryCode?: string | null,
): PlayerFloorResult | null {
  const now = Date.now();
  const code = normalizeBreakdownCountryCode(countryCode);
  const exactBase = `${discipline}:${normalizeBreakdownLookupKey(name)}`;
  if (code) {
    const exactCountry = extranetBreakdownStore.get(`${exactBase}:${code}`);
    if (exactCountry && exactCountry.expiresAt > now) return exactCountry.data;
  }
  const exact = extranetBreakdownStore.get(exactBase);
  if (exact && exact.expiresAt > now && (!code || !exact.countryCode || exact.countryCode === code)) {
    return exact.data;
  }

  const tokenPart = normalizeBreakdownTokenKey(name);
  if (tokenPart.length > 3) {
    const tokenBase = `${discipline}:${tokenPart}`;
    if (code) {
      const tokCountry = extranetBreakdownByTokens.get(`${tokenBase}:${code}`);
      if (tokCountry && tokCountry.expiresAt > now) return tokCountry.data;
    }
    const byTokens = extranetBreakdownByTokens.get(tokenBase);
    if (
      byTokens &&
      byTokens.expiresAt > now &&
      (!code || !byTokens.countryCode || byTokens.countryCode === code)
    ) {
      return byTokens.data;
    }
  }
  return null;
}

export function shortBwfLevelLabel(gradeCode: BwfGradeCode, tournamentName = ''): string {
  const lower = tournamentName.toLowerCase();
  switch (gradeCode) {
    case 'G1':
      return /olympic/.test(lower) ? 'Olympic Games' : 'World Champs';
    case 'G2L1':
      return 'World Tour Finals';
    case 'G2L2_500K':
    case 'G2L2_250K':
    case 'G2L2':
      return /asia/.test(lower) ? 'Asia Champs' : 'Super 1000';
    case 'G2L3_500K':
    case 'G2L3_250K':
    case 'G2L3':
      return 'Super 750';
    case 'G2L4':
      return /european/.test(lower) ? 'European Champs' : 'Super 500';
    case 'G2L5':
      return /pan\s*am/.test(lower) ? 'Pan Am Champs' : 'Super 300';
    case 'G2L6':
      return 'Super 100';
    case 'G3_IC':
      return 'Int. Challenge';
    case 'G3_IS':
      return 'Int. Series';
    case 'G3_FS':
      return 'Future Series';
    case 'G4':
      return /restricted/i.test(lower) ? 'Restricted Entry' : 'Regional';
    default:
      return 'BWF Graded';
  }
}

function isTeamEventName(name: string): boolean {
  return /\b(uber\s+cup|thomas\s+cup|thomas\s*(?:&|and)\s*uber|sudirman\s+cup|suhandinata\s+cup|team\s+championships?|team\s+event|mixed\s+team|men'?s\s*(?:&|and)\s*women'?s\s+team|male\s*(?:&|and)\s*female\s+cup|pan\s+am\s+(?:cup|team)|asian\s+games\s+.*team|sea\s+games\s+.*team|commonwealth\s+games\s+.*team|all\s+africa\s+.*team|oceania\s+.*team|european\s+.*team)\b/i.test(
    name,
  );
}

function partnerMatchesRow(rowHtml: string, partnerName: string): boolean {
  if (!partnerName) return true;
  const targetTokens = sortedTokensKey(partnerName).split(' ').filter(Boolean);
  if (targetTokens.length === 0) return true;
  const fullNames = [...rowHtml.matchAll(/<span class="tdh-lt-full">([\s\S]*?)<\/span>/gi)].map((m) =>
    sortedTokensKey(decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ''))),
  );
  return fullNames.some((fn) => {
    const fnTokens = fn.split(' ');
    const matched = targetTokens.filter((t) => fnTokens.includes(t));
    return matched.length >= Math.min(2, targetTokens.length);
  });
}

function solveTenthAndEleventhBestFromPriorScores(
  officialPoints: number,
  tournamentsCount: number | undefined,
  knownScoresDesc: number[],
  teamEventsCount: number,
): {
  tenthBestFloor: number;
  eleventhBestFloor: number;
  partition: PlayerFloorSolverPartition | null;
} {
  // Clause 5.1: fewer than 10 graded tournaments in last 52 weeks => 0 floor (100% addition)
  if (tournamentsCount !== undefined && tournamentsCount < 10) {
    const knownUsedCount = knownScoresDesc.length;
    const knownSum = knownScoresDesc.reduce((a, b) => a + b, 0);
    const unshownCount = Math.max(0, tournamentsCount - knownUsedCount);
    return {
      tenthBestFloor: 0,
      eleventhBestFloor: 0,
      partition: {
        knownUsedCount,
        unshownCount,
        unshownPointsTotal: Math.max(0, officialPoints - knownSum),
      },
    };
  }

  const T = tournamentsCount ?? Math.max(10, knownScoresDesc.length);
  const K = knownScoresDesc.length;
  const hasEleventh = tournamentsCount === undefined ? true : tournamentsCount > 10;

  if (K === 0) {
    const est10 = Math.round((officialPoints / 10) * 0.62);
    return {
      tenthBestFloor: est10,
      eleventhBestFloor: hasEleventh ? Math.round(est10 * 0.8) : 0,
      partition: null,
    };
  }

  // Case 1: All 10 counted tournaments are visible in knownScoresDesc
  if (K >= 10) {
    const sumTop10 = knownScoresDesc.slice(0, 10).reduce((a, b) => a + b, 0);
    if (sumTop10 >= officialPoints - 450) {
      const tenth = knownScoresDesc[9];
      const eleventh = hasEleventh
        ? (knownScoresDesc[10] ?? Math.round(tenth * 0.8))
        : 0;
      return {
        tenthBestFloor: tenth,
        eleventhBestFloor: eleventh,
        partition: {
          knownUsedCount: 10,
          unshownCount: 0,
          unshownPointsTotal: 0,
        },
      };
    }
  }

  // Case 2: Some of the player's Top 10 are unshown (Team Events or Grade 3 IC/IS/FS events).
  // Solve for the partition (m known scores + u unshown scores = 10) matching officialPoints.
  const maxUnshown = Math.max(teamEventsCount, T - K, 10 - Math.min(10, K));
  const minM = Math.max(0, 10 - maxUnshown);
  const maxM = Math.min(9, K);

  // Special exact check: when the player has teamEventsCount > 0 (e.g., Uber/Thomas/Sudirman Cup),
  // check if u === teamEventsCount explains the ENTIRE gap cleanly without inventing mystery Grade 3 titles!
  if (teamEventsCount > 0 && teamEventsCount <= maxUnshown) {
    const mTeam = 10 - teamEventsCount;
    if (mTeam >= minM && mTeam <= maxM) {
      const knownSum = knownScoresDesc.slice(0, mTeam).reduce((a, b) => a + b, 0);
      const gap = officialPoints - knownSum;
      const avgU = gap / teamEventsCount;
      const excludedNext = mTeam < K ? knownScoresDesc[mTeam] : 0;
      const minTeamScore = Math.max(excludedNext, Math.round((officialPoints / 10) * 0.6));
      const maxTeamScore = Math.round((officialPoints / 10) * 1.35);
      if (gap > 0 && avgU >= minTeamScore && avgU <= maxTeamScore) {
        const lastKept = mTeam > 0 ? knownScoresDesc[mTeam - 1] : Math.round(avgU);
        const tenth =
          mTeam > 0 && avgU >= lastKept
            ? lastKept
            : Math.max(excludedNext, Math.min(lastKept, Math.round(avgU)));
        const eleventh = hasEleventh
          ? (mTeam < K ? knownScoresDesc[mTeam] : Math.round(tenth * 0.8))
          : 0;
        return {
          tenthBestFloor: tenth,
          eleventhBestFloor: eleventh,
          partition: {
            knownUsedCount: mTeam,
            unshownCount: teamEventsCount,
            unshownPointsTotal: gap,
          },
        };
      }
    }
  }

  // General Grade 3 + Team Event solver
  const expectedUnshownAvg = Math.min(
    Math.max(1400, Math.round((officialPoints / 10) * 0.78)),
    teamEventsCount > 0 ? 4200 : 3800,
  );
  const maxPlausibleUnshown = Math.max(
    4000,
    Math.round((officialPoints / 10) * (teamEventsCount > 0 ? 1.2 : 1.08)),
  );

  let bestCandidate: {
    m: number;
    u: number;
    gap: number;
    avgU: number;
    distance: number;
    tenth: number;
    eleventh: number;
  } | null = null;

  for (let m = maxM; m >= minM; m--) {
    const u = 10 - m;
    if (u <= 0 || u > maxUnshown) continue;

    const knownSum = knownScoresDesc.slice(0, m).reduce((a, b) => a + b, 0);
    const gap = officialPoints - knownSum;
    if (gap <= 0) continue;

    const avgU = gap / u;
    const excludedNext = m < K ? knownScoresDesc[m] : 0;

    if (m < K && avgU < excludedNext) continue;
    if (avgU > maxPlausibleUnshown) continue;

    const lastKept = m > 0 ? knownScoresDesc[m - 1] : Math.round(avgU);
    const tenth =
      m > 0 && avgU >= lastKept
        ? lastKept
        : Math.max(excludedNext, Math.min(lastKept, Math.round(avgU * 0.92)));
    const eleventh = hasEleventh
      ? (m < K ? knownScoresDesc[m] : Math.round(tenth * 0.8))
      : 0;

    const distance = Math.abs(avgU - expectedUnshownAvg);
    if (!bestCandidate || distance < bestCandidate.distance) {
      bestCandidate = { m, u, gap, avgU, distance, tenth, eleventh };
    }
  }

  if (bestCandidate) {
    return {
      tenthBestFloor: bestCandidate.tenth,
      eleventhBestFloor: bestCandidate.eleventh,
      partition: {
        knownUsedCount: bestCandidate.m,
        unshownCount: bestCandidate.u,
        unshownPointsTotal: bestCandidate.gap,
      },
    };
  }

  // Relaxed fallback
  for (let m = maxM; m >= minM; m--) {
    const u = 10 - m;
    if (u <= 0) continue;
    const knownSum = knownScoresDesc.slice(0, m).reduce((a, b) => a + b, 0);
    const gap = officialPoints - knownSum;
    if (gap <= 0) continue;
    const avgU = gap / u;
    const excludedNext = m < K ? knownScoresDesc[m] : 0;
    if (m < K && avgU < excludedNext) continue;
    const lastKept = m > 0 ? knownScoresDesc[m - 1] : Math.round(avgU);
    const tenth =
      m > 0 && avgU >= lastKept ? lastKept : Math.max(excludedNext, Math.round(avgU * 0.85));
    const eleventh = hasEleventh
      ? (m < K ? knownScoresDesc[m] : Math.round(tenth * 0.8))
      : 0;
    return {
      tenthBestFloor: tenth,
      eleventhBestFloor: eleventh,
      partition: {
        knownUsedCount: m,
        unshownCount: u,
        unshownPointsTotal: gap,
      },
    };
  }

  const fallback10 = knownScoresDesc[Math.min(9, K - 1)] ?? Math.round((officialPoints / 10) * 0.62);
  const fallback11 = hasEleventh
    ? (knownScoresDesc[10] ?? Math.round(fallback10 * 0.8))
    : 0;
  const fallbackKnown = Math.min(10, K);
  const fallbackSum = knownScoresDesc.slice(0, fallbackKnown).reduce((a, b) => a + b, 0);
  return {
    tenthBestFloor: fallback10,
    eleventhBestFloor: fallback11,
    partition: {
      knownUsedCount: fallbackKnown,
      unshownCount: Math.max(0, 10 - fallbackKnown),
      unshownPointsTotal: Math.max(0, officialPoints - fallbackSum),
    },
  };
}

async function fetchSinglePlayerTenthBestFloor(
  req: PlayerFloorRequest,
  weekStart: string,
): Promise<PlayerFloorResult> {
  // 0. Official BWF Extranet 52-week breakdown takes top priority (exact official 10th-best & full history)
  const extranetCached = getExtranetPlayerFloor(req.discipline, req.name, req.countryCode);
  if (extranetCached) {
    return extranetCached;
  }

  // On Android Capacitor / Chrome Extension, query vue-rankingbreakdown directly if raw playerData is cached
  if (isChromiumClientRuntime()) {
    const rawRow = getCachedExtranetPlayerData(req.discipline, req.name, req.countryCode);
    if (rawRow) {
      const fetched = await fetchExtranetRankingBreakdown(req.discipline, rawRow, {
        name: req.name,
        officialPoints: req.officialPoints,
        tournamentsCount: req.tournamentsCount ?? null,
      }).catch(() => null);
      if (fetched && fetched.tournaments.length > 0) {
        const ingested = ingestExtranetPlayerBreakdown({
          discipline: req.discipline,
          name: req.name,
          countryCode: req.countryCode,
          officialPoints: req.officialPoints || fetched.officialPoints,
          tournamentsCount: req.tournamentsCount ?? fetched.tournamentsCount,
          tournaments: fetched.tournaments,
        });
        if (ingested) return ingested;
      }
    }
  }

  const isUnderTen = req.tournamentsCount !== undefined && req.tournamentsCount < 10;

  // Clause 5.1: < 10 tournaments => zero floor immediately when full breakdown is not needed
  if (isUnderTen && !req.includeBreakdown) {
    return {
      tenthBestFloor: 0,
      eleventhBestFloor: 0,
      countedPriorScores: [],
      priorTournaments: [],
      teamEventNames: [],
      solverPartition: null,
      source: 'under-10',
    };
  }

  const initialExtraTournaments: ParsedPriorTournament[] = (req.extraPriorTournaments ?? []).filter(
    (t) => t.points > 0,
  );
  const initialExtraScores: number[] =
    req.extraPriorScores && req.extraPriorScores.length > 0
      ? req.extraPriorScores.filter((n) => n > 0)
      : initialExtraTournaments.map((t) => t.points);

  if (!req.profileSlug) {
    const est10 = isUnderTen ? 0 : Math.round((req.officialPoints / 10) * 0.62);
    const est11 =
      isUnderTen || (req.tournamentsCount !== undefined && req.tournamentsCount <= 10)
        ? 0
        : Math.round(est10 * 0.8);
    const sortedExtra = [...initialExtraTournaments].sort((a, b) => b.points - a.points);
    return {
      tenthBestFloor: est10,
      eleventhBestFloor: est11,
      countedPriorScores: sortedExtra.map((t) => t.points),
      priorTournaments: sortedExtra,
      teamEventNames: [],
      solverPartition: null,
      source: isUnderTen ? 'under-10' : 'heuristic',
    };
  }

  const extraSig = initialExtraScores.slice().sort((a, b) => b - a).join(',');
  const extraToursSig = initialExtraTournaments
    .map((t) => `${t.tournament.toLowerCase()}:${t.points}:${t.isExpiring ? 1 : 0}`)
    .sort()
    .join('|');
  const cacheKey = `${req.discipline}:${req.profileSlug}:${req.officialPoints}:${req.tournamentsCount ?? 'x'}:${weekStart}:${extraSig}:${extraToursSig}`;
  const cached = playerFloorCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const inflight = playerFloorInFlight.get(cacheKey);
  if (inflight) return inflight;

  const isDoubles = req.discipline === 'MD' || req.discipline === 'WD' || req.discipline === 'XD';
  const nameParts = req.name.split('/').map((s) => s.trim()).filter(Boolean);
  const partnerName = isDoubles && nameParts.length >= 2 ? nameParts[1] : '';

  // 52-week lower cutoff = weekStart minus 364 days
  const [wy, wm, wd] = weekStart.split('-').map(Number);
  const cutoffDate = new Date(Date.UTC(wy, wm - 1, wd, 12, 0, 0));
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 364);
  const window52Start = formatUtcIsoDate(cutoffDate);

  const promise = (async (): Promise<PlayerFloorResult> => {
    try {
      const profileUrl = `https://www.badmintonpeople.com${req.profileSlug}`;
      const res = await fetch(profileUrl, {
        headers: { 'User-Agent': BROWSER_USER_AGENT },
        signal: AbortSignal.timeout(7500),
      });
      if (!res.ok) {
        const est10 = isUnderTen ? 0 : Math.round((req.officialPoints / 10) * 0.62);
        return {
          tenthBestFloor: est10,
          eleventhBestFloor: isUnderTen ? 0 : Math.round(est10 * 0.8),
          countedPriorScores: [...initialExtraScores].sort((a, b) => b - a),
          priorTournaments: [...initialExtraTournaments].sort((a, b) => b.points - a.points),
          teamEventNames: [],
          solverPartition: null,
          source: isUnderTen ? 'under-10' : 'heuristic',
        };
      }
      const html = await res.text();
      const kStart = html.indexOf('id="kampe"');
      if (kStart === -1) {
        const est10 = isUnderTen ? 0 : Math.round((req.officialPoints / 10) * 0.62);
        return {
          tenthBestFloor: est10,
          eleventhBestFloor: isUnderTen ? 0 : Math.round(est10 * 0.8),
          countedPriorScores: [...initialExtraScores].sort((a, b) => b - a),
          priorTournaments: [...initialExtraTournaments].sort((a, b) => b.points - a.points),
          teamEventNames: [],
          solverPartition: null,
          source: isUnderTen ? 'under-10' : 'heuristic',
        };
      }
      const kEnd = html.indexOf('</section>', kStart);
      const kBlock = html.slice(kStart, kEnd > kStart ? kEnd : kStart + 80000);

      const groups = kBlock.split(/<h4 class="tdh-lt-gruppe[^"]*"[^>]*>/i).slice(1);
      const priorScores: number[] = [...initialExtraScores];
      const priorTournaments: ParsedPriorTournament[] = [...initialExtraTournaments];
      const teamEventNames: string[] = [];

      for (const group of groups) {
        const h4End = group.indexOf('</h4>');
        if (h4End === -1) continue;
        const tName = decodeHtmlEntities(group.slice(0, h4End).replace(/<[^>]+>/g, ''));
        if (!tName || /qualifying/i.test(tName) || isExcludedNonWorldRankingEvent(tName)) {
          continue;
        }

        const body = group.slice(h4End + 5);
        const dayHeaders = [...body.matchAll(/class="tdh-l-m-day[^"]*"[^>]*>([^<]+)</gi)].map((m) =>
          decodeHtmlEntities(m[1]),
        );
        const firstDate = dayHeaders.map((h) => parseHumanDateToIso(h)).find(Boolean) ?? null;
        if (!firstDate) continue;

        // Strictly exclude current-week tournaments (>= weekStart) and expired (>52w ago)
        if (firstDate >= weekStart || firstDate < window52Start) continue;

        if (isTeamEventName(tName)) {
          const yearSuffix = firstDate.slice(0, 4);
          const labeledTeam = tName.includes(yearSuffix) ? tName : `${tName} ${yearSuffix}`;
          teamEventNames.push(labeledTeam);
          continue;
        }

        // Parse match rows within this tournament group
        const dayParts = body.split(/<div class="tdh-l-m-day tdh-l-kampe-dag[^"]*">/i).slice(1);
        let matchesWon = 0;
        let matchesLost = 0;
        let bestFinish = 99;
        let hadMatchingDisciplineMatch = false;

        for (const dp of dayParts) {
          const dhEnd = dp.indexOf('</div>');
          if (dhEnd === -1) continue;
          const dhText = decodeHtmlEntities(dp.slice(0, dhEnd).replace(/<[^>]+>/g, ''));
          if (/qualif/i.test(dhText)) continue;

          // If multi-discipline player header tags discipline (e.g. "Friday 27 Nov · WS · R32"), enforce match
          const discTagMatch = dhText.match(/·\s*(MS|WS|MD|WD|XD)\s*·/i);
          if (discTagMatch && discTagMatch[1].toUpperCase() !== req.discipline) {
            continue;
          }

          const rows = dp.slice(dhEnd + 6).split(/<div class="tdh-l-kampe-raekke/i).slice(1);
          for (const row of rows) {
            const isDoubleRow = /bp-dbl/i.test(row.slice(0, 120));
            if (isDoubles && !isDoubleRow) continue;
            if (!isDoubles && isDoubleRow) continue;
            if (isDoubles && partnerName && !partnerMatchesRow(row, partnerName)) continue;

            const rundeMatch = row.match(
              /class="tdh-l-kampe-runde"[^>]*>([^<]+)<i[^>]*title="(Won|Lost)"/i,
            );
            const fallbackWL = row.match(/title="(Won|Lost)"/i);
            const won = (rundeMatch?.[2] ?? fallbackWL?.[1] ?? '') === 'Won';
            const lost = (rundeMatch?.[2] ?? fallbackWL?.[1] ?? '') === 'Lost';
            if (!won && !lost) continue;

            const roundText =
              (rundeMatch ? decodeHtmlEntities(rundeMatch[1]) : '') ||
              (dhText.includes('·') ? dhText.split('·').pop()?.trim() ?? '' : '');
            if (!roundText || /qualif/i.test(roundText)) continue;

            hadMatchingDisciplineMatch = true;
            const tier = parseRoundTier(roundText);
            if (tier >= 7) continue;

            if (won) {
              matchesWon += 1;
              bestFinish = Math.min(bestFinish, Math.max(0, tier));
            } else {
              matchesLost += 1;
              bestFinish = Math.min(bestFinish, Math.min(7, tier + 1));
            }
          }
        }

        if (!hadMatchingDisciplineMatch || bestFinish > 7) continue;

        // BWF Clause 4.2.1: 0 wins + lost in R16 or better (after bye) => step back one round
        let adjustedFinish = bestFinish;
        if (matchesWon === 0 && matchesLost > 0 && adjustedFinish <= 4) {
          adjustedFinish = Math.min(6, adjustedFinish + 1);
        }

        const gradeCode = classifyBwfGrade(tName, '', '', firstDate);
        const is2027Super1000SinglesHistory =
          isBwf2027RulesEffective(firstDate) &&
          (req.discipline === 'MS' || req.discipline === 'WS') &&
          (gradeCode === 'G2L2' || gradeCode === 'G2L2_250K' || gradeCode === 'G2L2_500K');
        // BWF World Tour Super 1000 (except 2027+ 48-player singles) & Super 750 have 32-entry main draws;
        // clamp occasional BadmintonPeople "Round of 64" labels on Round 1 matches to R32 (finishIndex 5).
        if (
          adjustedFinish === 6 &&
          !is2027Super1000SinglesHistory &&
          (gradeCode === 'G2L2' ||
            gradeCode === 'G2L2_250K' ||
            gradeCode === 'G2L2_500K' ||
            gradeCode === 'G2L3' ||
            gradeCode === 'G2L3_250K' ||
            gradeCode === 'G2L3_500K') &&
          !/asia/i.test(tName)
        ) {
          adjustedFinish = 5;
        }
        const pts = getPointsForFinish(gradeCode, adjustedFinish, firstDate);
        if (pts > 0) {
          priorScores.push(pts);
          const yearStr = firstDate.slice(0, 4);
          const displayTourName = tName.includes(yearStr) ? tName : `${tName} ${yearStr}`;
          priorTournaments.push({
            tournament: displayTourName,
            date: firstDate,
            gradeCode,
            level: shortBwfLevelLabel(gradeCode, tName),
            round: finishIndexToLabel(adjustedFinish, false),
            points: pts,
            url: profileUrl,
          });
        }
      }

      priorScores.sort((a, b) => b - a);
      priorTournaments.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        return (b.date ?? '').localeCompare(a.date ?? '');
      });

      const { tenthBestFloor, eleventhBestFloor, partition } =
        solveTenthAndEleventhBestFromPriorScores(
          req.officialPoints,
          req.tournamentsCount,
          priorScores,
          teamEventNames.length,
        );

      const result: PlayerFloorResult = {
        tenthBestFloor,
        eleventhBestFloor,
        countedPriorScores: priorScores,
        priorTournaments,
        teamEventNames,
        solverPartition: partition,
        source: isUnderTen ? 'under-10' : priorScores.length > 0 ? 'profile-exact' : 'heuristic',
      };
      playerFloorCache.set(cacheKey, {
        expiresAt: Date.now() + PLAYER_FLOOR_TTL_MS,
        data: result,
      });
      return result;
    } catch {
      const est10 = isUnderTen ? 0 : Math.round((req.officialPoints / 10) * 0.62);
      return {
        tenthBestFloor: est10,
        eleventhBestFloor: isUnderTen ? 0 : Math.round(est10 * 0.8),
        countedPriorScores: [...initialExtraScores].sort((a, b) => b - a),
        priorTournaments: [...initialExtraTournaments].sort((a, b) => b.points - a.points),
        teamEventNames: [],
        solverPartition: null,
        source: isUnderTen ? 'under-10' : 'heuristic',
      };
    }
  })().finally(() => {
    playerFloorInFlight.delete(cacheKey);
  });

  playerFloorInFlight.set(cacheKey, promise);
  return promise;
}

export async function fetchSinglePlayerFloorWithBreakdown(
  req: PlayerFloorRequest,
  weekStart: string,
): Promise<PlayerFloorResult> {
  return fetchSinglePlayerTenthBestFloor({ ...req, includeBreakdown: true }, weekStart);
}

export async function fetchPlayersTenthBestFloors(
  requests: PlayerFloorRequest[],
  weekStart: string,
): Promise<Map<string, PlayerFloorResult>> {
  const results = new Map<string, PlayerFloorResult>();
  const BATCH_SIZE = 4;

  for (let i = 0; i < requests.length; i += BATCH_SIZE) {
    const batch = requests.slice(i, i + BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (r) => ({
        entryId: r.entryId,
        res: await fetchSinglePlayerTenthBestFloor(r, weekStart),
      })),
    );
    for (const item of settled) {
      results.set(item.entryId, item.res);
    }
  }

  return results;
}

export function buildPlayerLivePointsBreakdown(params: {
  officialPoints: number;
  tournamentsCount?: number;
  floorData: PlayerFloorResult | null;
  projection: LiveProjectionResult;
  matchedProgress?: PlayerTournamentProgress;
  matchedExpiring?: ExpiringResult;
  weekDisplay: string;
  weekStart?: string;
  weekEnd: string;
  activeTournamentNames?: string[];
}): LivePointsBreakdown {
  const {
    officialPoints,
    tournamentsCount,
    floorData,
    projection,
    matchedProgress,
    matchedExpiring,
    weekDisplay,
    weekStart,
    weekEnd,
    activeTournamentNames,
  } = params;

  const isUnderTen = tournamentsCount !== undefined && tournamentsCount < 10;
  const hasExplicitCounted = (floorData?.priorTournaments ?? []).some(
    (t) => t.isCounted === true,
  );
  const prior = [...(floorData?.priorTournaments ?? [])].sort((a, b) => {
    if (hasExplicitCounted) {
      const aFlag = a.isCounted === true ? 1 : 0;
      const bFlag = b.isCounted === true ? 1 : 0;
      if (bFlag !== aFlag) return bFlag - aFlag;
    }
    if (b.points !== a.points) return b.points - a.points;
    return (b.date ?? '').localeCompare(a.date ?? '');
  });
  const teamEventNames = floorData?.teamEventNames ?? [];
  const partition = floorData?.solverPartition ?? null;

  // Fallback when we don't have full 52-week profile history (e.g. ranks > 100 without BadmintonPeople profile)
  if (!floorData || (prior.length === 0 && !partition)) {
    const items: LiveBreakdownTournament[] = [];
    if (officialPoints > 0) {
      items.push({
        tournament: 'Official 52-Week Baseline (Best 10)',
        date: null,
        level: 'BWF Official',
        round: tournamentsCount ? `${Math.min(10, tournamentsCount)} counted events` : 'Official baseline',
        points: officialPoints,
        status: 'counted',
        isEstimated: true,
      });
    }
    if (matchedProgress && matchedProgress.earnedPoints > 0) {
      const enteredTop10 = projection.projectedDelta > 0 || projection.expiringPoints > 0;
      items.push({
        tournament: matchedProgress.tournamentName,
        date: weekEnd,
        level: shortBwfLevelLabel(matchedProgress.gradeCode, matchedProgress.tournamentName),
        round: matchedProgress.roundLabel,
        points: matchedProgress.earnedPoints,
        status: enteredTop10 ? 'live-in' : 'outside-top10',
        note: enteredTop10
          ? projection.replacedFloorPoints > 0
            ? `Replaces #10 (${projection.replacedFloorPoints.toLocaleString('en-US')} pts)`
            : 'Added this week'
          : 'Below #10 floor',
        url: matchedProgress.resultUrl,
      });
    }
    if (matchedExpiring && projection.expiringPoints > 0) {
      items.push({
        tournament: matchedExpiring.tournamentName,
        date: null,
        level: '52-Week Expiry',
        round: matchedExpiring.lastYearFinish,
        points: projection.expiringPoints,
        status: 'expiring',
        note: '52-week expiry (Clause 2.2)',
        url: matchedExpiring.resultUrl,
      });
    }
    return {
      officialPoints,
      livePoints: projection.projectedPoints,
      projectedDelta: projection.projectedDelta,
      nextPoints: projection.nextPoints,
      maxPoints: projection.maxPoints,
      nextRoundLabel: projection.liveActivity?.nextRoundLabel ?? null,
      tournamentsCount: tournamentsCount ?? null,
      countedSlots: tournamentsCount !== undefined ? Math.min(10, tournamentsCount) : 10,
      tenthBestFloor: floorData?.tenthBestFloor ?? null,
      eleventhBestFloor: floorData?.eleventhBestFloor ?? null,
      reconciliationDelta: 0,
      weekDisplay,
      specVersion: getBwfSpecMeta(weekStart ?? weekEnd).specVersion,
      items,
      note: 'Individual 52-week tournament history is available for BWF Top 100 entries; current-week live adjustments are shown above.',
    };
  }

  // Build Official Baseline Top-N (before current-week projection)
  let knownUsedCount = isUnderTen
    ? prior.length
    : Math.min(prior.length, partition ? partition.knownUsedCount : Math.min(10, prior.length));
  let unshownCount = partition?.unshownCount ?? 0;

  // Grade 3 events max out at 4,000 pts; if the solver grouped >1 slots averaging >4,500 pts
  // for a top-tier World Tour player with >= 9 parsed events (e.g. due to Dec World Tour Finals
  // or Super 1000 prize-money bonus tiers), keep the player's real World Tour events visible!
  if (!isUnderTen && unshownCount > 1 && prior.length >= 9) {
    const rawKnownSum = prior.slice(0, knownUsedCount).reduce((s, t) => s + t.points, 0);
    const rawGap = officialPoints - rawKnownSum;
    if (rawGap / unshownCount > 4500) {
      const preferredUnshown = Math.max(1, teamEventNames.length);
      const candidateKnown = Math.min(prior.length, 10 - preferredUnshown);
      const candidateSum = prior.slice(0, candidateKnown).reduce((s, t) => s + t.points, 0);
      if (candidateKnown > knownUsedCount && officialPoints - candidateSum > 0) {
        knownUsedCount = candidateKnown;
        unshownCount = 10 - candidateKnown;
      }
    }
  }

  // Track which prior items expire this week (explicitly tagged, 52-week rolling window, or prior-year edition of any active live event)
  const expiringItemNames = new Set(
    prior
      .filter(
        (t) =>
          t.isExpiring ||
          isPriorTournamentExpiringThisWeek(t, weekStart, matchedProgress, activeTournamentNames),
      )
      .map((t) => t.tournament.toLowerCase()),
  );

  const officialTop: LiveBreakdownTournament[] = prior.slice(0, knownUsedCount).map((t) => ({
    tournament: t.tournament,
    date: t.date,
    level: t.level,
    round: t.round,
    points: t.points,
    status: 'counted',
    url: t.url,
  }));

  // Exclude already-expiring outside-Top-10 items so they cannot be promoted as #11 or double-counted
  const outsideItems: LiveBreakdownTournament[] = prior
    .slice(knownUsedCount)
    .filter((t) => !expiringItemNames.has(t.tournament.toLowerCase()))
    .map((t) => ({
      tournament: t.tournament,
      date: t.date,
      level: t.level,
      round: t.round,
      points: t.points,
      status: 'outside-top10',
      url: t.url,
    }));

  // Add honest reconciliation row for unshown Team / Grade 3 / late-prev-year events in Official Top 10
  const knownOfficialSum = officialTop.reduce((sum, item) => sum + item.points, 0);
  const officialGap = officialPoints - knownOfficialSum;

  if (unshownCount > 0 && officialGap > 0) {
    const avgGap = officialGap / unshownCount;
    let label =
      avgGap > 5000 && unshownCount === 1
        ? 'Late-2025 Event / Super 1000 Bonus'
        : `Other 52-Week BWF Events (${unshownCount} ${unshownCount === 1 ? 'event' : 'events'})`;
    let level = avgGap > 5000 ? 'Prior 52-Wk / Bonus' : 'Team / Grade 3';
    let round = `${unshownCount} counted ${unshownCount === 1 ? 'slot' : 'slots'}`;

    if (teamEventNames.length > 0 && teamEventNames.length >= unshownCount) {
      label = teamEventNames.slice(0, unshownCount).join(', ');
      level = 'BWF Team Event';
      round = 'Team Points';
    } else if (teamEventNames.length > 0) {
      const rem = unshownCount - teamEventNames.length;
      label = `${teamEventNames.join(', ')} & ${rem} Other BWF ${rem === 1 ? 'Event' : 'Events'}`;
      level = 'Team & Other Graded';
      round = `${unshownCount} counted slots`;
    }

    officialTop.push({
      tournament: label,
      date: null,
      level,
      round,
      points: officialGap,
      status: 'counted',
      note: 'Derived from official BWF total',
      isEstimated: true,
    });
  }

  // Apply this week's exact live projection changes (Clause 2.2 + 5.1 / 5.2)
  const droppedItems: LiveBreakdownTournament[] = [];
  const liveAddedItems: LiveBreakdownTournament[] = [];

  if (projection.expiringPoints > 0) {
    const curYearPrefix = weekStart ? weekStart.slice(0, 4) : '';
    const isPriorYearItem = (item: LiveBreakdownTournament): boolean =>
      !curYearPrefix || !item.date || item.date.slice(0, 4) < curYearPrefix;

    // Find exact expiring tournament in officialTop (tagged isExpiring -> prior-year sameTournamentName -> prior-year point fallback)
    let expIdx = officialTop.findIndex(
      (item) =>
        !item.isEstimated &&
        isPriorYearItem(item) &&
        expiringItemNames.has(item.tournament.toLowerCase()),
    );
    if (expIdx === -1 && matchedExpiring) {
      expIdx = officialTop.findIndex(
        (item) =>
          !item.isEstimated &&
          isPriorYearItem(item) &&
          sameTournamentName(item.tournament, matchedExpiring.tournamentName),
      );
    }
    if (expIdx === -1) {
      expIdx = officialTop.findIndex(
        (item) =>
          !item.isEstimated && isPriorYearItem(item) && item.points === projection.expiringPoints,
      );
    }

    if (expIdx >= 0) {
      const [expItem] = officialTop.splice(expIdx, 1);
      droppedItems.push({
        ...expItem,
        status: 'expiring',
        note: '52-week expiry (Clause 2.2)',
      });
    } else if (matchedExpiring) {
      droppedItems.push({
        tournament: matchedExpiring.tournamentName,
        date: null,
        level: '52-Week Expiry',
        round: matchedExpiring.lastYearFinish,
        points: projection.expiringPoints,
        status: 'expiring',
        note: '52-week expiry (Clause 2.2)',
        url: matchedExpiring.resultUrl,
      });
    }

    const eleventhFloor = weekStart
      ? inspectFloorExpiringForWeek(floorData, weekStart, matchedProgress, activeTournamentNames)
          .nonExpiringEleventhFloor
      : (floorData.eleventhBestFloor ?? 0);
    if (matchedProgress && projection.earnedThisWeek > 0 && projection.earnedThisWeek >= eleventhFloor) {
      liveAddedItems.push({
        tournament: matchedProgress.tournamentName,
        date: weekEnd,
        level: shortBwfLevelLabel(matchedProgress.gradeCode, matchedProgress.tournamentName),
        round: matchedProgress.roundLabel,
        points: matchedProgress.earnedPoints,
        status: 'live-in',
        note: `Live this week · replaces expired (${projection.expiringPoints.toLocaleString('en-US')} pts)`,
        url: matchedProgress.resultUrl,
      });
    } else if (eleventhFloor > 0) {
      // Promote #11 tournament into Top 10 (respecting BWF Clause 5.2 max 1 Team Event)
      const isTeamBreakdownItem = (item: LiveBreakdownTournament): boolean =>
        isTeamEventName(item.tournament) ||
        teamEventNames.some((tn) => sameTournamentName(tn, item.tournament));
      const remainingTopHasTeam = officialTop.some(isTeamBreakdownItem);
      const promoIdx = outsideItems.findIndex(
        (item) =>
          item.points === eleventhFloor && (!remainingTopHasTeam || !isTeamBreakdownItem(item)),
      );
      if (promoIdx >= 0) {
        const [promoted] = outsideItems.splice(promoIdx, 1);
        liveAddedItems.push({
          ...promoted,
          status: 'live-in',
          note: 'Promoted from #11 into Top 10',
        });
      } else {
        liveAddedItems.push({
          tournament: 'Next-Best 52-Week Tournament (#11)',
          date: null,
          level: 'Promoted into Top 10',
          round: 'Replaces expired event',
          points: eleventhFloor,
          status: 'live-in',
          note: 'Promoted from #11 into Top 10',
          isEstimated: true,
        });
      }

      if (matchedProgress && matchedProgress.earnedPoints > 0) {
        outsideItems.unshift({
          tournament: matchedProgress.tournamentName,
          date: weekEnd,
          level: shortBwfLevelLabel(matchedProgress.gradeCode, matchedProgress.tournamentName),
          round: matchedProgress.roundLabel,
          points: matchedProgress.earnedPoints,
          status: 'outside-top10',
          note: `Live this week · below #11 (${eleventhFloor.toLocaleString('en-US')} pts)`,
          url: matchedProgress.resultUrl,
        });
      }
    }
  } else if (matchedProgress && projection.earnedThisWeek > 0) {
    if (isUnderTen) {
      liveAddedItems.push({
        tournament: matchedProgress.tournamentName,
        date: weekEnd,
        level: shortBwfLevelLabel(matchedProgress.gradeCode, matchedProgress.tournamentName),
        round: matchedProgress.roundLabel,
        points: matchedProgress.earnedPoints,
        status: 'live-in',
        note: 'Live this week · added (<10 events)',
        url: matchedProgress.resultUrl,
      });
    } else if (projection.projectedDelta > 0) {
      // Replace the #10 floor tournament
      let repIdx = -1;
      for (let i = officialTop.length - 1; i >= 0; i--) {
        if (!officialTop[i].isEstimated && officialTop[i].points === projection.replacedFloorPoints) {
          repIdx = i;
          break;
        }
      }
      if (repIdx >= 0) {
        const [replaced] = officialTop.splice(repIdx, 1);
        droppedItems.push({
          ...replaced,
          status: 'replaced',
          note: 'Replaced #10 score this week',
        });
      } else if (projection.replacedFloorPoints > 0) {
        // Reduce estimated unshown bucket if the replaced #10 came from it
        const estRow = officialTop.find((i) => i.isEstimated);
        if (estRow && estRow.points > projection.replacedFloorPoints) {
          estRow.points -= projection.replacedFloorPoints;
        }
        droppedItems.push({
          tournament: '10th-Best 52-Week Event',
          date: null,
          level: 'Previous #10 Floor',
          round: 'Dropped out of Top 10',
          points: projection.replacedFloorPoints,
          status: 'replaced',
          note: 'Replaced #10 score this week',
          isEstimated: true,
        });
      }

      liveAddedItems.push({
        tournament: matchedProgress.tournamentName,
        date: weekEnd,
        level: shortBwfLevelLabel(matchedProgress.gradeCode, matchedProgress.tournamentName),
        round: matchedProgress.roundLabel,
        points: matchedProgress.earnedPoints,
        status: 'live-in',
        note: `Live this week · replaces #10 (${projection.replacedFloorPoints.toLocaleString('en-US')} pts)`,
        url: matchedProgress.resultUrl,
      });
    } else {
      outsideItems.unshift({
        tournament: matchedProgress.tournamentName,
        date: weekEnd,
        level: shortBwfLevelLabel(matchedProgress.gradeCode, matchedProgress.tournamentName),
        round: matchedProgress.roundLabel,
        points: matchedProgress.earnedPoints,
        status: 'outside-top10',
        note: `Live this week · below #10 floor (${projection.replacedFloorPoints.toLocaleString('en-US')} pts)`,
        url: matchedProgress.resultUrl,
      });
    }
  }

  // If an expiring event was outside Top 10 (expiringPoints === 0), tag it clearly in outsideItems
  if (matchedExpiring && projection.expiringPoints === 0) {
    const outExp = outsideItems.find((item) =>
      sameTournamentName(item.tournament, matchedExpiring.tournamentName),
    );
    if (outExp) {
      outExp.note = '52-week expiry (outside Top 10 · no impact)';
    }
  }

  // Combine active counted items sorted descending by points (estimated grouped row last among counted)
  const activeCounted = [...liveAddedItems, ...officialTop].sort((a, b) => {
    if (Boolean(a.isEstimated) !== Boolean(b.isEstimated)) {
      return a.isEstimated ? 1 : -1;
    }
    return b.points - a.points;
  });

  const activeSum = activeCounted.reduce((sum, item) => sum + item.points, 0);
  const reconciliationDelta = projection.projectedPoints - activeSum;

  const countedSlots = isUnderTen
    ? Math.min(10, (tournamentsCount ?? activeCounted.length) + (liveAddedItems.length > 0 ? 1 : 0))
    : 10;

  const hasEstimatedRow = activeCounted.some((i) => i.isEstimated);
  const note = hasEstimatedRow
    ? 'Includes BWF Team Events or Grade 3 / earlier 52-week results reconciled directly against the official BWF total.'
    : reconciliationDelta !== 0
      ? 'Individual tournament values reflect standard BWF V6.0 point tables; minor difference reflects Super 1000 prize-money bonus tiers or pre-April 2026 V5.0 scoring.'
      : undefined;

  return {
    officialPoints,
    livePoints: projection.projectedPoints,
    projectedDelta: projection.projectedDelta,
    nextPoints: projection.nextPoints,
    maxPoints: projection.maxPoints,
    nextRoundLabel: projection.liveActivity?.nextRoundLabel ?? null,
    tournamentsCount: tournamentsCount ?? null,
    countedSlots,
    tenthBestFloor: floorData.tenthBestFloor,
    eleventhBestFloor: floorData.eleventhBestFloor,
    reconciliationDelta,
    weekDisplay,
    specVersion: getBwfSpecMeta(weekStart ?? weekEnd).specVersion,
    items: [...activeCounted, ...droppedItems, ...outsideItems],
    note,
  };
}

// ============================================================================
// MAIN ORCHESTRATOR: LOAD CURRENT WEEK TOURNAMENTS + LIVE RESULTS + EXPIRING
// ============================================================================

function matchWikiMeta(
  tournamentName: string,
  wikiEvents: WikiSeasonEventMeta[],
): WikiSeasonEventMeta | undefined {
  return wikiEvents.find((ev) => sameTournamentName(tournamentName, ev.name));
}

function sameTournamentName(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const na = norm(a);
  const nb = norm(b);
  const aIsWtf = /world\s+tour\s+finals/.test(na);
  const bIsWtf = /world\s+tour\s+finals/.test(nb);
  if (aIsWtf || bIsWtf) return aIsWtf && bIsWtf;
  if (isTeamEventName(na) !== isTeamEventName(nb)) return false;

  const clean = (s: string) =>
    s
      .replace(
        /\b(international|open|masters|super|tour|world|finals|championships?|badminton|challenge|series|future|yonex|sunrise|hsbc|victor|daihatsu|perodua|petronas|toyota|lining|li-ning|bwf|cup|classic|grand|prix|202\d)\b/g,
        ' ',
      )
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !/^\d+$/.test(w));
  const ka = clean(na);
  const kb = clean(nb);
  return ka.length > 0 && kb.length > 0 && ka.some((w) => kb.includes(w));
}

function getIsoYearWeek(isoDate: string): { year: number; week: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}

function parsePriorTournamentYearWeek(
  dateStr: string | null | undefined,
): { year: number; week: number } | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const bwfWeek = /^(\d{4})\s*\/\s*(\d{1,2})$/.exec(trimmed);
  if (bwfWeek) {
    return { year: Number(bwfWeek[1]), week: Number(bwfWeek[2]) };
  }
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (isoMatch) {
    return getIsoYearWeek(isoMatch[1]);
  }
  return null;
}

const SPONSOR_STOPWORDS = new Set([
  'yonex',
  'sunrise',
  'victor',
  'lining',
  'felet',
  'polytron',
  'sathio',
  'group',
  'crowne',
  'plaza',
  'antica',
  'sands',
  'ltd',
  'toyota',
  'daihatsu',
  'petronas',
  'kff',
  'kapal',
  'api',
  'perodua',
  'aig',
  'hosted',
  'by',
  'pong',
  'bank',
  'princess',
  'sirivannavari',
  'ciputra',
  'hanoi',
  'byd',
  'totalenergies',
  'hsbc',
  'bwf',
  'world',
  'tour',
  'presented',
  'the',
]);

function normalizeCoreEventTitle(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b20\d{2}\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => {
      if (!tok || tok.length < 2) return false;
      if (SPONSOR_STOPWORDS.has(tok)) return false;
      if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xx|xxi|xxv|xxix|xxx)$/.test(tok)) {
        return false;
      }
      return true;
    })
    .join(' ');
}

function isSameAnnualTournamentEdition(
  priorTournamentName: string,
  priorDate: string | null | undefined,
  currentTournamentName: string,
  currentYear: number,
): boolean {
  const priorCore = normalizeCoreEventTitle(priorTournamentName);
  const currentCore = normalizeCoreEventTitle(currentTournamentName);
  if (!priorCore || !currentCore || priorCore !== currentCore) return false;

  const priorYw = parsePriorTournamentYearWeek(priorDate);
  if (priorYw) {
    return priorYw.year < currentYear;
  }
  const yearInName = /\b(20\d{2})\b/.exec(priorTournamentName);
  if (yearInName) {
    return Number(yearInName[1]) < currentYear;
  }
  return true;
}

export function isPriorTournamentExpiringThisWeek(
  prior: ParsedPriorTournament,
  weekStartIso: string | undefined,
  matchedProgress?: PlayerTournamentProgress,
  activeTournamentNames?: string[],
): boolean {
  if (prior.isExpiring) return true;
  if (!weekStartIso) return false;

  const curYw = getIsoYearWeek(weekStartIso);
  if (!curYw) return false;

  const priorYw = parsePriorTournamentYearWeek(prior.date);
  // BWF Clause 2.2: 52-week rolling window — any result from same week (or earlier) in prior year expires
  if (priorYw && (priorYw.year < curYw.year - 1 || (priorYw.year === curYw.year - 1 && priorYw.week <= curYw.week))) {
    return true;
  }

  // Same annual tournament's previous-year edition cannot be counted alongside the new edition
  if (
    matchedProgress &&
    isSameAnnualTournamentEdition(
      prior.tournament,
      prior.date,
      matchedProgress.tournamentName,
      curYw.year,
    )
  ) {
    return true;
  }

  // BWF Clause 2.2: When a recurring annual tournament (e.g. BWF World Tour Finals) is held in an
  // earlier calendar week than the prior year, the prior-year edition expires for ALL players —
  // including players who did not qualify for or enter the current edition.
  if (
    activeTournamentNames &&
    activeTournamentNames.length > 0 &&
    activeTournamentNames.some((tourName) =>
      isSameAnnualTournamentEdition(prior.tournament, prior.date, tourName, curYw.year),
    )
  ) {
    return true;
  }

  return false;
}

export interface FloorExpiryInfo {
  expiringCounted: ParsedPriorTournament | null;
  nonExpiringEleventhFloor: number;
}

export function inspectFloorExpiringForWeek(
  floorData: PlayerFloorResult | null | undefined,
  weekStartIso: string | undefined,
  matchedProgress?: PlayerTournamentProgress,
  activeTournamentNames?: string[],
): FloorExpiryInfo {
  if (!floorData || !weekStartIso || floorData.priorTournaments.length === 0) {
    return {
      expiringCounted: null,
      nonExpiringEleventhFloor: floorData?.eleventhBestFloor ?? 0,
    };
  }

  const hasExplicitCounted = floorData.priorTournaments.some((t) => t.isCounted === true);
  const knownTopCount = floorData.solverPartition
    ? Math.min(10, Math.max(0, floorData.solverPartition.knownUsedCount))
    : 10;
  const counted = hasExplicitCounted
    ? floorData.priorTournaments.filter((t) => t.isCounted === true)
    : floorData.priorTournaments.slice(0, knownTopCount);
  const outside = hasExplicitCounted
    ? floorData.priorTournaments.filter((t) => t.isCounted !== true)
    : floorData.priorTournaments.slice(knownTopCount);

  const curYw = getIsoYearWeek(weekStartIso);
  const expiringCountedList = counted.filter((t) =>
    isPriorTournamentExpiringThisWeek(t, weekStartIso, matchedProgress, activeTournamentNames),
  );

  // Prefer the exact previous-year edition of the active tournament if multiple somehow matched
  let expiringCounted: ParsedPriorTournament | null = null;
  if (expiringCountedList.length > 0) {
    expiringCounted =
      (matchedProgress && curYw
        ? expiringCountedList.find((t) =>
            isSameAnnualTournamentEdition(
              t.tournament,
              t.date,
              matchedProgress.tournamentName,
              curYw.year,
            ),
          )
        : undefined) ??
      [...expiringCountedList].sort((a, b) => b.points - a.points)[0] ??
      null;
  }

  // BWF Clause 5.2: At most ONE Team Event may be counted in a player's Top 10.
  // If a non-expiring Team Event remains in counted, a 2nd Team Event in outside is ineligible
  // to be promoted as #11 (conversely, if the expiring event IS the Team Event, a 2nd Team Event becomes eligible).
  const isFloorTeamEvent = (t: ParsedPriorTournament): boolean =>
    isTeamEventName(t.tournament) ||
    floorData.teamEventNames.some((tn) => sameTournamentName(tn, t.tournament));
  const remainingCountedHasTeam = counted.some(
    (t) => t !== expiringCounted && isFloorTeamEvent(t),
  );

  const remainingOutside = outside
    .filter(
      (t) =>
        !isPriorTournamentExpiringThisWeek(t, weekStartIso, matchedProgress, activeTournamentNames) &&
        !(remainingCountedHasTeam && isFloorTeamEvent(t)),
    )
    .sort((a, b) => b.points - a.points);

  const totalCountedSlots =
    counted.length + (hasExplicitCounted ? 0 : (floorData.solverPartition?.unshownCount ?? 0));
  const nonExpiringEleventhFloor =
    totalCountedSlots >= 10 && remainingOutside.length > 0
      ? remainingOutside[0].points
      : outside.length === 0
        ? floorData.eleventhBestFloor
        : 0;

  return {
    expiringCounted,
    nonExpiringEleventhFloor,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_DISCIPLINES: DisciplineCode[] = ['MS', 'WS', 'MD', 'WD', 'XD'];

let extranetWeekCache: { data: ExtranetSyncPayload; expiresAt: number } | null = null;

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function isSafeBwfUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'bwfbadminton.com' || parsed.hostname.endsWith('.bwfbadminton.com'))
    );
  } catch {
    return false;
  }
}

/**
 * Validates and ingests a client-fetched BWF Extranet current-week dataset
 * (from `https://extranet-lv.bwfbadminton.com`) into the live engine cache.
 */
export function ingestExtranetSyncPayload(raw: unknown): {
  accepted: boolean;
  tournamentCount: number;
  matchCount: number;
  reason?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { accepted: false, tournamentCount: 0, matchCount: 0, reason: 'Invalid payload.' };
  }

  const obj = raw as Record<string, unknown>;
  const weekStart = sanitizeString(obj.weekStart, 12);
  const weekEnd = sanitizeString(obj.weekEnd, 12);
  const todayIso = sanitizeString(obj.todayIso, 12);
  if (!ISO_DATE_RE.test(weekStart) || !ISO_DATE_RE.test(weekEnd) || !ISO_DATE_RE.test(todayIso)) {
    return { accepted: false, tournamentCount: 0, matchCount: 0, reason: 'Invalid week window dates.' };
  }

  const currentWindow = getCurrentTournamentWeekWindow();
  const maxAcceptedEnd =
    currentWindow.calendarWeekEnd > currentWindow.weekEnd
      ? currentWindow.calendarWeekEnd
      : currentWindow.weekEnd;
  // Allow pending prior week through current calendar week for Monday/Tuesday overlap
  if (weekEnd < currentWindow.weekStart || weekStart > maxAcceptedEnd) {
    return {
      accepted: false,
      tournamentCount: 0,
      matchCount: 0,
      reason: 'Extranet payload is outside the active tournament week.',
    };
  }

  if (!Array.isArray(obj.tournaments)) {
    return { accepted: false, tournamentCount: 0, matchCount: 0, reason: 'Missing tournaments array.' };
  }

  const validatedTournaments: ExtranetTournamentPayload[] = [];
  let totalMatches = 0;

  for (const item of obj.tournaments.slice(0, 25)) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const tmtId = sanitizeString(t.tmtId, 32);
    const code = sanitizeString(t.code, 48);
    const name = sanitizeString(t.name, 140);
    const startDate = sanitizeString(t.startDate, 12);
    const endDate = sanitizeString(t.endDate, 12);
    if (!tmtId || !name || !ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate)) continue;

    const slug = sanitizeString(t.slug, 140) || slugifyTournament(name);
    const rawUrl = sanitizeString(t.bwfResultsUrl, 260);
    const bwfResultsUrl = isSafeBwfUrl(rawUrl)
      ? rawUrl
      : `https://bwfbadminton.com/tournament/${encodeURIComponent(tmtId)}/${encodeURIComponent(slug)}/results/${todayIso}`;

    const rawByDisc =
      t.matchesByDiscipline && typeof t.matchesByDiscipline === 'object'
        ? (t.matchesByDiscipline as Record<string, unknown>)
        : {};

    const matchesByDiscipline: Record<DisciplineCode, ExtranetMatchRecord[]> = {
      MS: [],
      WS: [],
      MD: [],
      WD: [],
      XD: [],
    };

    for (const disc of VALID_DISCIPLINES) {
      const list = Array.isArray(rawByDisc[disc]) ? (rawByDisc[disc] as unknown[]) : [];
      const cleanList: ExtranetMatchRecord[] = [];
      for (const mRaw of list.slice(0, 400)) {
        if (!mRaw || typeof mRaw !== 'object') continue;
        const m = mRaw as Record<string, unknown>;
        const roundTier = Number(m.roundTier);
        if (!Number.isInteger(roundTier) || roundTier < 0 || roundTier > 7) continue;

        const isScheduled = Boolean(m.isScheduled);
        const winnerNames = Array.isArray(m.winnerNames)
          ? m.winnerNames.map((n) => sanitizeString(n, 90)).filter((n) => n.length >= 2).slice(0, 2)
          : [];
        const loserNames = Array.isArray(m.loserNames)
          ? m.loserNames.map((n) => sanitizeString(n, 90)).filter((n) => n.length >= 2).slice(0, 2)
          : [];
        if (isScheduled) {
          if (winnerNames.length === 0 && loserNames.length === 0) continue;
        } else if (winnerNames.length === 0 || loserNames.length === 0) {
          continue;
        }

        const matchDateRaw = sanitizeString(m.matchDate, 12);
        cleanList.push({
          roundRaw: sanitizeString(m.roundRaw, 64) || 'Main Draw',
          roundTier,
          matchDate: ISO_DATE_RE.test(matchDateRaw) ? matchDateRaw : todayIso,
          winnerNames,
          loserNames,
          winnerCountry: sanitizeString(m.winnerCountry, 48),
          loserCountry: sanitizeString(m.loserCountry, 48),
          score: sanitizeString(m.score, 64),
          isWalkover: Boolean(m.isWalkover),
          ...(isScheduled ? { isScheduled: true } : {}),
        });
      }
      matchesByDiscipline[disc] = cleanList;
      totalMatches += cleanList.filter((m) => !m.isScheduled).length;
    }

    const hasAnySyncedMatch = VALID_DISCIPLINES.some((d) => matchesByDiscipline[d].length > 0);
    const day1SchedulePublished =
      typeof t.day1SchedulePublished === 'boolean'
        ? t.day1SchedulePublished || hasAnySyncedMatch
        : hasAnySyncedMatch;

    validatedTournaments.push({
      tmtId,
      code,
      name,
      slug,
      category: sanitizeString(t.category, 80),
      host: sanitizeString(t.host, 100) || 'International',
      venue: sanitizeString(t.venue, 120),
      prizeMoney: t.prizeMoney ? sanitizeString(t.prizeMoney, 40) : null,
      startDate,
      endDate,
      bwfResultsUrl,
      day1SchedulePublished,
      matchesByDiscipline,
    });
  }

  extranetWeekCache = {
    data: {
      weekStart,
      weekEnd,
      todayIso,
      fetchedAt: new Date().toISOString(),
      tournaments: validatedTournaments,
    },
    expiresAt: Date.now() + LIVE_WEEK_TTL_MS,
  };

  // Invalidate derived live week cache so the next request immediately reflects official BWF Extranet data
  liveWeekCache = null;

  return {
    accepted: true,
    tournamentCount: validatedTournaments.length,
    matchCount: totalMatches,
  };
}

export function getExtranetLiveSyncStatus(): {
  fresh: boolean;
  syncedAt: string | null;
  expiresAt: number | null;
} {
  const now = Date.now();
  if (extranetWeekCache && extranetWeekCache.expiresAt > now) {
    return {
      fresh: true,
      syncedAt: extranetWeekCache.data.fetchedAt,
      expiresAt: extranetWeekCache.expiresAt,
    };
  }
  return {
    fresh: false,
    syncedAt: extranetWeekCache?.data.fetchedAt ?? null,
    expiresAt: extranetWeekCache?.expiresAt ?? null,
  };
}

export async function loadLiveWeekDataset(forceRefresh = false): Promise<LiveWeekDataset> {
  if (!forceRefresh && liveWeekCache && liveWeekCache.expiresAt > Date.now()) {
    return liveWeekCache.data;
  }
  if (!forceRefresh && liveWeekInFlight) {
    return liveWeekInFlight;
  }

  liveWeekInFlight = (async () => {
    const window = getCurrentTournamentWeekWindow();
    const rangeEnd =
      window.calendarWeekEnd > window.weekEnd ? window.calendarWeekEnd : window.weekEnd;
    const hasCalendarAhead = window.calendarWeekStart > window.weekStart;
    const combinedDiscoveryWindow: TournamentWeekWindow = hasCalendarAhead
      ? { ...window, weekEnd: rangeEnd }
      : window;

    // If running directly in a Chromium/WebView runtime (Chrome Extension MV3 or Android Capacitor),
    // fetch official BWF Extranet data directly; otherwise use the browser-synced Extranet cache if fresh.
    const resolveExtranetData = async (): Promise<ExtranetSyncPayload | null> => {
      if (
        !forceRefresh &&
        extranetWeekCache &&
        extranetWeekCache.expiresAt > Date.now() &&
        extranetWeekCache.data.weekEnd >= window.weekStart &&
        extranetWeekCache.data.weekStart <= rangeEnd
      ) {
        return extranetWeekCache.data;
      }
      if (isChromiumClientRuntime()) {
        try {
          const direct = await fetchExtranetCurrentWeekDataset();
          if (direct && direct.tournaments.length > 0) {
            extranetWeekCache = {
              data: direct,
              expiresAt: Date.now() + LIVE_WEEK_TTL_MS,
            };
            return direct;
          }
        } catch {
          // Fall back to existing cache or secondary sources
        }
      }
      if (
        extranetWeekCache &&
        extranetWeekCache.expiresAt > Date.now() &&
        extranetWeekCache.data.weekEnd >= window.weekStart &&
        extranetWeekCache.data.weekStart <= rangeEnd
      ) {
        return extranetWeekCache.data;
      }
      return null;
    };

    const calendarWindow: TournamentWeekWindow = hasCalendarAhead
      ? (() => {
          const [cy, cm, cd] = window.calendarWeekStart.split('-').map(Number);
          const cMon = new Date(Date.UTC(cy, cm - 1, cd, 12, 0, 0));
          const cSun = new Date(cMon);
          cSun.setUTCDate(cMon.getUTCDate() + 6);
          const fmtShort = (d: Date) =>
            d.toLocaleDateString('en-US', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              timeZone: 'UTC',
            });
          const cDailyDates: string[] = [];
          for (let i = 0; i < 7; i++) {
            const dt = new Date(cMon);
            dt.setUTCDate(cMon.getUTCDate() + i);
            cDailyDates.push(formatUtcIsoDate(dt));
          }
          return {
            ...window,
            year: window.calendarYear,
            weekStart: window.calendarWeekStart,
            weekEnd: window.calendarWeekEnd,
            weekDisplay: `${fmtShort(cMon)} – ${fmtShort(cSun)}, ${cSun.getUTCFullYear()}`,
            bwfCalendarUrl: `https://corporate.bwfbadminton.com/events/calendar/${window.calendarYear}/remaining/0/-1/`,
            dailyDates: cDailyDates,
          };
        })()
      : window;

    // Run BWF Extranet (when available), BWF corporate calendar check, Wikipedia season metadata
    // (including current calendar week's ongoing events when prior week is still pending Tuesday publication),
    // BadmintonPeople live tournaments, Badonavi discovery, and previous-year 52-week rolling window in parallel.
    const priorWeekMeta = (() => {
      const pMon = new Date(`${window.weekStart}T00:00:00Z`);
      pMon.setUTCDate(pMon.getUTCDate() - 7);
      const pSun = new Date(pMon.getTime());
      pSun.setUTCDate(pMon.getUTCDate() + 6);
      return {
        year: pMon.getUTCFullYear(),
        weekStart: pMon.toISOString().slice(0, 10),
        weekEnd: pSun.toISOString().slice(0, 10),
      };
    })();

    const [
      extranetData,
      bwfDirect,
      wikiPending,
      wikiCalendarCurrent,
      wikiPriorWeek,
      bpCards,
      badonaviListings,
      prevYearWindow,
      prevYearCalendarWindow,
    ] = await Promise.all([
      resolveExtranetData(),
      tryFetchBwfCorporateCalendar(window),
      fetchWikiSeasonWeekMeta(window.year, window.weekStart, window.weekEnd),
      hasCalendarAhead
        ? fetchWikiSeasonWeekMeta(
            window.calendarYear,
            window.calendarWeekStart,
            window.calendarWeekEnd,
          )
        : Promise.resolve({ events: [] as WikiSeasonEventMeta[], rawWeekBlock: '' }),
      !hasCalendarAhead && priorWeekMeta.year === window.year
        ? fetchWikiSeasonWeekMeta(
            priorWeekMeta.year,
            priorWeekMeta.weekStart,
            priorWeekMeta.weekEnd,
          )
        : Promise.resolve({ events: [] as WikiSeasonEventMeta[], rawWeekBlock: '' }),
      discoverBadmintonPeopleCurrentWeekTournaments(combinedDiscoveryWindow),
      discoverBadonaviCurrentWeekTournaments(combinedDiscoveryWindow),
      fetchPrevYearRollingWindow(window),
      hasCalendarAhead
        ? fetchPrevYearRollingWindow(calendarWindow)
        : Promise.resolve(null),
    ]);

    // Merge pending-week and current-calendar-week Wikipedia events (deduped by tournament name)
    const wikiEventsMerged: WikiSeasonEventMeta[] = [...wikiPending.events];
    for (const ev of wikiCalendarCurrent.events) {
      if (!wikiEventsMerged.some((existing) => sameTournamentName(existing.name, ev.name))) {
        wikiEventsMerged.push(ev);
      }
    }
    const wikiCurrent = {
      events: wikiEventsMerged,
      rawWeekBlock: `${wikiPending.rawWeekBlock}\n${wikiCalendarCurrent.rawWeekBlock}`,
    };

    const { expiringByDiscipline: pendingExpiringByDisc, prevYearActiveByDiscipline } = prevYearWindow;
    const extranetTournaments = extranetData?.tournaments ?? [];

    const progressByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]> = {
      MS: [],
      WS: [],
      MD: [],
      WD: [],
      XD: [],
    };
    const completedProgressByDiscipline: Record<DisciplineCode, PlayerTournamentProgress[]> = {
      MS: [],
      WS: [],
      MD: [],
      WD: [],
      XD: [],
    };
    const ongoingTournaments: CurrentWeekTournament[] = [];
    const completedTournaments: CurrentWeekTournament[] = [];
    let ongoingMatchesProcessed = 0;
    let totalMatchesProcessed = 0;

    // Unified live match sync: merge official BWF Extranet, BadmintonPeople, Wikipedia, and Badonavi
    if (
      extranetTournaments.length > 0 ||
      bpCards.length > 0 ||
      wikiCurrent.events.length > 0 ||
      badonaviListings.length > 0
    ) {
      interface UnifiedEvent {
        name: string;
        extranet?: ExtranetTournamentPayload;
        bpCard?: BadmintonPeopleTournamentCard;
        wikiEv?: WikiSeasonEventMeta;
        badonavi?: BadonaviTournamentListing;
      }

      const unified: UnifiedEvent[] = [];
      const usedBpPaths = new Set<string>();
      const usedBadonaviIds = new Set<string>();

      const takeMatchingBp = (name: string): BadmintonPeopleTournamentCard | undefined => {
        const match = bpCards.find(
          (c) => !usedBpPaths.has(c.slugPath) && sameTournamentName(name, c.name),
        );
        if (match) usedBpPaths.add(match.slugPath);
        return match;
      };

      const takeMatchingBadonavi = (name: string): BadonaviTournamentListing | undefined => {
        const match = badonaviListings.find(
          (b) => !usedBadonaviIds.has(b.id) && sameTournamentName(name, b.name),
        );
        if (match) usedBadonaviIds.add(match.id);
        return match;
      };

      // 1. Seed from official BWF Extranet tournaments first (exact official names, IDs, categories & live results)
      for (const ext of extranetTournaments) {
        const wikiEv = matchWikiMeta(ext.name, wikiCurrent.events);
        const bpCard = takeMatchingBp(ext.name) ?? (wikiEv ? takeMatchingBp(wikiEv.name) : undefined);
        const badonavi =
          takeMatchingBadonavi(ext.name) ?? (wikiEv ? takeMatchingBadonavi(wikiEv.name) : undefined);
        unified.push({ name: ext.name, extranet: ext, bpCard, wikiEv, badonavi });
      }

      // 2. Add any remaining BadmintonPeople current-week events
      for (const card of bpCards) {
        if (usedBpPaths.has(card.slugPath)) continue;
        if (unified.some((u) => sameTournamentName(u.name, card.name))) continue;
        const wikiEv = matchWikiMeta(card.name, wikiCurrent.events);
        const badonavi = takeMatchingBadonavi(card.name) ?? (wikiEv ? takeMatchingBadonavi(wikiEv.name) : undefined);
        unified.push({ name: card.name, bpCard: card, wikiEv, badonavi });
      }

      // 3. Add any remaining Wikipedia current-week calendar events
      for (const ev of wikiCurrent.events) {
        if (!unified.some((u) => sameTournamentName(u.name, ev.name))) {
          const badonavi = takeMatchingBadonavi(ev.name);
          unified.push({ name: `${ev.name} ${window.year}`, wikiEv: ev, badonavi });
        }
      }

      // 4. Add any remaining Badonavi current-week events
      for (const listing of badonaviListings) {
        if (usedBadonaviIds.has(listing.id)) continue;
        if (!unified.some((u) => sameTournamentName(u.name, listing.name))) {
          const wikiEv = matchWikiMeta(listing.name, wikiCurrent.events);
          unified.push({ name: listing.name, wikiEv, badonavi: listing });
        }
      }

      for (let idx = 0; idx < unified.length; idx++) {
        const item = unified[idx];
        const startDate =
          item.extranet?.startDate ??
          item.bpCard?.startDate ??
          item.wikiEv?.startDate ??
          item.badonavi?.startDate ??
          window.weekStart;
        const endDate =
          item.extranet?.endDate ??
          item.bpCard?.endDate ??
          item.wikiEv?.endDate ??
          item.badonavi?.endDate ??
          window.weekEnd;
        const gradeCode = item.extranet
          ? classifyBwfGrade(
              item.extranet.name,
              item.extranet.category || item.wikiEv?.level || item.bpCard?.levelCode || '',
              item.extranet.prizeMoney ?? item.bpCard?.prizeMoney ?? item.wikiEv?.prizeMoney ?? '',
              startDate,
            )
          : (item.wikiEv?.gradeCode ??
            classifyBwfGrade(
              item.name,
              item.bpCard?.levelCode ?? item.wikiEv?.level ?? '',
              item.bpCard?.prizeMoney ?? item.wikiEv?.prizeMoney ?? '',
              startDate,
            ));
        const gradeRow = getBwfPointsRow(gradeCode, startDate);
        const slug = item.extranet?.slug || slugifyTournament(item.name);
        const resultsDateForUrl =
          window.todayIso < startDate
            ? startDate
            : window.todayIso <= endDate
              ? window.todayIso
              : endDate;
        const bwfResultsUrl =
          item.extranet?.bwfResultsUrl ??
          bwfDirect.tournaments.find((t) =>
            t.name.toLowerCase().includes(slug.split('-')[0] ?? ''),
          )?.resultsUrl ??
          `https://bwfbadminton.com/tournament/${slug}/results/${resultsDateForUrl}`;

        const sourceUrl = item.extranet
          ? item.extranet.bwfResultsUrl
          : item.bpCard
            ? `https://www.badmintonpeople.com${item.bpCard.slugPath}`
            : item.wikiEv?.drawPageTitle
              ? `https://en.wikipedia.org/wiki/${encodeURIComponent(item.wikiEv.drawPageTitle.replace(/ /g, '_'))}`
              : item.badonavi
                ? `https://en.badminton-navi.net${item.badonavi.detailPath}`
                : (item.wikiEv?.wikiUrl ?? bwfResultsUrl);

        const displayName = /\b202\d\b/.test(item.name)
          ? item.name
          : `${item.name} ${window.year}`;

        const tournamentObj: CurrentWeekTournament = {
          id: item.extranet
            ? `bwf-${item.extranet.tmtId}`
            : item.badonavi && !item.bpCard && !item.wikiEv
              ? item.badonavi.id
              : `live-${window.year}-${idx + 1}-${slug}`,
          name: displayName,
          gradeCode,
          gradeLabel: gradeRow.gradeGroup,
          levelLabel: item.extranet?.category || item.wikiEv?.level || gradeRow.levelLabel,
          host:
            item.extranet?.host ||
            item.bpCard?.host ||
            item.wikiEv?.host ||
            item.badonavi?.host ||
            'International',
          venue: item.extranet?.venue || item.wikiEv?.venue || '',
          startDate,
          endDate,
          prizeMoney:
            item.extranet?.prizeMoney ?? item.bpCard?.prizeMoney ?? item.wikiEv?.prizeMoney ?? null,
          winnerPoints: gradeRow.points[0],
          runnerUpPoints: gradeRow.points[1],
          semiPoints: gradeRow.points[2],
          qfPoints: gradeRow.points[3],
          bwfResultsUrl,
          sourceUrl,
          matchCount: 0,
          status:
            window.todayIso > endDate
              ? 'Completed'
              : window.todayIso === endDate
                ? 'Finals Day'
                : 'In Progress',
          activeDisciplines: [],
        };

        const extranetMatchesByDisc = item.extranet?.matchesByDiscipline ?? null;
        const coveredByExtranet = VALID_DISCIPLINES.filter(
          (d) => (extranetMatchesByDisc?.[d]?.length ?? 0) > 0,
        ).length;

        // A tournament is only live once its Day-1 match schedule has been published (since draws
        // can still change before the Day-1 order of play is released).
        const extranetHasDay1Schedule = item.extranet
          ? Boolean(item.extranet.day1SchedulePublished) || coveredByExtranet > 0
          : null;

        if (tournamentObj.status !== 'Completed' && extranetHasDay1Schedule === false) {
          tournamentObj.status = 'Upcoming';
          ongoingTournaments.push(tournamentObj);
          continue;
        }

        // For completed tournaments, skip secondary scrapes when BWF Extranet already covers all 5 disciplines.
        // For live tournaments (Day-1 schedule published), ALSO fetch Wikipedia draw pages so scheduled players
        // whose Day-2+ match is not yet in Extranet's daily Order of Play still get accurate Next/Max projections.
        const includeScheduledForTour = tournamentObj.status !== 'Completed';
        const [bpMatchesByDisc, wikiMatchesByDisc] =
          coveredByExtranet >= 5 && !includeScheduledForTour
            ? [null, null]
            : await Promise.all([
                coveredByExtranet >= 5 || !item.bpCard
                  ? Promise.resolve(null)
                  : fetchBadmintonPeopleTournamentMatches(item.bpCard.slugPath, window.todayIso),
                item.wikiEv?.drawPageTitle
                  ? fetchWikiDrawPageMatches(
                      item.wikiEv.drawPageTitle,
                      window.todayIso < startDate ? startDate : window.todayIso,
                      includeScheduledForTour,
                    )
                  : Promise.resolve(null),
              ]);

        // Only scrape Badonavi tournament pages when Extranet/BadmintonPeople/Wikipedia don't already cover all 5 disciplines
        const coveredByPrimary = VALID_DISCIPLINES.filter(
          (d) =>
            (extranetMatchesByDisc?.[d]?.length ?? 0) > 0 ||
            (bpMatchesByDisc?.[d]?.length ?? 0) > 0 ||
            (wikiMatchesByDisc?.[d]?.length ?? 0) > 0,
        ).length;
        const badonaviData =
          item.badonavi && coveredByPrimary < 5
            ? await fetchBadonaviTournamentMatches(item.badonavi, 8)
            : null;

        // When BWF Extranet has not synced yet (server-side fallback), confirm the tournament has a
        // published Day-1 schedule (actual completed/live matches, dated group schedule, or Day-1
        // already underway in host timezone); otherwise mark Upcoming and do not project live/Next/Max.
        if (tournamentObj.status !== 'Completed' && extranetHasDay1Schedule === null) {
          const tomorrowDt = new Date(`${window.todayIso}T12:00:00Z`);
          tomorrowDt.setUTCDate(tomorrowDt.getUTCDate() + 1);
          const tomorrowIso = formatUtcIsoDate(tomorrowDt);

          const hasNonWikiMatches = VALID_DISCIPLINES.some(
            (d) =>
              (bpMatchesByDisc?.[d]?.length ?? 0) > 0 ||
              (badonaviData?.matchesByDisc[d]?.length ?? 0) > 0,
          );
          const hasWikiCompletedOrDatedSchedule = VALID_DISCIPLINES.some((d) =>
            (wikiMatchesByDisc?.[d] ?? []).some(
              (m) =>
                !m.isScheduled ||
                /\bgroup\b/i.test(m.roundRaw) ||
                startDate <= tomorrowIso,
            ),
          );
          if (!hasNonWikiMatches && !hasWikiCompletedOrDatedSchedule) {
            tournamentObj.status = 'Upcoming';
            ongoingTournaments.push(tournamentObj);
            continue;
          }
        }

        let usedBadonaviAsPrimary = false;
        const perDiscProgress: Array<{ disc: DisciplineCode; list: PlayerTournamentProgress[] }> = [];

        for (const disc of VALID_DISCIPLINES) {
          const candidates: Array<{
            source: 'extranet' | 'bp' | 'badonavi' | 'wiki';
            priority: number;
            matches: ParsedMatch[];
            bestTier: number;
            url: string;
          }> = [];

          const extranetList = extranetMatchesByDisc?.[disc] ?? [];
          if (extranetList.length > 0) {
            candidates.push({
              source: 'extranet',
              priority: 4,
              matches: extranetList,
              bestTier: extranetList.reduce((min, m) => Math.min(min, m.roundTier), 99),
              url: item.extranet?.bwfResultsUrl ?? bwfResultsUrl,
            });
          }

          const bpList = bpMatchesByDisc?.[disc] ?? [];
          if (bpList.length > 0) {
            candidates.push({
              source: 'bp',
              priority: 3,
              matches: bpList,
              bestTier: bpList.reduce((min, m) => Math.min(min, m.roundTier), 99),
              url: item.bpCard ? `https://www.badmintonpeople.com${item.bpCard.slugPath}` : sourceUrl,
            });
          }

          const badonaviList = badonaviData?.matchesByDisc[disc] ?? [];
          if (badonaviList.length > 0) {
            candidates.push({
              source: 'badonavi',
              priority: 2,
              matches: badonaviList,
              bestTier: badonaviList.reduce((min, m) => Math.min(min, m.roundTier), 99),
              url:
                badonaviData?.eventUrlByDisc[disc] ??
                (item.badonavi ? `https://en.badminton-navi.net${item.badonavi.detailPath}` : sourceUrl),
            });
          }

          const wikiList = wikiMatchesByDisc?.[disc] ?? [];
          if (wikiList.length > 0) {
            candidates.push({
              source: 'wiki',
              priority: 1,
              matches: wikiList,
              bestTier: wikiList.reduce((min, m) => Math.min(min, m.roundTier), 99),
              url: item.wikiEv?.drawPageTitle
                ? `https://en.wikipedia.org/wiki/${encodeURIComponent(item.wikiEv.drawPageTitle.replace(/ /g, '_'))}`
                : sourceUrl,
            });
          }

          if (candidates.length === 0) continue;

          // Prefer official BWF Extranet whenever it has matches, otherwise pick deepest round / most matches
          const extranetCandidate = candidates.find((c) => c.source === 'extranet');
          let chosen = extranetCandidate;
          if (!chosen) {
            candidates.sort(
              (a, b) =>
                a.bestTier - b.bestTier ||
                b.matches.length - a.matches.length ||
                b.priority - a.priority,
            );
            chosen = candidates[0];
          }
          if (chosen.source === 'badonavi') {
            usedBadonaviAsPrimary = true;
          }

          // For ongoing tournaments, if Extranet only returned partial Day-1 matches (e.g. qualifying or partial R32),
          // supplement with scheduled full-draw matches from Wikipedia for players not yet present in Extranet.
          let finalMatches = chosen.matches;
          if (includeScheduledForTour && chosen.source === 'extranet' && wikiList.length > 0) {
            const seenKeys = new Set<string>();
            const addSideKeys = (names: string[]) => {
              if (names.length === 0) return;
              const joined = names.join(' / ');
              seenKeys.add(normalizePlayerKey(joined));
              seenKeys.add(sortedTokensKey(joined));
            };
            for (const m of chosen.matches) {
              if (m.roundTier <= 6) {
                addSideKeys(m.winnerNames);
                addSideKeys(m.loserNames);
              }
            }
            const hasSide = (names: string[]) => {
              if (names.length === 0) return true;
              const joined = names.join(' / ');
              return (
                seenKeys.has(normalizePlayerKey(joined)) ||
                seenKeys.has(sortedTokensKey(joined))
              );
            };
            const supplemental: ParsedMatch[] = [];
            for (const wm of wikiList) {
              if (!wm.isScheduled) continue;
              const wMissing = wm.winnerNames.length > 0 && !hasSide(wm.winnerNames);
              const lMissing = wm.loserNames.length > 0 && !hasSide(wm.loserNames);
              if (!wMissing && !lMissing) continue;
              supplemental.push({
                ...wm,
                winnerNames: wMissing ? wm.winnerNames : [],
                loserNames: lMissing ? wm.loserNames : [],
              });
            }
            if (supplemental.length > 0) {
              finalMatches = [...chosen.matches, ...supplemental];
            }
          }

          const completedCount = finalMatches.filter((m) => !m.isScheduled).length;
          tournamentObj.matchCount += completedCount;
          totalMatchesProcessed += completedCount;
          tournamentObj.activeDisciplines.push(disc);

          const progressList = evaluateDisciplineProgress(
            finalMatches,
            tournamentObj,
            disc,
            chosen.url,
          );
          perDiscProgress.push({ disc, list: progressList });
        }

        if (
          usedBadonaviAsPrimary &&
          item.badonavi &&
          !item.extranet &&
          !item.bpCard &&
          !item.wikiEv?.drawPageTitle
        ) {
          tournamentObj.sourceUrl = `https://en.badminton-navi.net${item.badonavi.detailPath}`;
        }

        const allDisciplinesCompleted =
          tournamentObj.activeDisciplines.length > 0 &&
          perDiscProgress.every(({ list }) => list.some((p) => p.status === 'Champion'));
        if (allDisciplinesCompleted) {
          tournamentObj.status = 'Completed';
        }

        if (tournamentObj.status === 'Completed') {
          completedTournaments.push(tournamentObj);
          for (const { disc, list } of perDiscProgress) {
            completedProgressByDiscipline[disc].push(...list);
          }
        } else {
          ongoingTournaments.push(tournamentObj);
          ongoingMatchesProcessed += tournamentObj.matchCount;
          for (const { disc, list } of perDiscProgress) {
            progressByDiscipline[disc].push(...list);
          }
        }
      }
    }

    // Sort tournaments by highest BWF grade (Winner points descending)
    ongoingTournaments.sort((a, b) => b.winnerPoints - a.winnerPoints || a.name.localeCompare(b.name));
    completedTournaments.sort(
      (a, b) => b.winnerPoints - a.winnerPoints || a.name.localeCompare(b.name),
    );

    // Partition 52-week expiring results between completed tournaments (folded into Official baseline)
    // and ongoing tournaments (projected in Live mode).
    const completedExpiringByDiscipline: Record<DisciplineCode, ExpiringResult[]> = {
      MS: [],
      WS: [],
      MD: [],
      WD: [],
      XD: [],
    };
    const expiringByDiscipline: Record<DisciplineCode, ExpiringResult[]> = {
      MS: [],
      WS: [],
      MD: [],
      WD: [],
      XD: [],
    };

    if (hasCalendarAhead) {
      for (const disc of VALID_DISCIPLINES) {
        completedExpiringByDiscipline[disc] = [...(pendingExpiringByDisc[disc] ?? [])];
        expiringByDiscipline[disc] = [
          ...(prevYearCalendarWindow?.expiringByDiscipline[disc] ?? []),
        ];
      }
    } else if (ongoingTournaments.length === 0 && completedTournaments.length > 0) {
      // End-of-week (e.g. Sunday night after all finals finished): fold entire week's expiry with completed tournaments
      for (const disc of VALID_DISCIPLINES) {
        completedExpiringByDiscipline[disc] = [...(pendingExpiringByDisc[disc] ?? [])];
      }
    } else {
      for (const disc of VALID_DISCIPLINES) {
        for (const exp of pendingExpiringByDisc[disc] ?? []) {
          const matchesCompleted = completedTournaments.some((ct) =>
            sameTournamentName(ct.name, exp.tournamentName),
          );
          if (matchesCompleted) {
            completedExpiringByDiscipline[disc].push(exp);
          } else {
            expiringByDiscipline[disc].push(exp);
          }
        }
      }
    }

    // BWF Clause 2.2: If an annual tournament (such as BWF World Tour Finals) is scheduled in an
    // earlier calendar week this year than last year (e.g. Week 50 in 2026 vs Week 51 in 2025),
    // promote its prior-year results from `prevYearActiveByDiscipline` into expiring results for
    // ALL participants (even those who did not qualify for this year's edition).
    const activeLiveTournaments = ongoingTournaments.filter((t) => t.status !== 'Upcoming');
    const remainingPrevYearActive: Record<DisciplineCode, PlayerTournamentProgress[]> = {
      MS: [],
      WS: [],
      MD: [],
      WD: [],
      XD: [],
    };
    const progressToExpiring = (p: PlayerTournamentProgress): ExpiringResult => {
      const finishLabel =
        p.finishIndex === 0
          ? 'Defending Champion'
          : p.finishIndex === 1
            ? 'Defending Finalist'
            : p.finishIndex === 2
              ? 'Defending Semifinalist'
              : `Defending ${p.roundLabel}`;
      return {
        competitorName: p.competitorName,
        normalizedKey: p.normalizedKey,
        tokenKey: p.tokenKey,
        discipline: p.discipline,
        tournamentName: p.tournamentName,
        expiringPoints: p.earnedPoints,
        lastYearFinish: finishLabel,
        resultUrl: p.resultUrl,
      };
    };

    for (const disc of VALID_DISCIPLINES) {
      const prevSources = [
        ...(prevYearActiveByDiscipline[disc] ?? []),
        ...(prevYearCalendarWindow?.prevYearActiveByDiscipline[disc] ?? []),
      ];
      const seenPrevKeys = new Set<string>();
      for (const p of prevSources) {
        const dedupKey = `${p.normalizedKey}|${p.tournamentName.toLowerCase()}`;
        if (seenPrevKeys.has(dedupKey)) continue;
        seenPrevKeys.add(dedupKey);

        const matchesCompleted = completedTournaments.some((ct) =>
          sameTournamentName(ct.name, p.tournamentName),
        );
        const matchesActiveLive = activeLiveTournaments.some((ot) =>
          sameTournamentName(ot.name, p.tournamentName),
        );

        if (matchesCompleted) {
          const alreadyExists = completedExpiringByDiscipline[disc].some(
            (e) =>
              e.normalizedKey === p.normalizedKey &&
              sameTournamentName(e.tournamentName, p.tournamentName),
          );
          if (!alreadyExists && p.earnedPoints > 0) {
            completedExpiringByDiscipline[disc].push(progressToExpiring(p));
          }
        } else if (matchesActiveLive) {
          const alreadyExists = expiringByDiscipline[disc].some(
            (e) =>
              e.normalizedKey === p.normalizedKey &&
              sameTournamentName(e.tournamentName, p.tournamentName),
          );
          if (!alreadyExists && p.earnedPoints > 0) {
            expiringByDiscipline[disc].push(progressToExpiring(p));
          }
        } else {
          remainingPrevYearActive[disc].push(p);
        }
      }
    }

    // Prevent double-expiry when an annual tournament shifted earlier this year than last year
    // (e.g. BWF World Tour Finals held in Week 50 in 2026 vs Week 51 in 2025): once its prior-year
    // edition has already expired in the completed/preceding week, remove it from this week's live expiry list.
    const earlierHeldThisYearNames: string[] = [
      ...completedTournaments.map((ct) => ct.name),
      ...wikiPriorWeek.events
        .filter((ev) => !ongoingTournaments.some((ot) => sameTournamentName(ot.name, ev.name)))
        .map((ev) => ev.name),
    ];
    for (const disc of VALID_DISCIPLINES) {
      const compExpiringList = completedExpiringByDiscipline[disc];
      expiringByDiscipline[disc] = expiringByDiscipline[disc].filter((exp) => {
        if (earlierHeldThisYearNames.some((heldName) => sameTournamentName(heldName, exp.tournamentName))) {
          return false;
        }
        if (
          compExpiringList.some(
            (ce) =>
              ce.normalizedKey === exp.normalizedKey &&
              sameTournamentName(ce.tournamentName, exp.tournamentName),
          )
        ) {
          return false;
        }
        return true;
      });
    }

    const displayTournaments = ongoingTournaments;
    const liveWindow =
      hasCalendarAhead && ongoingTournaments.length > 0 ? calendarWindow : window;

    const hasExtranetDirect = extranetTournaments.length > 0;
    const activeSpecMeta = getBwfSpecMeta(liveWindow.weekStart);
    const dataSourceNote = hasExtranetDirect
      ? `Synced directly from official BWF Extranet (extranet-lv.bwfbadminton.com) live tournament feeds, scored under ${activeSpecMeta.specVersion}.`
      : bwfDirect.reachable
        ? `Synced directly from corporate.bwfbadminton.com calendar (${liveWindow.year}) and live tournament result feeds.`
        : `Live current-week graded tournaments & match results synced from live BWF tournament feeds and the ${liveWindow.year} BWF Season Calendar, scored under ${activeSpecMeta.specVersion}.`;

    const dataset: LiveWeekDataset = {
      window,
      liveWindow,
      completedWeekStart: window.weekStart,
      tournaments: displayTournaments,
      completedTournaments,
      progressByDiscipline,
      completedProgressByDiscipline,
      expiringByDiscipline,
      completedExpiringByDiscipline,
      prevYearActiveByDiscipline: remainingPrevYearActive,
      totalMatchesProcessed: ongoingMatchesProcessed,
      bwfDirectReachable: hasExtranetDirect || bwfDirect.reachable,
      dataSourceNote,
      fetchedAt: new Date().toISOString(),
    };

    liveWeekCache = {
      expiresAt: Date.now() + LIVE_WEEK_TTL_MS,
      data: dataset,
    };

    return dataset;
  })().finally(() => {
    liveWeekInFlight = null;
  });

  return liveWeekInFlight;
}

/**
 * Updates a player's cached 52-week `PlayerFloorResult` after folding a pending completed
 * tournament (and/or completed-week 52-week expiry) into their Official ranking baseline,
 * so subsequent ongoing-tournament Live/Next/Max projections use the accurate updated Top-10 floor.
 */
export function applyCompletedToFloorData(
  floorData: PlayerFloorResult | null,
  completedProj: LiveProjectionResult,
  matchedCompletedProgress: PlayerTournamentProgress[],
  matchedCompletedExpiring: ExpiringResult[],
  completedWeekEnd: string,
  tournamentsCount?: number,
): PlayerFloorResult | null {
  if (!floorData) return null;
  if (completedProj.earnedThisWeek === 0 && completedProj.expiringPoints === 0) {
    return floorData;
  }

  const completedYear = completedWeekEnd.slice(0, 4);
  const isPriorYearEntry = (t: ParsedPriorTournament): boolean =>
    !completedYear || !t.date || t.date.slice(0, 4) < completedYear;

  let updatedPrior = [...floorData.priorTournaments];

  // 1. Remove the expiring 52-week-ago tournament that dropped off with the completed week
  if (completedProj.expiringPoints > 0) {
    let removedIdx = -1;
    for (const exp of matchedCompletedExpiring) {
      removedIdx = updatedPrior.findIndex(
        (t) => isPriorYearEntry(t) && sameTournamentName(t.tournament, exp.tournamentName),
      );
      if (removedIdx >= 0) break;
    }
    if (removedIdx < 0) {
      removedIdx = updatedPrior.findIndex(
        (t) => isPriorYearEntry(t) && t.isExpiring === true && t.points === completedProj.expiringPoints,
      );
    }
    if (removedIdx < 0) {
      removedIdx = updatedPrior.findIndex(
        (t) => isPriorYearEntry(t) && t.points === completedProj.expiringPoints,
      );
    }
    if (removedIdx >= 0) {
      updatedPrior.splice(removedIdx, 1);
    }
  }

  // 2. Add each completed tournament result (if not already present in official priorTournaments)
  for (const prog of matchedCompletedProgress) {
    if (prog.earnedPoints <= 0) continue;
    const alreadyInPrior = updatedPrior.some(
      (t) =>
        sameTournamentName(t.tournament, prog.tournamentName) &&
        t.date !== null &&
        t.date >= completedYear,
    );
    if (!alreadyInPrior) {
      updatedPrior.push({
        tournament: prog.tournamentName,
        date: completedWeekEnd,
        gradeCode: prog.gradeCode,
        level: shortBwfLevelLabel(prog.gradeCode, prog.tournamentName),
        round: prog.roundLabel,
        points: prog.earnedPoints,
        url: prog.resultUrl,
      });
    }
  }

  updatedPrior = updatedPrior
    .map((t) => ({ ...t, isCounted: undefined, isExpiring: undefined }))
    .sort((a, b) => b.points - a.points || (b.date ?? '').localeCompare(a.date ?? ''));

  const isAuthoritativeExtranet =
    floorData.priorTournaments.some((t) => t.isCounted === true) &&
    floorData.solverPartition?.unshownCount === 0;

  if (isAuthoritativeExtranet) {
    // Recompute exact Top-10 counted scores (respecting BWF Clause 5.2 max 1 team event)
    const countedScores: number[] = [];
    let teamUsed = false;
    let eleventhBest = 0;
    for (const t of updatedPrior) {
      const isTeam =
        isTeamEventName(t.tournament) ||
        floorData.teamEventNames.some((tn) => sameTournamentName(tn, t.tournament));
      if (isTeam && teamUsed) {
        t.isCounted = false;
        continue;
      }
      if (countedScores.length < 10) {
        countedScores.push(t.points);
        if (isTeam) teamUsed = true;
        t.isCounted = true;
      } else if (eleventhBest === 0) {
        eleventhBest = t.points;
        t.isCounted = false;
      } else {
        t.isCounted = false;
      }
    }

    return {
      ...floorData,
      tenthBestFloor: countedScores.length >= 10 ? countedScores[9] : 0,
      eleventhBestFloor: eleventhBest,
      countedPriorScores: countedScores,
      priorTournaments: updatedPrior,
      solverPartition: {
        knownUsedCount: countedScores.length,
        unshownCount: 0,
        unshownPointsTotal: 0,
      },
    };
  }

  // Non-Extranet floor (e.g. BadmintonPeople with potential unshown Team / Grade 3 slots):
  // re-solve partition against the updated official baseline points without fabricating explicit isCounted flags.
  const priorScoresDesc = updatedPrior.map((t) => t.points);
  const solved = solveTenthAndEleventhBestFromPriorScores(
    completedProj.projectedPoints,
    tournamentsCount,
    priorScoresDesc,
    floorData.teamEventNames.length,
  );

  return {
    ...floorData,
    tenthBestFloor: solved.tenthBestFloor,
    eleventhBestFloor: solved.eleventhBestFloor,
    countedPriorScores: priorScoresDesc,
    priorTournaments: updatedPrior,
    solverPartition: solved.partition,
  };
}

// ============================================================================
// STEP 4: APPLY BWF V6.0 LIVE POINTS PROJECTION TO OFFICIAL BASELINE RANKINGS
// ============================================================================

export interface LiveProjectionInput {
  id: string;
  rank: number;
  name: string;
  countryCode: string;
  points: number;
  tournamentsCount?: number;
  exactTenthBest?: number | null;
  exactEleventhBest?: number | null;
  floorData?: PlayerFloorResult | null;
  weekStart?: string;
  activeTournamentNames?: string[];
}

export interface LiveProjectionResult {
  officialRank: number;
  officialPoints: number;
  projectedPoints: number;
  projectedDelta: number;
  nextPoints: number | null;
  maxPoints: number | null;
  earnedThisWeek: number;
  expiringPoints: number;
  replacedFloorPoints: number;
  liveActivity: {
    tournamentId: string;
    tournamentName: string;
    gradeCode: BwfGradeCode;
    gradeLabel: string;
    roundLabel: string;
    status: 'Champion' | 'Finalist' | 'In Contention' | 'Eliminated';
    earnedPoints: number;
    expiringPoints: number;
    netPointsDelta: number;
    isStillInTournament: boolean;
    nextRoundLabel: string | null;
    nextMatchPoints: number | null;
    maxTournamentPoints: number | null;
    resultUrl: string;
    bwfResultsUrl: string;
  } | null;
}

function recordCountryCompatible(
  recordCountry: string | undefined,
  targetCountryCode: string | undefined,
): boolean {
  const target = normalizeBreakdownCountryCode(targetCountryCode);
  if (!target) return true;
  const raw = (recordCountry ?? '').trim();
  if (!raw || raw.toUpperCase() === 'INT') return true;
  const upper = raw.toUpperCase();
  if (upper === target) return true;
  // Compare against common 3-letter code or full country name prefixes when record stores countryName
  const codeAliases: Record<string, string[]> = {
    CAN: ['CANADA'],
    USA: ['UNITED STATES', 'U.S.A.', 'US'],
    CHN: ['CHINA', "PEOPLE'S REPUBLIC OF CHINA"],
    TPE: ['CHINESE TAIPEI', 'TAIWAN'],
    MAS: ['MALAYSIA'],
    INA: ['INDONESIA'],
    IND: ['INDIA'],
    JPN: ['JAPAN'],
    KOR: ['KOREA', 'SOUTH KOREA', 'REPUBLIC OF KOREA'],
    DEN: ['DENMARK'],
    FRA: ['FRANCE'],
    THA: ['THAILAND'],
    SGP: ['SINGAPORE'],
    HKG: ['HONG KONG'],
    ENG: ['ENGLAND', 'GREAT BRITAIN'],
    GER: ['GERMANY'],
    NED: ['NETHERLANDS'],
    ESP: ['SPAIN'],
    AUS: ['AUSTRALIA'],
    NZL: ['NEW ZEALAND'],
    VIE: ['VIETNAM', 'VIET NAM'],
    BRA: ['BRAZIL'],
    MEX: ['MEXICO'],
    GUA: ['GUATEMALA'],
    PER: ['PERU'],
  };
  if (upper.length === 3 && /^[A-Z]{3}$/.test(upper)) {
    return upper === target;
  }
  const targetAliases = codeAliases[target];
  if (targetAliases && targetAliases.some((a) => upper.includes(a))) {
    return true;
  }
  // If recordCountry clearly matches a DIFFERENT known nation's aliases, reject the mismatch
  for (const [otherCode, aliases] of Object.entries(codeAliases)) {
    if (otherCode !== target && aliases.some((a) => upper === a || upper.includes(a))) {
      return false;
    }
  }
  return true;
}

export function matchPlayerRecord<
  T extends { normalizedKey: string; tokenKey: string; competitorName: string; countryName?: string },
>(playerName: string, records: T[], countryCode?: string): T | undefined {
  if (records.length === 0) return undefined;
  const norm = normalizePlayerKey(playerName);
  const exact = records.find(
    (r) => r.normalizedKey === norm && recordCountryCompatible(r.countryName, countryCode),
  );
  if (exact) return exact;

  const tok = sortedTokensKey(playerName);
  const byToken = records.find(
    (r) => r.tokenKey === tok && recordCountryCompatible(r.countryName, countryCode),
  );
  if (byToken) return byToken;

  // Doubles fuzzy match (handles slight romanization differences or inverted surnames)
  const parts = playerName
    .split('/')
    .map((p) => sortedTokensKey(p))
    .filter(Boolean);
  if (parts.length === 2) {
    return records.find((r) => {
      if (!recordCountryCompatible(r.countryName, countryCode)) return false;
      const rParts = r.competitorName
        .split('/')
        .map((p) => sortedTokensKey(p))
        .filter(Boolean);
      if (rParts.length !== 2) return false;
      const matchesFirst =
        parts.some((p) => p === rParts[0]) ||
        parts.some((p) => p.length >= 6 && (rParts[0].includes(p) || p.includes(rParts[0])));
      const matchesSecond =
        parts.some((p) => p === rParts[1]) ||
        parts.some((p) => p.length >= 6 && (rParts[1].includes(p) || p.includes(rParts[1])));
      return matchesFirst && matchesSecond;
    });
  }

  return undefined;
}

export function matchAllPlayerRecords<
  T extends { normalizedKey: string; tokenKey: string; competitorName: string; countryName?: string },
>(playerName: string, records: T[], countryCode?: string): T[] {
  if (records.length === 0) return [];
  const norm = normalizePlayerKey(playerName);
  const tok = sortedTokensKey(playerName);
  const parts = playerName
    .split('/')
    .map((p) => sortedTokensKey(p))
    .filter(Boolean);

  return records.filter((r) => {
    if (!recordCountryCompatible(r.countryName, countryCode)) return false;
    if (r.normalizedKey === norm || r.tokenKey === tok) return true;
    if (parts.length === 2) {
      const rParts = r.competitorName
        .split('/')
        .map((p) => sortedTokensKey(p))
        .filter(Boolean);
      if (rParts.length !== 2) return false;
      const matchesFirst =
        parts.some((p) => p === rParts[0]) ||
        parts.some((p) => p.length >= 6 && (rParts[0].includes(p) || p.includes(rParts[0])));
      const matchesSecond =
        parts.some((p) => p === rParts[1]) ||
        parts.some((p) => p.length >= 6 && (rParts[1].includes(p) || p.includes(rParts[1])));
      return matchesFirst && matchesSecond;
    }
    return false;
  });
}

/**
 * Apply BWF Section 5.3.3.1 (26 April 2026, V6.0) 52-week rolling Top-10 calculation:
 * - Clause 2.2: Points from last year's same tournament expire when this year's edition is held
 *   (only affecting the total if those expiring points were inside the player's Top 10).
 * - Clause 5.1: Players with < 10 counted tournaments in last 52 weeks add all points directly (floor = 0).
 * - Clause 5.2: Players with >= 10 tournaments keep their 10 highest tournament scores;
 *   when a counted tournament expires, it is replaced by max(earnedThisWeek, 11thBestTournament);
 *   otherwise a new tournament adds max(0, earnedThisWeek - 10thBestTournament).
 */
export function computeLiveProjectionForEntry(
  entry: LiveProjectionInput,
  disciplineProgress: PlayerTournamentProgress[],
  disciplineExpiring: ExpiringResult[],
): LiveProjectionResult {
  const allMatchedProgress = matchAllPlayerRecords(
    entry.name,
    disciplineProgress,
    entry.countryCode,
  );
  const ongoingProgress =
    allMatchedProgress
      .filter(
        (p) =>
          p.isStillInTournament &&
          p.nextMatchPoints !== null &&
          p.maxTournamentPoints !== null,
      )
      .sort(
        (a, b) =>
          (b.maxTournamentPoints ?? 0) - (a.maxTournamentPoints ?? 0) ||
          b.earnedPoints - a.earnedPoints,
      )[0] ?? undefined;

  const completedOtherProgress =
    allMatchedProgress
      .filter((p) => !p.isStillInTournament && p.tournamentId !== ongoingProgress?.tournamentId)
      .sort((a, b) => b.earnedPoints - a.earnedPoints)[0] ?? undefined;

  // Primary activity record: prefer ongoing tournament when active, else highest-earned completed record
  const matchedProgress = ongoingProgress ?? completedOtherProgress ?? allMatchedProgress[0];
  const matchedExpiring =
    matchAllPlayerRecords(entry.name, disciplineExpiring, entry.countryCode).sort(
      (a, b) => b.expiringPoints - a.expiringPoints,
    )[0] ?? undefined;
  const floorExpiry = inspectFloorExpiringForWeek(
    entry.floorData,
    entry.weekStart,
    completedOtherProgress ?? matchedProgress,
    entry.activeTournamentNames,
  );

  const isStillInTournament = Boolean(ongoingProgress);
  const hasDualTournaments = Boolean(
    ongoingProgress && completedOtherProgress && completedOtherProgress.earnedPoints > 0,
  );
  const earnedThisWeek = hasDualTournaments
    ? Math.max(completedOtherProgress!.earnedPoints, ongoingProgress!.earnedPoints)
    : (matchedProgress?.earnedPoints ?? 0);

  const floorExpiringItem = floorExpiry.expiringCounted;
  const hasAuthoritativeExtranetFloor =
    Boolean(entry.floorData) &&
    entry.floorData!.priorTournaments.length > 0 &&
    entry.floorData!.priorTournaments.some((t) => t.isCounted === true) &&
    entry.floorData!.solverPartition?.unshownCount === 0 &&
    Boolean(entry.weekStart);
  const curYearPrefix = entry.weekStart ? entry.weekStart.slice(0, 4) : '';
  const matchedExpiringAlreadyReplaced = Boolean(
    matchedExpiring &&
      curYearPrefix &&
      entry.floorData &&
      entry.floorData.priorTournaments.some(
        (t) =>
          sameTournamentName(t.tournament, matchedExpiring.tournamentName) &&
          Boolean(t.date && t.date.slice(0, 4) >= curYearPrefix),
      ) &&
      !entry.floorData.priorTournaments.some(
        (t) =>
          sameTournamentName(t.tournament, matchedExpiring.tournamentName) &&
          Boolean(t.date && t.date.slice(0, 4) < curYearPrefix),
      ),
  );
  const rawExpiringPoints = floorExpiringItem
    ? floorExpiringItem.points
    : hasAuthoritativeExtranetFloor || matchedExpiringAlreadyReplaced
      ? 0
      : (matchedExpiring?.expiringPoints ?? 0);

  if (earnedThisWeek === 0 && rawExpiringPoints === 0 && !isStillInTournament) {
    return {
      officialRank: entry.rank,
      officialPoints: entry.points,
      projectedPoints: entry.points,
      projectedDelta: 0,
      nextPoints: null,
      maxPoints: null,
      earnedThisWeek: 0,
      expiringPoints: 0,
      replacedFloorPoints: 0,
      liveActivity: null,
    };
  }

  // Determine exact Clause 5.1 (<10 tournaments) vs Clause 5.2 (>=10 tournaments) 10th-best & 11th-best floors
  const hasFullTenTournaments =
    entry.tournamentsCount !== undefined ? entry.tournamentsCount >= 10 : entry.points >= 18000;
  const hasEleventhTournament =
    entry.tournamentsCount !== undefined ? entry.tournamentsCount > 10 : hasFullTenTournaments;

  const tenthBestFloor = !hasFullTenTournaments
    ? 0
    : entry.exactTenthBest !== undefined && entry.exactTenthBest !== null
      ? entry.exactTenthBest
      : Math.round((entry.points / 10) * 0.62);

  const resolvedEleventh =
    entry.floorData && entry.weekStart
      ? floorExpiry.nonExpiringEleventhFloor
      : entry.exactEleventhBest;

  const eleventhBestFloor = !hasEleventhTournament
    ? 0
    : resolvedEleventh !== undefined && resolvedEleventh !== null
      ? resolvedEleventh
      : Math.round(tenthBestFloor * 0.8);

  // An expiring 52-week-ago tournament only drops off the Top 10 if it was actually inside the Top 10!
  const expiringWasCounted = floorExpiringItem
    ? true
    : rawExpiringPoints > 0 &&
      rawExpiringPoints <= entry.points &&
      (!hasFullTenTournaments || rawExpiringPoints >= tenthBestFloor);
  const expiringPoints = expiringWasCounted ? rawExpiringPoints : 0;

  const projectSingleEvent = (
    basePts: number,
    baseFullTen: boolean,
    baseTenth: number,
    baseEleventh: number,
    baseExpiring: number,
    earned: number,
  ): { projectedPoints: number; netDelta: number; replacedFloorPoints: number } => {
    let delta = 0;
    let replaced = 0;
    if (baseExpiring > 0 && earned > 0) {
      // Counted defending points expire (Clause 2.2) and are replaced by max(earned, 11th-best)
      const effectiveNew = Math.max(earned, baseEleventh);
      delta = effectiveNew - baseExpiring;
      replaced = baseExpiring;
    } else if (baseExpiring > 0 && earned === 0) {
      // Counted defending points expire and player did not earn points this week; 11th-best moves into Top 10
      delta = Math.min(0, baseEleventh - baseExpiring);
      replaced = baseExpiring;
    } else if (earned > 0) {
      if (!baseFullTen) {
        // Clause 5.1: < 10 graded tournaments in last 52 weeks => full addition
        delta = earned;
        replaced = 0;
      } else if (earned > baseTenth) {
        // Clause 5.2: Replaces 10th-best counted tournament
        delta = earned - baseTenth;
        replaced = baseTenth;
      } else {
        // Earned points did not beat current 10th-best counted score
        delta = 0;
        replaced = baseTenth;
      }
    }
    return {
      projectedPoints: Math.max(0, basePts + delta),
      netDelta: delta,
      replacedFloorPoints: replaced,
    };
  };

  let projectedPoints: number;
  let netDelta: number;
  let replacedFloorPoints: number;
  let nextPoints: number | null = null;
  let maxPoints: number | null = null;

  if (hasDualTournaments && ongoingProgress && completedOtherProgress) {
    // Player has BOTH a pending completed tournament from last week AND an ongoing tournament this week
    // (e.g. Monday/Tuesday before Tuesday's official ranking absorbs last week's completed result).
    const afterCompleted = projectSingleEvent(
      entry.points,
      hasFullTenTournaments,
      tenthBestFloor,
      eleventhBestFloor,
      expiringPoints,
      completedOtherProgress.earnedPoints,
    );
    const updatedCount =
      entry.tournamentsCount !== undefined ? entry.tournamentsCount + 1 : undefined;
    const nextFullTen =
      updatedCount !== undefined ? updatedCount >= 10 : hasFullTenTournaments;
    const countedScores = entry.floorData?.countedPriorScores ?? [];
    const ninthBest = countedScores.length >= 9 ? countedScores[8] : tenthBestFloor;
    const nextTenthFloor = !nextFullTen
      ? 0
      : afterCompleted.netDelta > 0
        ? Math.min(completedOtherProgress.earnedPoints, ninthBest)
        : tenthBestFloor;

    const afterOngoing = projectSingleEvent(
      afterCompleted.projectedPoints,
      nextFullTen,
      nextTenthFloor,
      tenthBestFloor,
      0,
      ongoingProgress.earnedPoints,
    );
    projectedPoints = afterOngoing.projectedPoints;
    netDelta = projectedPoints - entry.points;
    replacedFloorPoints = afterOngoing.replacedFloorPoints || afterCompleted.replacedFloorPoints;

    nextPoints =
      ongoingProgress.nextMatchPoints !== null
        ? projectSingleEvent(
            afterCompleted.projectedPoints,
            nextFullTen,
            nextTenthFloor,
            tenthBestFloor,
            0,
            ongoingProgress.nextMatchPoints,
          ).projectedPoints
        : null;
    maxPoints =
      ongoingProgress.maxTournamentPoints !== null
        ? projectSingleEvent(
            afterCompleted.projectedPoints,
            nextFullTen,
            nextTenthFloor,
            tenthBestFloor,
            0,
            ongoingProgress.maxTournamentPoints,
          ).projectedPoints
        : null;
  } else {
    const currentProj = projectSingleEvent(
      entry.points,
      hasFullTenTournaments,
      tenthBestFloor,
      eleventhBestFloor,
      expiringPoints,
      matchedProgress?.earnedPoints ?? 0,
    );
    projectedPoints = currentProj.projectedPoints;
    netDelta = currentProj.netDelta;
    replacedFloorPoints = currentProj.replacedFloorPoints;

    // Next = live ranking total if player wins their next match in the ongoing tournament
    // Max  = live ranking total if player wins the ongoing tournament (Champion)
    // Both are null (not applicable) if the player is not in an ongoing tournament, already lost, or already won.
    nextPoints =
      isStillInTournament &&
      ongoingProgress?.nextMatchPoints !== null &&
      ongoingProgress?.nextMatchPoints !== undefined
        ? projectSingleEvent(
            entry.points,
            hasFullTenTournaments,
            tenthBestFloor,
            eleventhBestFloor,
            expiringPoints,
            ongoingProgress.nextMatchPoints,
          ).projectedPoints
        : null;
    maxPoints =
      isStillInTournament &&
      ongoingProgress?.maxTournamentPoints !== null &&
      ongoingProgress?.maxTournamentPoints !== undefined
        ? projectSingleEvent(
            entry.points,
            hasFullTenTournaments,
            tenthBestFloor,
            eleventhBestFloor,
            expiringPoints,
            ongoingProgress.maxTournamentPoints,
          ).projectedPoints
        : null;
  }

  return {
    officialRank: entry.rank,
    officialPoints: entry.points,
    projectedPoints,
    projectedDelta: netDelta,
    nextPoints,
    maxPoints,
    earnedThisWeek,
    expiringPoints,
    replacedFloorPoints,
    liveActivity: matchedProgress
      ? {
          tournamentId: matchedProgress.tournamentId,
          tournamentName: matchedProgress.tournamentName,
          gradeCode: matchedProgress.gradeCode,
          gradeLabel: matchedProgress.gradeLabel,
          roundLabel: matchedProgress.roundLabel,
          status: matchedProgress.status,
          earnedPoints: matchedProgress.earnedPoints,
          expiringPoints,
          netPointsDelta: netDelta,
          isStillInTournament,
          nextRoundLabel: matchedProgress.nextRoundLabel,
          nextMatchPoints: matchedProgress.nextMatchPoints,
          maxTournamentPoints: matchedProgress.maxTournamentPoints,
          resultUrl: matchedProgress.resultUrl,
          bwfResultsUrl: matchedProgress.bwfResultsUrl,
        }
      : (floorExpiringItem || matchedExpiring) && expiringPoints > 0
        ? {
            tournamentId: 'expiring-52w',
            tournamentName: floorExpiringItem?.tournament ?? matchedExpiring!.tournamentName,
            gradeCode: floorExpiringItem?.gradeCode ?? 'G2L5',
            gradeLabel: '52-Week Expiry (Clause 2.2)',
            roundLabel: floorExpiringItem
              ? `Defending ${floorExpiringItem.round}`
              : matchedExpiring!.lastYearFinish,
            status: 'Eliminated',
            earnedPoints: 0,
            expiringPoints,
            netPointsDelta: netDelta,
            isStillInTournament: false,
            nextRoundLabel: null,
            nextMatchPoints: null,
            maxTournamentPoints: null,
            resultUrl:
              floorExpiringItem?.url ??
              matchedExpiring?.resultUrl ??
              'https://en.wikipedia.org/wiki/2025_BWF_season',
            bwfResultsUrl: getBwfSpecMeta(entry.weekStart).specUrl,
          }
        : null,
  };
}
