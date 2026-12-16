export type DisciplineCode = 'MS' | 'WS' | 'MD' | 'WD' | 'XD';

export type RankingMode = 'live' | 'world' | 'race';

export type WorkspaceView = 'rankings' | 'compare' | 'watchlist';

export type SortField =
  | 'rank'
  | 'rankChange'
  | 'name'
  | 'countryCode'
  | 'points'
  | 'pointsDelta'
  | 'earnedThisWeek'
  | 'seasonTitles';

export type SortDirection = 'asc' | 'desc';

export const PAGE_SIZE_OPTIONS = [10, 20, 25, 50, 100] as const;

export interface DisciplineInfo {
  code: DisciplineCode;
  label: string;
  shortLabel: string;
  isDoubles: boolean;
}

export const DISCIPLINES: DisciplineInfo[] = [
  { code: 'MS', label: "Men's Singles", shortLabel: 'MS', isDoubles: false },
  { code: 'WS', label: "Women's Singles", shortLabel: 'WS', isDoubles: false },
  { code: 'MD', label: "Men's Doubles", shortLabel: 'MD', isDoubles: true },
  { code: 'WD', label: "Women's Doubles", shortLabel: 'WD', isDoubles: true },
  { code: 'XD', label: 'Mixed Doubles', shortLabel: 'XD', isDoubles: true },
];

export interface SeasonEventResult {
  tournament: string;
  level: string;
  result: 'Winner' | 'Runner-up' | 'Semifinalist';
}

export interface LiveActivityInfo {
  tournamentId: string;
  tournamentName: string;
  gradeCode: string;
  gradeLabel: string;
  roundLabel: string;
  status: 'Champion' | 'Finalist' | 'In Contention' | 'Eliminated';
  earnedPoints: number;
  expiringPoints: number;
  netPointsDelta: number;
  isStillInTournament?: boolean;
  nextRoundLabel?: string | null;
  nextMatchPoints?: number | null;
  maxTournamentPoints?: number | null;
  resultUrl: string;
  bwfResultsUrl: string;
}

export interface PreviousWeekResult {
  tournamentName: string | null;
  roundLabel: string | null;
  earnedPoints: number;
  expiringPoints: number;
  rankChange: number;
  pointsDelta: number;
  resultUrl?: string;
}

export interface RankedEntry {
  id: string;
  rank: number;
  previousRank: number | null;
  rankChange: number;
  name: string;
  countryCode: string;
  countryName: string;
  points: number;
  pointsDelta: number;
  peakRank: number | null;
  peakDate: string | null;
  atCareerHigh: boolean;
  wikiTitles: string[];
  seasonTitles: number;
  seasonFinals: number;
  seasonSemis: number;
  seasonEvents: SeasonEventResult[];
  qualified?: boolean;
  seed?: string | null;
  officialRank?: number;
  officialPoints?: number;
  earnedThisWeek?: number;
  expiringPoints?: number;
  projectedDelta?: number;
  nextPoints?: number | null;
  maxPoints?: number | null;
  tournamentsCount?: number;
  liveActivity?: LiveActivityInfo | null;
  previousWeekResult?: PreviousWeekResult | null;
  hasExactBreakdown?: boolean;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface CountryFacet {
  code: string;
  name: string;
  count: number;
}

export interface RankingSummary {
  leader: RankedEntry | null;
  runnerUp: RankedEntry | null;
  eighth?: RankedEntry | null;
  tenth: RankedEntry | null;
  biggestClimber: RankedEntry | null;
  mostTitlesLeader: RankedEntry | null;
  leadingNation: CountryFacet | null;
  totalRankedCount: number;
  qualifiedCount: number;
  careerHighCount: number;
}

export interface RaceMeta {
  seasonYear: number;
  seasonStatus: 'active' | 'awaiting_season';
  latestPublishedDate: string | null;
}

export interface LiveMeta {
  weekStart: string;
  weekEnd: string;
  weekDisplay: string;
  activeTournamentsCount: number;
  activePlayersCount: number;
  totalMatchesProcessed: number;
  specVersion: string;
  specUrl: string;
  bwfCalendarUrl: string;
}

export interface ExtranetRankingsSyncStatus {
  rankingsFresh: boolean;
  rankingsCount: number;
  rankingsComplete: boolean;
  rankingsExpiresAt: number | null;
}

export interface ExtranetLiveSyncStatus {
  fresh: boolean;
  syncedAt: string | null;
  expiresAt: number | null;
}

export interface RankingsResponse {
  discipline: DisciplineCode;
  mode: RankingMode;
  weekLabel: string;
  asOfDate: string;
  fetchedAt: string;
  cached: boolean;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  searchScopeCount: number | null;
  entries: RankedEntry[];
  summary: RankingSummary;
  availableCountries: CountryFacet[];
  topEntries: RankedEntry[];
  liveMeta?: LiveMeta;
  raceMeta?: RaceMeta;
  extranetSyncStatus?: ExtranetRankingsSyncStatus;
  sources: GroundingSource[];
}

export interface BwfPointsRow {
  gradeCode: string;
  gradeGroup: string;
  levelLabel: string;
  points: number[];
}

export interface CurrentWeekTournament {
  id: string;
  name: string;
  gradeCode: string;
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

export interface CurrentWeekResponse {
  weekStart: string;
  weekEnd: string;
  todayIso: string;
  year: number;
  weekDisplay: string;
  bwfCalendarUrl: string;
  specUrl: string;
  specVersion: string;
  tournaments: CurrentWeekTournament[];
  totalMatchesProcessed: number;
  bwfDirectReachable: boolean;
  dataSourceNote: string;
  pointsTable: BwfPointsRow[];
  pointsTable2026?: BwfPointsRow[];
  pointsTable2027?: BwfPointsRow[];
  fetchedAt: string;
  extranetSyncStatus?: ExtranetLiveSyncStatus;
}

export interface RecentTournamentResult {
  tournament: string;
  date: string;
  level: string;
  result: string;
}

export interface PartnerProfile {
  name: string;
  summary: string;
  wikiUrl?: string;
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

export interface PlayerProfileResponse {
  name: string;
  discipline: DisciplineCode;
  countryCode: string;
  countryName: string;
  summary: string;
  partnerProfiles?: PartnerProfile[];
  tourSummary?: string;
  playingStyle: string | null;
  careerHighRank: string;
  recentTournaments: RecentTournamentResult[];
  liveBreakdown?: LivePointsBreakdown | null;
  keyRivals: string[];
  sources: GroundingSource[];
  fetchedAt: string;
}

export interface HeadToHeadMeeting {
  tournament: string;
  year: string;
  winner: string;
  score: string;
}

export interface HeadToHeadResponse {
  playerA: string;
  playerB: string;
  discipline: DisciplineCode;
  overallRecord: string;
  recentMeetings: HeadToHeadMeeting[];
  tacticalSummary: string;
  sources: GroundingSource[];
  fetchedAt: string;
}

export interface WatchlistItem {
  id: string;
  discipline: DisciplineCode;
  name: string;
  countryCode: string;
  countryName: string;
  rank: number;
  points: number;
  rankChange: number;
  peakRank: number | null;
  updatedAt: string;
}
