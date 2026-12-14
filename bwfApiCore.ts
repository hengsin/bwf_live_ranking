// Runtime-agnostic BWF Live Rankings API Core
// Runs identically in Node.js (Express), Electron Desktop, and Chrome Extension MV3 Service Worker.

import {
  applyCompletedToFloorData,
  buildPlayerLivePointsBreakdown,
  classifyBwfGrade,
  computeLiveProjectionForEntry,
  fetchBadonavi,
  fetchPlayersTenthBestFloors,
  fetchSinglePlayerFloorWithBreakdown,
  getBwfPointsTableRows,
  getBwfSpecMeta,
  getExtranetLiveSyncStatus,
  getExtranetPlayerFloor,
  ingestExtranetPlayerBreakdown,
  ingestExtranetSyncPayload,
  loadLiveWeekDataset,
  matchAllPlayerRecords,
  matchPlayerRecord,
  setOfficialRankingsAsOfDate,
  shortBwfLevelLabel,
} from './bwfLiveEngine.ts';
import type {
  DisciplineCode as LiveDisciplineCode,
  ExpiringResult,
  LivePointsBreakdown,
  LiveWeekDataset,
  ParsedPriorTournament,
  PlayerFloorRequest,
  PlayerFloorResult,
  PlayerTournamentProgress,
} from './bwfLiveEngine.ts';
import {
  fetchExtranetRankingsForDiscipline,
  getCachedExtranetPlayerData,
  isChromiumClientRuntime,
} from './bwfExtranet.ts';
import type {
  ExtranetBreakdownTournament,
  ExtranetDisciplineCode,
  ExtranetRankingEntry,
  ExtranetRankingsSyncPayload,
} from './bwfExtranet.ts';

export interface ApiResult {
  status: number;
  data: unknown;
}

interface MiniRes {
  status(code: number): MiniRes;
  json(payload: unknown): void;
}

function runWithResponder(
  fn: (res: MiniRes) => Promise<void>,
): Promise<ApiResult> {
  let statusCode = 200;
  let resolved = false;
  let resultData: unknown = null;

  const res: MiniRes = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      resolved = true;
      resultData = payload;
    },
  };

  return fn(res).then(() => ({
    status: resolved ? statusCode : 500,
    data: resolved ? resultData : { error: "No response produced." },
  }));
}

const WIKI_USER_AGENT = 'ShuttleRankBWFApp/1.0 (https://shuttlerank.app; contact@shuttlerank.app)';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const VALID_DISCIPLINES = new Set(['MS', 'WS', 'MD', 'WD', 'XD']);
const VALID_MODES = new Set(['live', 'world', 'race']);

const DISCIPLINE_NAMES: Record<string, string> = {
  MS: "Men's Singles",
  WS: "Women's Singles",
  MD: "Men's Doubles",
  WD: "Women's Doubles",
  XD: 'Mixed Doubles',
};

const WIKI_SECTION_HEADERS: Record<string, string> = {
  MS: "Men's singles",
  WS: "Women's singles",
  MD: "Men's doubles",
  WD: "Women's doubles",
  XD: 'Mixed doubles',
};

const BADONAVI_PATHS: Record<string, string> = {
  MS: '/player/ranking_detail/world/men/single',
  WS: '/player/ranking_detail/world/women/single',
  MD: '/player/ranking_detail/world/men/double',
  WD: '/player/ranking_detail/world/women/double',
  XD: '/player/ranking_detail/world/mixed/double',
};

const COUNTRY_NAMES: Record<string, string> = {
  CHN: 'China',
  KOR: 'South Korea',
  DEN: 'Denmark',
  INA: 'Indonesia',
  JPN: 'Japan',
  MAS: 'Malaysia',
  TPE: 'Chinese Taipei',
  IND: 'India',
  THA: 'Thailand',
  FRA: 'France',
  ESP: 'Spain',
  HKG: 'Hong Kong',
  SGP: 'Singapore',
  USA: 'United States',
  CAN: 'Canada',
  ENG: 'England',
  GBR: 'Great Britain',
  SCO: 'Scotland',
  NED: 'Netherlands',
  GER: 'Germany',
  BUL: 'Bulgaria',
  AUS: 'Australia',
  BRA: 'Brazil',
  GUA: 'Guatemala',
  VIE: 'Vietnam',
  IRL: 'Ireland',
  BEL: 'Belgium',
  FIN: 'Finland',
  SWE: 'Sweden',
  SUI: 'Switzerland',
  TUR: 'Turkey',
  UKR: 'Ukraine',
  CZE: 'Czechia',
  POL: 'Poland',
  EST: 'Estonia',
  ISR: 'Israel',
  MEX: 'Mexico',
  PER: 'Peru',
  NZL: 'New Zealand',
  PHI: 'Philippines',
  MYA: 'Myanmar',
  AUT: 'Austria',
  MAC: 'Macau',
  ITA: 'Italy',
  AZE: 'Azerbaijan',
  MRI: 'Mauritius',
  NGR: 'Nigeria',
  EGY: 'Egypt',
  SRI: 'Sri Lanka',
  KAZ: 'Kazakhstan',
  RSA: 'South Africa',
  HUN: 'Hungary',
  CRO: 'Croatia',
  SVK: 'Slovakia',
  SLO: 'Slovenia',
  POR: 'Portugal',
  NOR: 'Norway',
  WAL: 'Wales',
  UAE: 'United Arab Emirates',
  BRN: 'Bahrain',
  BAN: 'Bangladesh',
  PAK: 'Pakistan',
  NEP: 'Nepal',
  LAO: 'Laos',
  CAM: 'Cambodia',
  ESA: 'El Salvador',
  JAM: 'Jamaica',
  TTO: 'Trinidad & Tobago',
  ARG: 'Argentina',
  CHI: 'Chile',
  COL: 'Colombia',
  ECU: 'Ecuador',
  CUB: 'Cuba',
  DOM: 'Dominican Republic',
  ALG: 'Algeria',
  UGA: 'Uganda',
  ZAM: 'Zambia',
};

interface GroundingSource {
  title: string;
  uri: string;
}

interface SeasonEventResult {
  tournament: string;
  level: string;
  result: 'Winner' | 'Runner-up' | 'Semifinalist';
}

interface LiveActivityInfo {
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

interface RankedEntry {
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
  profileSlug?: string | null;
  liveActivity?: LiveActivityInfo | null;
  previousWeekResult?: PreviousWeekResult | null;
}

interface PreviousWeekResult {
  tournamentName: string | null;
  roundLabel: string | null;
  earnedPoints: number;
  expiringPoints: number;
  rankChange: number;
  pointsDelta: number;
  resultUrl?: string;
}

interface CountryFacet {
  code: string;
  name: string;
  count: number;
}

interface RankingSummary {
  leader: RankedEntry | null;
  runnerUp: RankedEntry | null;
  tenth: RankedEntry | null;
  biggestClimber: RankedEntry | null;
  mostTitlesLeader: RankedEntry | null;
  leadingNation: CountryFacet | null;
  totalRankedCount: number;
  qualifiedCount: number;
  careerHighCount: number;
}

interface BadonaviBucket {
  discipline: string;
  bucketIndex: number;
  entries: RankedEntry[];
  maxOffset: number;
  weekLabel: string;
  fetchedAt: string;
}

interface WikiMetaRecord {
  weekLabel: string;
  asOfDate: string;
  entries: RankedEntry[];
}

interface CacheRecord<T> {
  expiresAt: number;
  data: T;
}

const RANKINGS_TTL_MS = 15 * 60 * 1000;
const WORLD_STATIC_TTL_MS = 45 * 60 * 1000;
const DETAIL_TTL_MS = 60 * 60 * 1000;
const BUCKET_SIZE = 50;
const SEARCH_SCAN_BUCKETS = 5; // Top 250 for instant search / country / custom sort

const badonaviBucketCache = new Map<string, CacheRecord<BadonaviBucket>>();
const badonaviBucketInFlight = new Map<string, Promise<BadonaviBucket>>();
const exactTotalByDiscipline = new Map<string, number>();
let badonaviCooldownUntil = 0;

interface BadmintonPeopleSnapshot {
  asOfDate: string;
  weekLabel: string;
  fetchedAt: string;
  byDiscipline: Record<string, RankedEntry[]>;
}

let badmintonPeopleCache: CacheRecord<BadmintonPeopleSnapshot> | null = null;
let badmintonPeoplePromise: Promise<BadmintonPeopleSnapshot | null> | null = null;

let wikiWorldMetaCache: CacheRecord<Record<string, WikiMetaRecord>> | null = null;
let wikiWorldMetaPromise: Promise<Record<string, WikiMetaRecord>> | null = null;

let raceSnapshotCache: CacheRecord<Record<string, RankedEntry[]>> | null = null;
let raceSnapshotPromise: Promise<Record<string, RankedEntry[]>> | null = null;

const profileCache = new Map<string, CacheRecord<Record<string, unknown>>>();
const compareCache = new Map<string, CacheRecord<Record<string, unknown>>>();

const extranetRankingsCache = new Map<string, CacheRecord<ExtranetRankingsSyncPayload>>();
const extranetRankingsInFlight = new Map<string, Promise<ExtranetRankingsSyncPayload | null>>();

function sanitizeExtranetRankingEntry(raw: unknown): ExtranetRankingEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const rank = typeof obj.rank === 'number' && Number.isFinite(obj.rank) ? Math.round(obj.rank) : 0;
  if (rank < 1 || rank > 10000) return null;

  const points =
    typeof obj.points === 'number' && Number.isFinite(obj.points) ? Math.round(obj.points) : -1;
  if (points < 0 || points > 500000) return null;

  const name = typeof obj.name === 'string' ? obj.name.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
  if (!name) return null;

  const rawCode =
    typeof obj.countryCode === 'string'
      ? obj.countryCode.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3)
      : '';
  const countryCode = rawCode.length >= 2 ? rawCode : 'INT';
  const rawCountryName =
    typeof obj.countryName === 'string' ? obj.countryName.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  const countryName = rawCountryName || COUNTRY_NAMES[countryCode] || countryCode;

  const previousRank =
    typeof obj.previousRank === 'number' &&
    Number.isFinite(obj.previousRank) &&
    obj.previousRank >= 1 &&
    obj.previousRank <= 10000
      ? Math.round(obj.previousRank)
      : null;

  const rankChange =
    typeof obj.rankChange === 'number' &&
    Number.isFinite(obj.rankChange) &&
    Math.abs(obj.rankChange) <= 10000
      ? Math.round(obj.rankChange)
      : previousRank !== null
        ? previousRank - rank
        : 0;

  const tournamentsCount =
    typeof obj.tournamentsCount === 'number' &&
    Number.isFinite(obj.tournamentsCount) &&
    obj.tournamentsCount >= 0 &&
    obj.tournamentsCount <= 200
      ? Math.round(obj.tournamentsCount)
      : undefined;

  const playerId =
    typeof obj.playerId === 'string' && obj.playerId.trim()
      ? obj.playerId.trim().slice(0, 40)
      : undefined;

  return {
    rank,
    previousRank,
    rankChange,
    name,
    countryCode,
    countryName,
    points,
    tournamentsCount,
    playerId,
  };
}

export function ingestExtranetRankingsPayload(
  raw: Record<string, unknown>,
): { accepted: boolean; reason?: string; discipline?: string; entryCount?: number; totalCount?: number } {
  const discipline = String(raw.discipline ?? '').toUpperCase().trim();
  if (!VALID_DISCIPLINES.has(discipline)) {
    return { accepted: false, reason: 'Invalid discipline. Expected MS, WS, MD, WD, or XD.' };
  }

  if (!Array.isArray(raw.entries)) {
    return { accepted: false, reason: 'Missing entries array.' };
  }
  if (raw.entries.length === 0) {
    return { accepted: false, reason: 'Entries array cannot be empty.' };
  }
  if (raw.entries.length > 5000) {
    return { accepted: false, reason: 'Entries array exceeds maximum batch size (5000).' };
  }

  const sanitized: ExtranetRankingEntry[] = [];
  for (const item of raw.entries) {
    const parsed = sanitizeExtranetRankingEntry(item);
    if (parsed) sanitized.push(parsed);
  }
  if (sanitized.length === 0) {
    return { accepted: false, reason: 'No valid ranking entries found in payload.' };
  }

  const mode = raw.mode === 'merge' ? 'merge' : 'replace';
  const incomingTotal =
    typeof raw.totalCount === 'number' && Number.isFinite(raw.totalCount) && raw.totalCount > 0
      ? Math.min(20000, Math.round(raw.totalCount))
      : sanitized.length;
  const weekLabel =
    typeof raw.weekLabel === 'string' && raw.weekLabel.trim()
      ? raw.weekLabel.trim().slice(0, 120)
      : null;
  const asOfDate =
    typeof raw.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.asOfDate.trim())
      ? raw.asOfDate.trim()
      : null;
  const fetchedAt =
    typeof raw.fetchedAt === 'string' && !Number.isNaN(Date.parse(raw.fetchedAt))
      ? raw.fetchedAt
      : new Date().toISOString();

  const existing = extranetRankingsCache.get(discipline)?.data ?? null;
  let finalEntries = sanitized;
  let finalTotal = Math.max(incomingTotal, sanitized.length);

  if (mode === 'merge' && existing) {
    const mergedMap = new Map<string, ExtranetRankingEntry>();
    for (const e of existing.entries) {
      mergedMap.set(entryIdentityKey(e.name, e.countryCode), e);
    }
    for (const e of sanitized) {
      mergedMap.set(entryIdentityKey(e.name, e.countryCode), e);
    }
    finalEntries = Array.from(mergedMap.values()).sort((a, b) => a.rank - b.rank);
    finalTotal = Math.max(existing.totalCount, incomingTotal, finalEntries.length);
  } else {
    finalEntries = [...sanitized].sort((a, b) => a.rank - b.rank);
  }

  const resolvedAsOfDate = asOfDate ?? existing?.asOfDate ?? null;
  if (resolvedAsOfDate) {
    setOfficialRankingsAsOfDate(resolvedAsOfDate);
  }

  extranetRankingsCache.set(discipline, {
    expiresAt: Date.now() + WORLD_STATIC_TTL_MS,
    data: {
      discipline: discipline as ExtranetDisciplineCode,
      totalCount: finalTotal,
      weekLabel: weekLabel ?? existing?.weekLabel ?? null,
      asOfDate: resolvedAsOfDate,
      fetchedAt,
      mode,
      entries: finalEntries,
    },
  });

  // Invalidate cached player profiles for this discipline so lower-ranked players pick up fresh data
  for (const key of profileCache.keys()) {
    if (key.startsWith(`${discipline}:`)) {
      profileCache.delete(key);
    }
  }

  return {
    accepted: true,
    discipline,
    entryCount: finalEntries.length,
    totalCount: finalTotal,
  };
}

async function loadExtranetRankings(
  discipline: string,
  forceRefresh: boolean,
): Promise<ExtranetRankingsSyncPayload | null> {
  const cached = extranetRankingsCache.get(discipline);
  // In server mode, browser client syncs fresh Extranet rankings into extranetRankingsCache
  // just before calling /api/rankings?refresh=true, so always serve fresh cache when valid.
  if (cached && cached.expiresAt > Date.now() && (!forceRefresh || !isChromiumClientRuntime())) {
    return cached.data;
  }

  if (!isChromiumClientRuntime()) {
    // Return stale synced data if present rather than dropping back to Top 100
    return cached?.data ?? null;
  }

  const inFlight = extranetRankingsInFlight.get(discipline);
  if (inFlight) return inFlight;

  const task = fetchExtranetRankingsForDiscipline(discipline as ExtranetDisciplineCode, {
    targetCount: 3000,
    startPage: 1,
  })
    .then((payload) => {
      if (payload && payload.entries.length > 0) {
        if (payload.asOfDate) {
          setOfficialRankingsAsOfDate(payload.asOfDate);
        }
        extranetRankingsCache.set(discipline, {
          expiresAt: Date.now() + WORLD_STATIC_TTL_MS,
          data: payload,
        });
        return payload;
      }
      return cached?.data ?? null;
    })
    .catch(() => cached?.data ?? null)
    .finally(() => {
      extranetRankingsInFlight.delete(discipline);
    });

  extranetRankingsInFlight.set(discipline, task);
  return task;
}

function convertExtranetEntriesToRanked(
  discipline: string,
  entries: ExtranetRankingEntry[],
): RankedEntry[] {
  const usedIds = new Set<string>();
  return entries.map((e) => {
    const code = e.countryCode || 'INT';
    const baseId = slugifyEntryId(discipline, e.name);
    let id = baseId;
    if (usedIds.has(id)) {
      const withCountry = `${baseId}-${code.toLowerCase()}`;
      id = usedIds.has(withCountry) ? `${withCountry}-${e.rank}` : withCountry;
    }
    usedIds.add(id);
    return {
      id,
      rank: e.rank,
      previousRank: e.previousRank,
      rankChange: e.rankChange,
      name: e.name,
      countryCode: code,
      countryName: e.countryName || COUNTRY_NAMES[code] || code,
      points: e.points,
      pointsDelta: 0,
      peakRank: null,
      peakDate: null,
      atCareerHigh: false,
      wikiTitles: [],
      seasonTitles: 0,
      seasonFinals: 0,
      seasonSemis: 0,
      seasonEvents: [],
      tournamentsCount: e.tournamentsCount,
    };
  });
}

function mergeExtranetAndPrimaryEntries(
  discipline: string,
  bpEntries: RankedEntry[],
  extranetEntries: ExtranetRankingEntry[],
  wikiEntries: RankedEntry[],
  raceEntries: RankedEntry[],
): RankedEntry[] {
  if (extranetEntries.length === 0) {
    return bpEntries.length > 0 ? enrichEntriesWithMetadata(bpEntries, wikiEntries, raceEntries) : [];
  }

  const extranetRanked = enrichEntriesWithMetadata(
    convertExtranetEntriesToRanked(discipline, extranetEntries),
    wikiEntries,
    raceEntries,
  );

  if (bpEntries.length === 0) {
    return extranetRanked;
  }

  // Merge BadmintonPeople Top-100 profileSlug & exact 52-week tournamentsCount onto Extranet entries
  const bpEnriched = enrichEntriesWithMetadata(bpEntries, wikiEntries, raceEntries);
  const bpIndex = buildEntryLookupIndex(bpEnriched);
  const matchedBpKeys = new Set<string>();

  const merged = extranetRanked.map((entry) => {
    const bpMatch = bpIndex.find(entry.name, entry.countryCode);
    if (!bpMatch) return entry;
    matchedBpKeys.add(entryIdentityKey(bpMatch.name, bpMatch.countryCode));
    return {
      ...entry,
      profileSlug: bpMatch.profileSlug ?? entry.profileSlug ?? null,
      tournamentsCount: entry.tournamentsCount ?? bpMatch.tournamentsCount,
      countryCode: entry.countryCode !== 'INT' ? entry.countryCode : bpMatch.countryCode,
      countryName: entry.countryCode !== 'INT' ? entry.countryName : bpMatch.countryName,
      previousRank: entry.previousRank ?? bpMatch.previousRank,
      rankChange: entry.rankChange !== 0 ? entry.rankChange : bpMatch.rankChange,
    };
  });

  // Preserve any Top-100 BadmintonPeople player not yet present in a partial Extranet sync
  const coveredRanks = new Set(merged.map((e) => e.rank));
  const mergedIndex = buildEntryLookupIndex(merged);
  for (const bp of bpEnriched) {
    if (
      !coveredRanks.has(bp.rank) &&
      !matchedBpKeys.has(entryIdentityKey(bp.name, bp.countryCode)) &&
      !mergedIndex.find(bp.name, bp.countryCode)
    ) {
      merged.push(bp);
    }
  }

  merged.sort((a, b) => a.rank - b.rank || b.points - a.points);
  return merged;
}

function slugifyEntryId(discipline: string, name: string): string {
  const normalized = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${discipline.toLowerCase()}-${normalized || 'player'}`;
}

function normalizeNameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeEntryCountry(countryCode?: string | null): string {
  const code = (countryCode ?? '').trim().toUpperCase();
  return code && code !== 'INT' ? code : '';
}

function entryIdentityKey(name: string, countryCode?: string | null): string {
  const code = normalizeEntryCountry(countryCode);
  return `${normalizeNameKey(name)}::${code || 'INT'}`;
}

function areCountriesCompatible(a?: string | null, b?: string | null): boolean {
  const codeA = normalizeEntryCountry(a);
  const codeB = normalizeEntryCountry(b);
  if (!codeA || !codeB) return true;
  return codeA === codeB;
}

function pickBestCandidateByCountry(
  candidates: RankedEntry[] | undefined,
  targetCountryCode?: string | null,
): RankedEntry | undefined {
  if (!candidates || candidates.length === 0) return undefined;
  const target = normalizeEntryCountry(targetCountryCode);
  if (!target) return candidates[0];
  const exactCountry = candidates.find((c) => normalizeEntryCountry(c.countryCode) === target);
  if (exactCountry) return exactCountry;
  return candidates.find((c) => areCountriesCompatible(c.countryCode, target));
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

function entryNameTokensKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .sort()
    .join(' ');
}

interface EntryLookupIndex {
  find: (targetName: string, targetCountryCode?: string | null) => RankedEntry | undefined;
}

function buildEntryLookupIndex(list: RankedEntry[]): EntryLookupIndex {
  const byExact = new Map<string, RankedEntry[]>();
  const byTokens = new Map<string, RankedEntry[]>();
  const byDoublesPart = new Map<string, RankedEntry[]>();

  const pushMap = (map: Map<string, RankedEntry[]>, key: string, item: RankedEntry) => {
    const arr = map.get(key);
    if (arr) {
      arr.push(item);
    } else {
      map.set(key, [item]);
    }
  };

  for (const e of list) {
    const exact = normalizeNameKey(e.name);
    if (exact) pushMap(byExact, exact, e);
    const tokens = entryNameTokensKey(e.name);
    if (tokens) pushMap(byTokens, tokens, e);
    const parts = e.name.split('/').map((p) => normalizeNameKey(p)).filter(Boolean);
    if (parts.length === 2) {
      for (const p of parts) {
        if (p.length >= 6) {
          pushMap(byDoublesPart, p, e);
        }
      }
    }
  }

  return {
    find(targetName: string, targetCountryCode?: string | null): RankedEntry | undefined {
      const exactKey = normalizeNameKey(targetName);
      const exact = pickBestCandidateByCountry(byExact.get(exactKey), targetCountryCode);
      if (exact) return exact;

      const tokenKey = entryNameTokensKey(targetName);
      const byTok = pickBestCandidateByCountry(byTokens.get(tokenKey), targetCountryCode);
      if (byTok) return byTok;

      const targetParts = targetName.split('/').map((p) => normalizeNameKey(p)).filter(Boolean);
      if (targetParts.length === 2) {
        for (const tp of targetParts) {
          if (tp.length >= 6) {
            const matched = pickBestCandidateByCountry(byDoublesPart.get(tp), targetCountryCode);
            if (matched) return matched;
          }
        }
      }
      return undefined;
    },
  };
}

function findMatchingEntry(
  targetName: string,
  list: RankedEntry[],
  targetCountryCode?: string | null,
): RankedEntry | undefined {
  const exactKey = normalizeNameKey(targetName);
  const exactCandidates = list.filter((e) => normalizeNameKey(e.name) === exactKey);
  const exact = pickBestCandidateByCountry(exactCandidates, targetCountryCode);
  if (exact) return exact;

  // Handle inverted order (e.g., "Se Young AN" vs "An Se-young", "Weikeng LIANG" vs "Liang Weikeng")
  const targetSorted = entryNameTokensKey(targetName);
  const tokenCandidates = list.filter((e) => entryNameTokensKey(e.name) === targetSorted);
  const byTokens = pickBestCandidateByCountry(tokenCandidates, targetCountryCode);
  if (byTokens) return byTokens;

  // Fallback for doubles pairs with spelling variants (e.g. Izzudin vs Izzuddin)
  const targetParts = targetName.split('/').map((p) => normalizeNameKey(p)).filter(Boolean);
  if (targetParts.length === 2) {
    const doublesCandidates = list.filter((e) => {
      const parts = e.name.split('/').map((p) => normalizeNameKey(p)).filter(Boolean);
      if (parts.length !== 2) return false;
      return targetParts.some((tp) => tp.length >= 6 && parts.includes(tp));
    });
    return pickBestCandidateByCountry(doublesCandidates, targetCountryCode);
  }
  return undefined;
}

// ============================================================================
// BADONAVI FULL-CATALOG LIVE BWF RANKING PARSER (TOP 1 .. 2,200+)
// ============================================================================

function parseBadonaviRankCell(trHtml: string): {
  rank: number | null;
  previousRank: number | null;
  rankChange: number;
} {
  const rankMatch = trHtml.match(/<td class="rankCell"[^>]*>([\s\S]*?)<\/td>/i);
  if (!rankMatch) return { rank: null, previousRank: null, rankChange: 0 };
  const cell = rankMatch[1];

  const rankNumMatch = cell.match(/<b>(\d+)<\/b>/i);
  const rank = rankNumMatch ? Number(rankNumMatch[1]) : null;
  if (!rank || !Number.isFinite(rank)) {
    return { rank: null, previousRank: null, rankChange: 0 };
  }

  // Up arrow: (<span class="up">↑2</span>) means previous rank was 2, now 1 => change = +1
  const upMatch = cell.match(/class="up"[^>]*>[^0-9]*(\d+)/i);
  if (upMatch) {
    const prev = Number(upMatch[1]);
    return { rank, previousRank: prev, rankChange: Math.max(1, prev - rank) };
  }

  // Down arrow: (<span class="down">↓1</span>) means previous rank was 1, now 2 => change = -1
  const downMatch = cell.match(/class="down"[^>]*>[^0-9]*(\d+)/i);
  if (downMatch) {
    const prev = Number(downMatch[1]);
    return { rank, previousRank: prev, rankChange: Math.min(-1, prev - rank) };
  }

  return { rank, previousRank: rank, rankChange: 0 };
}

function parseBadonaviName(trHtml: string): string {
  const spanMatch = trHtml.match(/<span class="nameTxt"[^>]*>([\s\S]*?)<\/span>/i);
  if (spanMatch) {
    return decodeHtmlEntities(spanMatch[1].replace(/<[^>]+>/g, ''));
  }
  const linkMatch = trHtml.match(/<td class="nameCell"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
  if (linkMatch) {
    const firstLine = linkMatch[1].split(/<br\s*\/?>/i)[0] ?? linkMatch[1];
    return decodeHtmlEntities(firstLine.replace(/<[^>]+>/g, ''));
  }
  return '';
}

function parseBadonaviCountry(trHtml: string): string {
  const altMatch = trHtml.match(/<td class="contryCell"[^>]*>[\s\S]*?alt="([A-Z]{2,3})"/i);
  if (altMatch) return altMatch[1].toUpperCase();
  const cellMatch = trHtml.match(/<td class="contryCell"[^>]*>([\s\S]*?)<\/td>/i);
  if (cellMatch) {
    const code = decodeHtmlEntities(cellMatch[1].replace(/<[^>]+>/g, '')).toUpperCase().slice(0, 3);
    if (/^[A-Z]{2,3}$/.test(code)) return code;
  }
  return 'INT';
}

function parseBadonaviPoints(trHtml: string): { points: number; pointsDelta: number } {
  const ptMatch = trHtml.match(/<span>(\d+)pt<\/span>\s*\(([+-]?\d+)\)/i);
  if (ptMatch) {
    return {
      points: Number(ptMatch[1]) || 0,
      pointsDelta: Number(ptMatch[2]) || 0,
    };
  }
  const simplePt = trHtml.match(/<span>(\d+)pt<\/span>/i);
  return {
    points: simplePt ? Number(simplePt[1]) || 0 : 0,
    pointsDelta: 0,
  };
}

function parseBadonaviHtml(
  html: string,
  discipline: string,
  bucketIndex: number,
): BadonaviBucket {
  const isDoubles = discipline === 'MD' || discipline === 'WD' || discipline === 'XD';

  // Extract week/month label from <title>, e.g., "Men's Single World Badminton Ranking (November 2026) - Badonavi"
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const parenMatch = titleMatch?.[1]?.match(/\(([^)]+202\d[^)]*)\)/);
  const weekLabel = parenMatch
    ? `BWF World Rankings · ${parenMatch[1].trim()}`
    : 'BWF World Rankings · Live';

  // Extract max offset across pagination links
  const offsetRegex = /ranking_detail\/world\/[a-z]+\/[a-z]+\/(\d+)/gi;
  let maxOffset = bucketIndex * BUCKET_SIZE;
  let om: RegExpExecArray | null;
  while ((om = offsetRegex.exec(html)) !== null) {
    const val = Number(om[1]);
    if (Number.isFinite(val) && val > maxOffset) {
      maxOffset = val;
    }
  }

  // Isolate the ranking table rows
  const tableMatch = html.match(/<table[^>]*class="[^"]*rankingTable[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  const tableHtml = tableMatch ? tableMatch[1] : html;
  const trs = tableHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];

  const entries: RankedEntry[] = [];

  if (!isDoubles) {
    for (const tr of trs) {
      const { rank, previousRank, rankChange } = parseBadonaviRankCell(tr);
      if (!rank) continue;
      const name = parseBadonaviName(tr);
      if (!name) continue;
      const countryCode = parseBadonaviCountry(tr);
      const { points, pointsDelta } = parseBadonaviPoints(tr);

      entries.push({
        id: slugifyEntryId(discipline, name),
        rank,
        previousRank,
        rankChange,
        name,
        countryCode,
        countryName: COUNTRY_NAMES[countryCode] ?? countryCode,
        points,
        pointsDelta,
        peakRank: null,
        peakDate: null,
        atCareerHigh: false,
        wikiTitles: [name],
        seasonTitles: 0,
        seasonFinals: 0,
        seasonSemis: 0,
        seasonEvents: [],
      });
    }
  } else {
    for (let i = 0; i < trs.length; i++) {
      const tr = trs[i];
      const { rank, previousRank, rankChange } = parseBadonaviRankCell(tr);
      if (!rank) continue;

      const name1 = parseBadonaviName(tr);
      if (!name1) continue;
      const country1 = parseBadonaviCountry(tr);
      const { points, pointsDelta } = parseBadonaviPoints(tr);

      let name2 = '';
      if (i + 1 < trs.length && !/class="rankCell"/i.test(trs[i + 1])) {
        name2 = parseBadonaviName(trs[i + 1]);
        i += 1;
      }

      const fullName = name2 ? `${name1} / ${name2}` : name1;
      entries.push({
        id: slugifyEntryId(discipline, fullName),
        rank,
        previousRank,
        rankChange,
        name: fullName,
        countryCode: country1,
        countryName: COUNTRY_NAMES[country1] ?? country1,
        points,
        pointsDelta,
        peakRank: null,
        peakDate: null,
        atCareerHigh: false,
        wikiTitles: name2 ? [name1, name2] : [name1],
        seasonTitles: 0,
        seasonFinals: 0,
        seasonSemis: 0,
        seasonEvents: [],
      });
    }
  }

  // If this is the last bucket, record the exact total count for this discipline
  const currentOffset = bucketIndex * BUCKET_SIZE;
  if (currentOffset >= maxOffset && entries.length > 0) {
    exactTotalByDiscipline.set(discipline, currentOffset + entries.length);
  }

  return {
    discipline,
    bucketIndex,
    entries,
    maxOffset,
    weekLabel,
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchBadonaviBucket(
  discipline: string,
  bucketIndex: number,
  forceRefresh = false,
): Promise<BadonaviBucket> {
  const key = `${discipline}:${bucketIndex}`;
  const cached = badonaviBucketCache.get(key);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const inFlight = badonaviBucketInFlight.get(key);
  if (!forceRefresh && inFlight) {
    return inFlight;
  }

  const offset = bucketIndex * BUCKET_SIZE;
  const basePath = BADONAVI_PATHS[discipline];
  const url = `https://en.badminton-navi.net${basePath}${offset > 0 ? `/${offset}` : ''}`;

  const promise = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchBadonavi(url, 10000);
        if (!res.ok) {
          throw new Error(`Live BWF rankings source returned HTTP ${res.status}.`);
        }
        const html = await res.text();
        const bucket = parseBadonaviHtml(html, discipline, bucketIndex);
        badonaviBucketCache.set(key, {
          expiresAt: Date.now() + RANKINGS_TTL_MS,
          data: bucket,
        });
        return bucket;
      } catch (err) {
        lastError = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    }
    // Preserve stale cached bucket if Badonavi is transiently unreachable so pagination never collapses to Top 100
    if (cached) {
      return cached.data;
    }
    throw lastError instanceof Error
      ? lastError
      : new Error('Unable to reach live BWF rankings source.');
  })().finally(() => {
    badonaviBucketInFlight.delete(key);
  });

  badonaviBucketInFlight.set(key, promise);
  return promise;
}

async function loadGentleBadonaviBaseBuckets(
  discipline: string,
  bucket0: BadonaviBucket,
  forceRefresh: boolean,
  maxBuckets = 5,
): Promise<{ entries: RankedEntry[]; multiPageHealthy: boolean; completeCatalog: boolean }> {
  const totalBucketsAvailable = Math.floor(bucket0.maxOffset / BUCKET_SIZE);
  const maxLiveBucket = Math.min(maxBuckets - 1, totalBucketsAvailable);
  if (maxLiveBucket <= 0) {
    return {
      entries: bucket0.entries,
      multiPageHealthy: true,
      completeCatalog: totalBucketsAvailable === 0,
    };
  }

  const extraBuckets: BadonaviBucket[] = [];
  let bucketFailures = 0;
  for (let b = 1; b <= maxLiveBucket; b += 2) {
    const batch = [b, b + 1].filter((idx) => idx <= maxLiveBucket);
    const settled = await Promise.allSettled(
      batch.map((idx) => fetchBadonaviBucket(discipline, idx, forceRefresh)),
    );
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        extraBuckets.push(item.value);
      } else {
        bucketFailures += 1;
      }
    }
  }

  if (extraBuckets.length === 0 && bucketFailures > 0) {
    badonaviCooldownUntil = Date.now() + 5 * 60 * 1000;
    return {
      entries: bucket0.entries,
      multiPageHealthy: false,
      completeCatalog: false,
    };
  }

  extraBuckets.sort((a, b) => a.bucketIndex - b.bucketIndex);
  return {
    entries: [...bucket0.entries, ...extraBuckets.flatMap((b) => b.entries)],
    multiPageHealthy: true,
    completeCatalog: bucketFailures === 0 && maxLiveBucket >= totalBucketsAvailable,
  };
}

// ============================================================================
// BADMINTONPEOPLE.COM LIVE TOP-100 OFFICIAL BWF WORLD RANKINGS (ALL 5 DISCIPLINES)
// ============================================================================

const BP_FLAG_TO_NOC: Record<string, string> = {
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

const BP_MONTH_NUM: Record<string, string> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

function parseBadmintonPeopleWorldRankings(html: string): BadmintonPeopleSnapshot {
  const updatedMatch = html.match(/Updated\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
  let asOfDate = new Date().toISOString().slice(0, 10);
  let weekLabel = 'Official BWF World Rankings';
  if (updatedMatch) {
    const day = updatedMatch[1].padStart(2, '0');
    const monthName = updatedMatch[2];
    const year = updatedMatch[3];
    const mm = BP_MONTH_NUM[monthName.toLowerCase()];
    if (mm) {
      asOfDate = `${year}-${mm}-${day}`;
      setOfficialRankingsAsOfDate(asOfDate);
    }
    weekLabel = `BWF World Rankings · ${updatedMatch[1]} ${monthName} ${year}`;
  }

  const byDiscipline: Record<string, RankedEntry[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };

  const panelTags = [...html.matchAll(/<div[^>]*role="tabpanel"[^>]*data-tdh-k="(MS|WS|MD|WD|XD)"[^>]*>/gi)];
  for (let i = 0; i < panelTags.length; i++) {
    const disc = panelTags[i][1].toUpperCase();
    const start = panelTags[i].index ?? 0;
    const end = i + 1 < panelTags.length ? (panelTags[i + 1].index ?? html.length) : html.length;
    const panelHtml = html.slice(start, end);

    const rows = [...panelHtml.matchAll(/<tr[^>]*data-name=[^>]*>([\s\S]*?)<\/tr>/gi)];
    const entries: RankedEntry[] = [];

    for (const rMatch of rows) {
      const row = rMatch[1];
      const rankMatch = row.match(/class="tdh-r-rank"[^>]*>(\d+)</i);
      const rank = rankMatch ? Number(rankMatch[1]) : 0;
      if (!rank || !Number.isFinite(rank)) continue;

      // Capture ALL player name elements (both <a> and <span> so pairs with unlinked partners stay intact)
      const namesBlock = row.match(/<span class="bp-r-names">([\s\S]*?)<\/span>\s*<\/div>/i)?.[1] ?? row;
      const nameParts = [
        ...namesBlock.matchAll(/<(?:a|span)[^>]*class="tdh-r-playername"[^>]*>([\s\S]*?)<\/(?:a|span)>/gi),
      ]
        .map((nm) => decodeHtmlEntities(nm[1].replace(/<[^>]+>/g, '')))
        .filter(Boolean);
      if (nameParts.length === 0) continue;

      const name = nameParts.join(' / ');
      const slugMatch = namesBlock.match(/<a[^>]+href="(\/[^"]+\/)"[^>]*class="tdh-r-playername"/i);
      const profileSlug = slugMatch ? slugMatch[1] : null;

      const flagMatch = row.match(/\/flags\/([a-z-]+)\./i);
      const flagIso = flagMatch ? flagMatch[1].toLowerCase() : '';
      const countryCode = BP_FLAG_TO_NOC[flagIso] ?? 'INT';

      const countrySpanMatch = row.match(/class="tdh-r-country[^"]*"[\s\S]*?<span>([^<]+)<\/span>/i);
      const rawCountryName = countrySpanMatch ? decodeHtmlEntities(countrySpanMatch[1]) : '';
      const countryName = COUNTRY_NAMES[countryCode] ?? (rawCountryName || countryCode);

      const toursMatch = row.match(/class="tdh-r-age"[^>]*>(\d+)</i);
      const tournamentsCount = toursMatch ? Number(toursMatch[1]) : undefined;

      const ptsMatch = row.match(/class="tdh-r-points"[^>]*>([0-9,]+)</i);
      const points = ptsMatch ? Number(ptsMatch[1].replace(/,/g, '')) : 0;
      if (!Number.isFinite(points) || points <= 0) continue;

      const moveClsMatch = row.match(/class="tdh-r-move\s+([^"]+)"/i);
      const deltaMatch = row.match(/class="bp-r-delta"[^>]*>(\d+)</i);
      const moveCls = (moveClsMatch?.[1] ?? '').toLowerCase();
      const deltaVal = deltaMatch ? Number(deltaMatch[1]) : 0;
      let rankChange = 0;
      if (moveCls.includes('up')) rankChange = deltaVal;
      else if (moveCls.includes('down')) rankChange = -deltaVal;

      const previousRank = rank + rankChange > 0 ? rank + rankChange : rank;

      entries.push({
        id: slugifyEntryId(disc, name),
        rank,
        previousRank,
        rankChange,
        name,
        countryCode,
        countryName,
        points,
        pointsDelta: 0,
        peakRank: null,
        peakDate: null,
        atCareerHigh: false,
        wikiTitles: nameParts,
        seasonTitles: 0,
        seasonFinals: 0,
        seasonSemis: 0,
        seasonEvents: [],
        tournamentsCount,
        profileSlug,
      });
    }

    entries.sort((a, b) => a.rank - b.rank);
    byDiscipline[disc] = entries;
  }

  return {
    asOfDate,
    weekLabel,
    fetchedAt: new Date().toISOString(),
    byDiscipline,
  };
}

async function loadBadmintonPeopleRankings(
  forceRefresh = false,
): Promise<BadmintonPeopleSnapshot | null> {
  if (!forceRefresh && badmintonPeopleCache && badmintonPeopleCache.expiresAt > Date.now()) {
    return badmintonPeopleCache.data;
  }
  if (!forceRefresh && badmintonPeoplePromise) {
    return badmintonPeoplePromise;
  }

  badmintonPeoplePromise = (async () => {
    const res = await fetch('https://www.badmintonpeople.com/world-rankings/', {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`BadmintonPeople rankings returned HTTP ${res.status}`);
    }
    const html = await res.text();
    const parsed = parseBadmintonPeopleWorldRankings(html);
    badmintonPeopleCache = {
      expiresAt: Date.now() + WORLD_STATIC_TTL_MS,
      data: parsed,
    };
    return parsed;
  })()
    .catch(() => null)
    .finally(() => {
      badmintonPeoplePromise = null;
    });

  return badmintonPeoplePromise;
}

// ============================================================================
// WIKIPEDIA ENRICHMENT (CAREER PEAK RANK/DATE + 2026 WORLD TOUR FINALS RACE)
// ============================================================================

function extractWikiLink(cell: string): { display: string; title: string } | null {
  const match = cell.match(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/);
  if (match) {
    return { display: (match[2] ?? match[1]).trim(), title: match[1].trim() };
  }
  const plain = stripCellAttributes(cell)
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/''+/g, '')
    .trim();
  if (plain.length >= 3 && /[a-zA-Z]/.test(plain)) {
    return { display: plain, title: plain };
  }
  return null;
}

function extractAllWikiLinks(cell: string): Array<{ display: string; title: string }> {
  const results: Array<{ display: string; title: string }> = [];
  const regex = /\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(cell)) !== null) {
    const title = m[1].trim();
    const display = (m[2] ?? m[1]).trim();
    if (display && !title.toLowerCase().startsWith('file:')) {
      results.push({ display, title });
    }
  }
  return results;
}

function extractCountryCode(cell: string): string {
  const bdMatch = cell.match(/\{\{(?:bd|flagicon|flagu|flag)\|([A-Z]{3})/i);
  if (bdMatch) return bdMatch[1].toUpperCase();
  const simpleMatch = cell.match(/\{\{([A-Z]{3})\}\}/);
  if (simpleMatch) return simpleMatch[1].toUpperCase();
  return 'INT';
}

function extractStartDate(cell: string): string | null {
  const m = cell.match(/\{\{start date\|(\d{4})\|(\d{1,2})\|(\d{1,2})/i);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function extractAsOfDate(sectionText: string): { asOfDate: string; weekLabel: string } {
  const m = sectionText.match(/\{\{as of\|(\d{4})\|(\d{1,2})\|(\d{1,2})/i);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const iso = `${String(y)}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    const formatted = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return { asOfDate: iso, weekLabel: `BWF Update · ${formatted}` };
  }
  return { asOfDate: new Date().toISOString().slice(0, 10), weekLabel: 'Latest BWF Update' };
}

function parseWikiMovement(cell: string): number {
  const lower = cell.toLowerCase();
  const numMatch = cell.match(/(\d+)/);
  const magnitude = numMatch ? Number(numMatch[1]) : 1;
  if (lower.includes('increase') || lower.includes('gain') || lower.includes('up')) {
    return magnitude;
  }
  if (lower.includes('decrease') || lower.includes('loss') || lower.includes('down')) {
    return -magnitude;
  }
  return 0;
}

function splitWikiRowCells(rowBlock: string): string[] {
  const lines = rowBlock
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('<!--'));

  const cells: string[] = [];
  for (const line of lines) {
    if (line.startsWith('!') || line.startsWith('|')) {
      const content = line.slice(1);
      for (const part of content.split(/\|\||!!/)) {
        cells.push(part.trim());
      }
    } else if (cells.length > 0) {
      cells[cells.length - 1] += ` ${line}`;
    }
  }
  return cells;
}

function stripCellAttributes(cell: string): string {
  let depthSquare = 0;
  let depthCurly = 0;
  for (let i = 0; i < cell.length; i++) {
    const ch = cell[i];
    const next = cell[i + 1];
    if (ch === '[' && next === '[') {
      depthSquare++;
      i++;
    } else if (ch === ']' && next === ']') {
      depthSquare = Math.max(0, depthSquare - 1);
      i++;
    } else if (ch === '{' && next === '{') {
      depthCurly++;
      i++;
    } else if (ch === '}' && next === '}') {
      depthCurly = Math.max(0, depthCurly - 1);
      i++;
    } else if (ch === '|' && depthSquare === 0 && depthCurly === 0) {
      return cell.slice(i + 1).trim();
    }
  }
  return cell.trim();
}

function sliceHeadingSection(wikitext: string, headingMarker: string, nextHeadingRegex: RegExp): string {
  const idx = wikitext.indexOf(headingMarker);
  if (idx === -1) return '';
  const after = wikitext.slice(idx + headingMarker.length);
  const nextMatch = after.search(nextHeadingRegex);
  return nextMatch === -1 ? after : after.slice(0, nextMatch);
}

async function fetchWikiWikitext(pageTitle: string): Promise<string> {
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': WIKI_USER_AGENT },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Wikipedia returned HTTP ${res.status}`);
  const json = (await res.json()) as { parse?: { wikitext?: { '*'?: string } } };
  const wt = json.parse?.wikitext?.['*'];
  if (!wt) throw new Error(`Missing wikitext for ${pageTitle}`);
  return wt;
}

function parseWikiWorldSection(sectionText: string, discipline: string): WikiMetaRecord {
  const isDoubles = discipline === 'MD' || discipline === 'WD' || discipline === 'XD';
  const { asOfDate, weekLabel } = extractAsOfDate(sectionText);
  const tableStart = sectionText.indexOf('{|');
  const tableEnd = sectionText.indexOf('|}', tableStart);
  if (tableStart === -1 || tableEnd === -1) {
    return { asOfDate, weekLabel, entries: [] };
  }

  const rowBlocks = sectionText.slice(tableStart, tableEnd).split(/\n\|-[^\n]*/);
  const entries: RankedEntry[] = [];

  for (let i = 0; i < rowBlocks.length; i++) {
    const cells = splitWikiRowCells(rowBlocks[i]);
    if (cells.length < 5) continue;
    if (isDoubles && !/rowspan/i.test(cells[0])) continue;

    const rank = Number(stripCellAttributes(cells[0]).replace(/[^0-9]/g, ''));
    if (!Number.isFinite(rank) || rank < 1 || rank > 50) continue;

    const rankChange = parseWikiMovement(cells[1]);
    const countryCode = extractCountryCode(cells[2]);
    const p1 = extractWikiLink(cells[3]);
    if (!p1) continue;

    const points = Number(stripCellAttributes(cells[4]).replace(/[^0-9]/g, ''));
    if (!Number.isFinite(points) || points <= 0) continue;

    const peakRankRaw = cells[5] ? stripCellAttributes(cells[5]).replace(/[^0-9]/g, '') : '';
    const peakRank = peakRankRaw ? Number(peakRankRaw) : null;
    const peakDate = cells[6] ? extractStartDate(cells[6]) : null;
    const atCareerHigh = /FFFFCC/i.test(cells[2]) || /FFFFCC/i.test(cells[3]);

    let p2: { display: string; title: string } | null = null;
    if (isDoubles && i + 1 < rowBlocks.length) {
      const nextCells = splitWikiRowCells(rowBlocks[i + 1]);
      if (nextCells.length >= 2) {
        p2 = extractWikiLink(nextCells[1]) ?? extractWikiLink(nextCells[0]);
      }
    }

    const name = p2 ? `${p1.display} / ${p2.display}` : p1.display;
    entries.push({
      id: slugifyEntryId(discipline, name),
      rank,
      previousRank: rank + rankChange > 0 ? rank + rankChange : null,
      rankChange,
      name,
      countryCode,
      countryName: COUNTRY_NAMES[countryCode] ?? countryCode,
      points,
      pointsDelta: 0,
      peakRank: peakRank && Number.isFinite(peakRank) ? peakRank : null,
      peakDate,
      atCareerHigh,
      wikiTitles: p2 ? [p1.title, p2.title] : [p1.title],
      seasonTitles: 0,
      seasonFinals: 0,
      seasonSemis: 0,
      seasonEvents: [],
    });
  }

  return { asOfDate, weekLabel, entries };
}

function parsePerformanceCell(
  cell: string,
  resultType: 'Winner' | 'Runner-up' | 'Semifinalist',
): { count: number; events: SeasonEventResult[] } {
  const cleaned = stripCellAttributes(cell);
  const countMatch = cleaned.match(/'''(\d+)'''/);
  const count = countMatch ? Number(countMatch[1]) : 0;

  const events: SeasonEventResult[] = [];
  const segments = cleaned
    .replace(/<\/?small>/gi, '')
    .split(/<br\s*\/?>/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const levelMatch = seg.match(/(Super\s*\d{3,4}|World\s*Tour\s*Finals|World\s*Championships)/i);
    const level = levelMatch ? levelMatch[1].replace(/\s+/g, ' ') : 'BWF World Tour';
    for (const link of extractAllWikiLinks(seg)) {
      events.push({ tournament: link.display, level, result: resultType });
    }
  }

  return { count: count || events.length, events };
}

function parseRaceSection(sectionText: string, discipline: string): RankedEntry[] {
  const tableStart = sectionText.indexOf('{|');
  const tableEnd = sectionText.indexOf('|}', tableStart);
  if (tableStart === -1 || tableEnd === -1) return [];

  const rowBlocks = sectionText.slice(tableStart, tableEnd).split(/\n\|-[^\n]*/);
  const entries: RankedEntry[] = [];
  let activeSeed: string | null = null;
  let autoRank = 0;

  for (const block of rowBlocks) {
    const cells = splitWikiRowCells(block);
    if (cells.length < 4) continue;

    const nocIdx = cells.findIndex((c) => /\{\{(?:bd|flag)/i.test(c));
    if (nocIdx === -1 || nocIdx + 1 >= cells.length) continue;

    if (nocIdx >= 2) {
      const seedText = stripCellAttributes(cells[0]).replace(/['\[\]]/g, '').trim();
      activeSeed = seedText && seedText !== '—' && seedText !== '-' ? seedText : null;
    }

    const rankCell = nocIdx >= 1 ? stripCellAttributes(cells[nocIdx - 1]) : '';
    const parsedRank = Number(rankCell.replace(/[^0-9]/g, ''));
    autoRank += 1;
    const rank = Number.isFinite(parsedRank) && parsedRank > 0 ? parsedRank : autoRank;

    const countryCode = extractCountryCode(cells[nocIdx]);
    const qualified =
      /#ccffcc|#d0f0c0|lightgreen/i.test(cells[nocIdx]) ||
      /#ccffcc/i.test(cells[nocIdx + 1]);
    const playerLinks = extractAllWikiLinks(cells[nocIdx + 1]);
    if (playerLinks.length === 0) continue;

    const name = playerLinks.map((p) => p.display).join(' / ');
    const wikiTitles = playerLinks.map((p) => p.title);

    const winnerPerf = cells[nocIdx + 2]
      ? parsePerformanceCell(cells[nocIdx + 2], 'Winner')
      : { count: 0, events: [] };
    const runnerUpPerf = cells[nocIdx + 3]
      ? parsePerformanceCell(cells[nocIdx + 3], 'Runner-up')
      : { count: 0, events: [] };
    const semiPerf = cells[nocIdx + 4]
      ? parsePerformanceCell(cells[nocIdx + 4], 'Semifinalist')
      : { count: 0, events: [] };

    entries.push({
      id: slugifyEntryId(discipline, name),
      rank,
      previousRank: null,
      rankChange: 0,
      name,
      countryCode,
      countryName: COUNTRY_NAMES[countryCode] ?? countryCode,
      points: 0,
      pointsDelta: 0,
      peakRank: null,
      peakDate: null,
      atCareerHigh: false,
      wikiTitles,
      seasonTitles: winnerPerf.count,
      seasonFinals: runnerUpPerf.count,
      seasonSemis: semiPerf.count,
      seasonEvents: [...winnerPerf.events, ...runnerUpPerf.events, ...semiPerf.events],
      qualified,
      seed: qualified ? activeSeed : null,
    });
  }

  entries.sort((a, b) => a.rank - b.rank);
  return entries;
}

async function loadWikiWorldMeta(forceRefresh = false): Promise<Record<string, WikiMetaRecord>> {
  if (!forceRefresh && wikiWorldMetaCache && wikiWorldMetaCache.expiresAt > Date.now()) {
    return wikiWorldMetaCache.data;
  }
  if (!forceRefresh && wikiWorldMetaPromise) {
    return wikiWorldMetaPromise;
  }

  wikiWorldMetaPromise = (async () => {
    const wt = await fetchWikiWikitext('BWF_World_Ranking');
    const idx = wt.indexOf('== Player rankings ==');
    const slice = idx >= 0 ? wt.slice(idx) : wt;
    const out: Record<string, WikiMetaRecord> = {};
    for (const code of ['MS', 'WS', 'MD', 'WD', 'XD']) {
      const section = sliceHeadingSection(slice, `=== ${WIKI_SECTION_HEADERS[code]} ===`, /\n=={1,3}\s/);
      out[code] = parseWikiWorldSection(section, code);
    }
    wikiWorldMetaCache = { expiresAt: Date.now() + WORLD_STATIC_TTL_MS, data: out };
    return out;
  })()
    .catch(() => ({}))
    .finally(() => {
      wikiWorldMetaPromise = null;
    });

  return wikiWorldMetaPromise;
}

async function loadRaceSnapshot(forceRefresh = false): Promise<Record<string, RankedEntry[]>> {
  if (!forceRefresh && raceSnapshotCache && raceSnapshotCache.expiresAt > Date.now()) {
    return raceSnapshotCache.data;
  }
  if (!forceRefresh && raceSnapshotPromise) {
    return raceSnapshotPromise;
  }

  raceSnapshotPromise = (async () => {
    const wt = await fetchWikiWikitext('2026_BWF_World_Tour_Finals');
    const idx = wt.indexOf('== Eligible players ==');
    const slice = idx >= 0 ? wt.slice(idx) : wt;
    const out: Record<string, RankedEntry[]> = {};
    for (const code of ['MS', 'WS', 'MD', 'WD', 'XD']) {
      const section = sliceHeadingSection(slice, `==== ${WIKI_SECTION_HEADERS[code]} ====`, /\n=={1,4}\s/);
      out[code] = parseRaceSection(section, code);
    }
    raceSnapshotCache = { expiresAt: Date.now() + WORLD_STATIC_TTL_MS, data: out };
    return out;
  })()
    .catch(() => ({}))
    .finally(() => {
      raceSnapshotPromise = null;
    });

  return raceSnapshotPromise;
}

function enrichEntriesWithMetadata(
  entries: RankedEntry[],
  wikiEntries: RankedEntry[],
  raceEntries: RankedEntry[],
): RankedEntry[] {
  return entries.map((entry) => {
    const matchedWiki =
      wikiEntries.length > 0
        ? findMatchingEntry(entry.name, wikiEntries, entry.countryCode)
        : undefined;
    const matchedRace =
      raceEntries.length > 0
        ? findMatchingEntry(entry.name, raceEntries, entry.countryCode)
        : undefined;

    if (!matchedWiki && !matchedRace) return entry;

    return {
      ...entry,
      peakRank: matchedWiki?.peakRank ?? entry.peakRank,
      peakDate: matchedWiki?.peakDate ?? entry.peakDate,
      atCareerHigh: matchedWiki?.atCareerHigh ?? entry.atCareerHigh,
      wikiTitles: matchedWiki?.wikiTitles?.length
        ? matchedWiki.wikiTitles
        : matchedRace?.wikiTitles?.length
          ? matchedRace.wikiTitles
          : entry.wikiTitles,
      seasonTitles: matchedRace?.seasonTitles ?? entry.seasonTitles,
      seasonFinals: matchedRace?.seasonFinals ?? entry.seasonFinals,
      seasonSemis: matchedRace?.seasonSemis ?? entry.seasonSemis,
      seasonEvents: matchedRace?.seasonEvents ?? entry.seasonEvents,
      qualified: matchedRace?.qualified ?? entry.qualified,
      seed: matchedRace?.seed ?? entry.seed,
    };
  });
}

function buildCountryFacets(entries: RankedEntry[]): CountryFacet[] {
  const map = new Map<string, CountryFacet>();
  for (const e of entries) {
    const existing = map.get(e.countryCode);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(e.countryCode, {
        code: e.countryCode,
        name: COUNTRY_NAMES[e.countryCode] ?? e.countryName,
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name),
  );
}

function buildSummary(entries: RankedEntry[], totalRankedCount: number): RankingSummary {
  const leader = entries[0] ?? null;
  const runnerUp = entries[1] ?? null;
  const tenth =
    entries.find((e) => e.rank === 10) ?? entries[Math.min(9, entries.length - 1)] ?? null;

  const biggestClimber = entries.reduce<RankedEntry | null>((best, curr) => {
    if (curr.rankChange <= 0) return best;
    if (!best || curr.rankChange > best.rankChange) return curr;
    return best;
  }, null);

  const mostTitlesLeader = entries.reduce<RankedEntry | null>((best, curr) => {
    if (curr.seasonTitles <= 0) return best;
    if (!best || curr.seasonTitles > best.seasonTitles) return curr;
    return best;
  }, null);

  const facets = buildCountryFacets(entries);
  const leadingNation = facets[0] ?? null;

  return {
    leader,
    runnerUp,
    tenth,
    biggestClimber,
    mostTitlesLeader,
    leadingNation,
    totalRankedCount,
    qualifiedCount: entries.filter((e) => e.qualified).length,
    careerHighCount: entries.filter((e) => e.atCareerHigh).length,
  };
}

function sortEntries(entries: RankedEntry[], sortBy: string, sortDir: string): RankedEntry[] {
  const dir = sortDir === 'desc' ? -1 : 1;
  return [...entries].sort((a, b) => {
    let delta = 0;
    switch (sortBy) {
      case 'rank':
        delta = a.rank - b.rank;
        break;
      case 'rankChange':
        delta = a.rankChange - b.rankChange;
        break;
      case 'name':
        delta = a.name.localeCompare(b.name);
        break;
      case 'countryCode':
        delta = a.countryCode.localeCompare(b.countryCode);
        break;
      case 'points':
        delta = a.points - b.points;
        break;
      case 'pointsDelta':
        delta = a.pointsDelta - b.pointsDelta;
        break;
      case 'earnedThisWeek':
        delta = (a.earnedThisWeek ?? 0) - (b.earnedThisWeek ?? 0);
        break;
      case 'seasonTitles':
        delta = a.seasonTitles - b.seasonTitles;
        break;
      default:
        delta = a.rank - b.rank;
    }
    if (delta === 0) return a.rank - b.rank;
    return delta * dir;
  });
}

function truncateSentences(text: string, maxSentences: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const sentenceSplit = cleaned.match(/[^.!?]+[.!?]+/g);
  if (sentenceSplit && sentenceSplit.length > maxSentences) {
    return sentenceSplit.slice(0, maxSentences).join(' ').trim();
  }
  return cleaned;
}

async function fetchWikiSummaryDirect(
  pageTitle: string,
): Promise<{ title: string; extract: string; url: string } | null> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`,
      {
        headers: { 'User-Agent': WIKI_USER_AGENT },
        signal: AbortSignal.timeout(4500),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      type?: string;
      title?: string;
      description?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    if (!data.extract || data.type === 'disambiguation') return null;
    // Guard against unrelated homonyms (must reference badminton)
    const combinedText = `${data.description ?? ''} ${data.extract}`;
    if (!/badminton/i.test(combinedText)) return null;
    return {
      title: data.title || pageTitle,
      extract: data.extract.replace(/\s+/g, ' ').trim(),
      url:
        data.content_urls?.desktop?.page ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`,
    };
  } catch {
    return null;
  }
}

async function fetchWikiSummary(
  rawTitle: string,
): Promise<{ title: string; extract: string; url: string } | null> {
  const trimmed = rawTitle.trim();
  if (!trimmed) return null;

  // Build candidate page titles handling Western vs. East/Southeast Asian surname-first order
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const candidates: string[] = [trimmed];
  if (tokens.length >= 2) {
    // e.g. "Zi Yu Low" -> "Low Zi Yu", "Pearly Tan" -> "Tan Pearly"
    const lastFirst = [tokens[tokens.length - 1], ...tokens.slice(0, -1)].join(' ');
    candidates.push(lastFirst);
    if (tokens.length >= 3) {
      // e.g. "Low Zi Yu" -> "Zi Yu Low"
      const firstLast = [...tokens.slice(1), tokens[0]].join(' ');
      candidates.push(firstLast);
    }
  }
  candidates.push(`${trimmed} (badminton)`);

  const uniqueCandidates = [...new Set(candidates)];
  for (const cand of uniqueCandidates) {
    const hit = await fetchWikiSummaryDirect(cand);
    if (hit) return hit;
  }

  // Fallback: Wikipedia search scoped to badminton, verifying token overlap with the player name
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${trimmed} badminton`)}&srlimit=3&format=json`;
    const sRes = await fetch(searchUrl, {
      headers: { 'User-Agent': WIKI_USER_AGENT },
      signal: AbortSignal.timeout(4500),
    });
    if (!sRes.ok) return null;
    const sJson = (await sRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const nameTokens = trimmed
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    for (const item of sJson.query?.search ?? []) {
      const hitTitle = item.title?.trim();
      if (!hitTitle) continue;
      const cleanTitleTokens = hitTitle
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\(.*?\)/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2);

      const overlapCount = nameTokens.filter((t) => cleanTitleTokens.includes(t)).length;
      const minRequired = Math.min(2, nameTokens.length);
      if (overlapCount < minRequired) continue;

      const bio = await fetchWikiSummaryDirect(hitTitle);
      if (bio) return bio;
    }
  } catch {
    // Non-fatal
  }

  return null;
}

function buildExtraPriorTournaments(
  prevActive: PlayerTournamentProgress[],
  expiring: ExpiringResult[],
): ParsedPriorTournament[] {
  const seen = new Set<string>();
  const out: ParsedPriorTournament[] = [];

  for (const r of prevActive) {
    if (r.earnedPoints <= 0) continue;
    const key = `active:${r.tournamentName.toLowerCase()}:${r.earnedPoints}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      tournament: r.tournamentName,
      date: null,
      gradeCode: r.gradeCode,
      level: shortBwfLevelLabel(r.gradeCode, r.tournamentName),
      round: r.roundLabel,
      points: r.earnedPoints,
      url: r.resultUrl,
    });
  }

  for (const r of expiring) {
    if (r.expiringPoints <= 0) continue;
    const key = `exp:${r.tournamentName.toLowerCase()}:${r.expiringPoints}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const gCode = classifyBwfGrade(r.tournamentName);
    out.push({
      tournament: r.tournamentName,
      date: null,
      gradeCode: gCode,
      level: shortBwfLevelLabel(gCode, r.tournamentName),
      round: r.lastYearFinish.replace(/^Defending\s+/i, ''),
      points: r.expiringPoints,
      isExpiring: true,
      url: r.resultUrl,
    });
  }

  return out;
}

async function applyCompletedTournamentsToOfficialPool(params: {
  pool: RankedEntry[];
  discKey: LiveDisciplineCode;
  liveWeek: LiveWeekDataset;
  loadedCompleteCatalog: boolean;
  preloadedFloors?: Map<string, PlayerFloorResult>;
}): Promise<{
  adjustedPool: RankedEntry[];
  adjustedFloors: Map<string, PlayerFloorResult>;
}> {
  const { pool, discKey, liveWeek, loadedCompleteCatalog, preloadedFloors } = params;
  const completedProgress = liveWeek.completedProgressByDiscipline[discKey] ?? [];
  const completedExpiring = liveWeek.completedExpiringByDiscipline[discKey] ?? [];
  const discPrevYearActive = liveWeek.prevYearActiveByDiscipline[discKey] ?? [];

  const adjustedFloors = new Map<string, PlayerFloorResult>();
  if (preloadedFloors) {
    for (const [k, v] of preloadedFloors.entries()) {
      adjustedFloors.set(k, v);
    }
  }

  if (completedProgress.length === 0 && completedExpiring.length === 0) {
    const withOfficialPrev: RankedEntry[] = pool.map((entry) => {
      if (entry.rankChange === 0 && entry.pointsDelta === 0) {
        return { ...entry, previousWeekResult: null };
      }
      return {
        ...entry,
        previousWeekResult: {
          tournamentName: null,
          roundLabel: null,
          earnedPoints: 0,
          expiringPoints: 0,
          rankChange: entry.rankChange,
          pointsDelta: entry.pointsDelta,
        },
      };
    });
    return { adjustedPool: withOfficialPrev, adjustedFloors };
  }

  // Fetch any missing 10th-best floors needed for players impacted by completed tournaments
  const missingRequests: PlayerFloorRequest[] = [];
  for (const entry of pool) {
    if (adjustedFloors.has(entry.id)) continue;
    const hasCompleted = Boolean(matchPlayerRecord(entry.name, completedProgress, entry.countryCode));
    const matchedCompExp = matchAllPlayerRecords(entry.name, completedExpiring, entry.countryCode);
    if (!hasCompleted && matchedCompExp.length === 0) continue;

    const hasExtranetFloor = Boolean(
      getExtranetPlayerFloor(discKey, entry.name, entry.countryCode),
    );
    const hasChromiumRawRow =
      isChromiumClientRuntime() &&
      Boolean(getCachedExtranetPlayerData(discKey, entry.name, entry.countryCode));
    const isUnderTen = entry.tournamentsCount !== undefined && entry.tournamentsCount < 10;
    if (!hasExtranetFloor && !hasChromiumRawRow && (!entry.profileSlug || isUnderTen)) {
      continue;
    }

    const matchedPrevActive = matchAllPlayerRecords(
      entry.name,
      discPrevYearActive,
      entry.countryCode,
    );
    const extraPriorTournaments = buildExtraPriorTournaments(matchedPrevActive, matchedCompExp);
    const extraPriorScores = extraPriorTournaments.map((t) => t.points);

    missingRequests.push({
      entryId: entry.id,
      name: entry.name,
      countryCode: entry.countryCode,
      profileSlug: entry.profileSlug,
      discipline: discKey,
      officialPoints: entry.points,
      tournamentsCount: entry.tournamentsCount,
      extraPriorScores,
      extraPriorTournaments,
    });
  }

  if (missingRequests.length > 0) {
    const fetched = await fetchPlayersTenthBestFloors(
      missingRequests,
      liveWeek.completedWeekStart,
    );
    for (const [k, v] of fetched.entries()) {
      adjustedFloors.set(k, v);
    }
  }

  let anyPointsChanged = false;
  const rawRankById = new Map<string, number>();
  const rawPointsById = new Map<string, number>();
  const compMetaById = new Map<
    string,
    {
      tournamentName: string | null;
      roundLabel: string | null;
      earnedPoints: number;
      expiringPoints: number;
      resultUrl?: string;
    }
  >();

  const updatedEntries: RankedEntry[] = pool.map((entry) => {
    rawRankById.set(entry.id, entry.rank);
    rawPointsById.set(entry.id, entry.points);
    const rawFloor =
      adjustedFloors.get(entry.id) ??
      getExtranetPlayerFloor(discKey, entry.name, entry.countryCode) ??
      null;
    const matchedCompProg = matchAllPlayerRecords(entry.name, completedProgress, entry.countryCode);
    const matchedCompExp = matchAllPlayerRecords(entry.name, completedExpiring, entry.countryCode);

    if (matchedCompProg.length === 0 && matchedCompExp.length === 0) {
      return entry;
    }

    const compProj = computeLiveProjectionForEntry(
      {
        id: entry.id,
        rank: entry.rank,
        name: entry.name,
        countryCode: entry.countryCode,
        points: entry.points,
        tournamentsCount: entry.tournamentsCount,
        exactTenthBest: rawFloor ? rawFloor.tenthBestFloor : null,
        exactEleventhBest: rawFloor ? rawFloor.eleventhBestFloor : null,
        floorData: rawFloor,
        weekStart: liveWeek.completedWeekStart,
        activeTournamentNames: liveWeek.completedTournaments.map((t) => t.name),
      },
      completedProgress,
      completedExpiring,
    );

    const bestProg =
      matchedCompProg.length > 0
        ? [...matchedCompProg].sort((a, b) => b.earnedPoints - a.earnedPoints)[0]
        : null;
    const bestExp =
      matchedCompExp.length > 0
        ? [...matchedCompExp].sort((a, b) => b.expiringPoints - a.expiringPoints)[0]
        : null;

    compMetaById.set(entry.id, {
      tournamentName: bestProg?.tournamentName ?? bestExp?.tournamentName ?? null,
      roundLabel: bestProg?.roundLabel ?? bestExp?.lastYearFinish ?? null,
      earnedPoints: bestProg?.earnedPoints ?? 0,
      expiringPoints: compProj.expiringPoints,
      resultUrl: bestProg?.resultUrl ?? bestExp?.resultUrl,
    });

    const updatedTournamentsCount =
      entry.tournamentsCount !== undefined
        ? Math.max(
            0,
            entry.tournamentsCount +
              matchedCompProg.filter((p) => p.earnedPoints > 0).length -
              (compProj.expiringPoints > 0 ? 1 : 0),
          )
        : undefined;

    if (rawFloor) {
      const nextFloor = applyCompletedToFloorData(
        rawFloor,
        compProj,
        matchedCompProg,
        matchedCompExp,
        liveWeek.window.weekEnd,
        updatedTournamentsCount,
      );
      if (nextFloor) {
        adjustedFloors.set(entry.id, nextFloor);
      }
    }

    if (compProj.projectedPoints !== entry.points) {
      anyPointsChanged = true;
    }

    const playedCompletedCount = matchedCompProg.filter((p) => p.earnedPoints > 0).length;
    const expiredCount = compProj.expiringPoints > 0 ? 1 : 0;
    const nextTournamentsCount =
      entry.tournamentsCount !== undefined
        ? Math.max(0, entry.tournamentsCount + playedCompletedCount - expiredCount)
        : undefined;

    return {
      ...entry,
      points: compProj.projectedPoints,
      pointsDelta: compProj.projectedDelta,
      ...(nextTournamentsCount !== undefined ? { tournamentsCount: nextTournamentsCount } : {}),
    };
  });

  if (!anyPointsChanged) {
    const withPrev: RankedEntry[] = updatedEntries.map((entry) => {
      const meta = compMetaById.get(entry.id) ?? null;
      const hasPrev = Boolean(meta) || entry.rankChange !== 0 || entry.pointsDelta !== 0;
      return {
        ...entry,
        previousWeekResult: hasPrev
          ? {
              tournamentName: meta?.tournamentName ?? null,
              roundLabel: meta?.roundLabel ?? null,
              earnedPoints: meta?.earnedPoints ?? 0,
              expiringPoints: meta?.expiringPoints ?? 0,
              rankChange: entry.rankChange,
              pointsDelta: entry.pointsDelta,
              resultUrl: meta?.resultUrl,
            }
          : null,
      };
    });
    return { adjustedPool: withPrev, adjustedFloors };
  }

  let contiguousEndRank = Number.POSITIVE_INFINITY;
  let contiguousMinPoints = 0;
  if (!loadedCompleteCatalog && updatedEntries.length > 0) {
    const byRaw = [...updatedEntries].sort(
      (a, b) => (rawRankById.get(a.id) ?? a.rank) - (rawRankById.get(b.id) ?? b.rank),
    );
    let lastRank = 0;
    let minPts = Number.POSITIVE_INFINITY;
    for (const item of byRaw) {
      const rRank = rawRankById.get(item.id) ?? item.rank;
      if (lastRank > 0 && rRank - lastRank > 50) {
        contiguousEndRank = lastRank;
        contiguousMinPoints = Number.isFinite(minPts) ? minPts : 0;
        break;
      }
      lastRank = rRank;
      if (item.points < minPts) minPts = item.points;
    }
  }

  updatedEntries.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return (rawRankById.get(a.id) ?? a.rank) - (rawRankById.get(b.id) ?? b.rank);
  });

  let prevRank = 1;
  let prevPoints = -1;
  const reranked: RankedEntry[] = updatedEntries.map((entry, idx) => {
    const rawRank = rawRankById.get(entry.id) ?? entry.rank;
    const rawPoints = rawPointsById.get(entry.id) ?? entry.points;
    const isBelowPartialGap =
      !loadedCompleteCatalog && rawRank > contiguousEndRank && entry.points < contiguousMinPoints;

    let newRank: number;
    if (isBelowPartialGap) {
      newRank = rawRank;
    } else if (idx > 0 && entry.points === prevPoints) {
      newRank = prevRank;
    } else {
      newRank = idx + 1;
    }

    if (!isBelowPartialGap) {
      prevRank = newRank;
      prevPoints = entry.points;
    }

    const officialRankChange = rawRank - newRank;
    const officialPointsDelta = entry.points - rawPoints;
    const meta = compMetaById.get(entry.id) ?? null;
    const hasPrev = Boolean(meta) || officialRankChange !== 0 || officialPointsDelta !== 0;

    return {
      ...entry,
      rank: newRank,
      previousRank: rawRank,
      rankChange: officialRankChange,
      pointsDelta: officialPointsDelta,
      previousWeekResult: hasPrev
        ? {
            tournamentName: meta?.tournamentName ?? null,
            roundLabel: meta?.roundLabel ?? null,
            earnedPoints: meta?.earnedPoints ?? 0,
            expiringPoints: meta?.expiringPoints ?? 0,
            rankChange: officialRankChange,
            pointsDelta: officialPointsDelta,
            resultUrl: meta?.resultUrl,
          }
        : null,
    };
  });

  return { adjustedPool: reranked, adjustedFloors };
}

export function handleCurrentWeekTournaments(
  query: Record<string, unknown> = {},
): Promise<ApiResult> {
  const req = { query };
  return runWithResponder(async (res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const dataset = await loadLiveWeekDataset(forceRefresh);

      const specMeta = getBwfSpecMeta(dataset.liveWindow.weekStart);

      res.json({
        weekStart: dataset.liveWindow.weekStart,
        weekEnd: dataset.liveWindow.weekEnd,
        todayIso: dataset.liveWindow.todayIso,
        year: dataset.liveWindow.year,
        weekDisplay: dataset.liveWindow.weekDisplay,
        bwfCalendarUrl: dataset.liveWindow.bwfCalendarUrl,
        specUrl: specMeta.specUrl,
        specVersion: specMeta.specVersion,
        tournaments: dataset.tournaments,
        totalMatchesProcessed: dataset.totalMatchesProcessed,
        bwfDirectReachable: dataset.bwfDirectReachable,
        dataSourceNote: dataset.dataSourceNote,
        pointsTable: getBwfPointsTableRows(dataset.liveWindow.weekStart),
        pointsTable2026: getBwfPointsTableRows(2026),
        pointsTable2027: getBwfPointsTableRows(2027),
        fetchedAt: dataset.fetchedAt,
        extranetSyncStatus: getExtranetLiveSyncStatus(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load current-week BWF tournaments.';
      res.status(502).json({ error: message, code: 'TOURNAMENTS_ERROR' });
    }
  });
}

export function handleRankings(
  query: Record<string, unknown> = {},
): Promise<ApiResult> {
  const req = { query };
  return runWithResponder(async (res) => {
    try {
      const discipline = String(req.query.discipline ?? 'MS').toUpperCase();
      const mode = String(req.query.mode ?? 'live').toLowerCase();
      const forceRefresh = req.query.refresh === 'true';
      const onlyActive = req.query.onlyActive === 'true';
      const pageParam = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
      const rawPageSize = Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25;
      const pageSize = Math.min(100, Math.max(10, rawPageSize));
      const search = String(req.query.search ?? '').trim().toLowerCase();
      const country = String(req.query.country ?? 'ALL').trim().toUpperCase();
      const sortBy = String(req.query.sortBy ?? 'rank');
      const sortDir = String(req.query.sortDir ?? 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';

      if (!VALID_DISCIPLINES.has(discipline)) {
        res.status(400).json({ error: 'Invalid discipline. Expected MS, WS, MD, WD, or XD.' });
        return;
      }
      if (!VALID_MODES.has(mode)) {
        res.status(400).json({ error: 'Invalid mode. Expected live, world, or race.' });
        return;
      }

      if (forceRefresh) {
        badmintonPeopleCache = null;
      }

      // LIVE CALCULATED RANKING MODE (BWF Section 5.3.3.1 — 26 April 2026 V6.0)
      if (mode === 'live') {
        const discKey = discipline as LiveDisciplineCode;
        const [liveWeek, extranetRankings, bpSnapshot, wikiMap, raceMap, bucket0Result] =
          await Promise.all([
            loadLiveWeekDataset(forceRefresh),
            loadExtranetRankings(discipline, forceRefresh),
            loadBadmintonPeopleRankings(forceRefresh),
            loadWikiWorldMeta(false),
            loadRaceSnapshot(false),
            fetchBadonaviBucket(discipline, 0, forceRefresh).catch(() => null),
          ]);

        const extranetEntries = extranetRankings?.entries ?? [];
        const bpEntries = bpSnapshot?.byDiscipline[discipline] ?? [];
        const wikiEntries = wikiMap[discipline]?.entries ?? [];
        const raceEntries = raceMap[discipline] ?? [];
        const discProgress = liveWeek.progressByDiscipline[discKey] ?? [];
        const discExpiring = liveWeek.expiringByDiscipline[discKey] ?? [];
        const discPrevYearActive = liveWeek.prevYearActiveByDiscipline[discKey] ?? [];

        let basePool: RankedEntry[] = [];
        let maxOffset = 0;
        let badonaviMultiPageHealthy = false;
        let badonaviComplete = false;
        const badonaviAllowed = Date.now() >= badonaviCooldownUntil;

        const extranetComplete = Boolean(
          extranetRankings &&
            extranetEntries.length >= 500 &&
            extranetEntries.length >= Math.min(extranetRankings.totalCount, 3000) - 25,
        );

        if (extranetEntries.length > 0 || bpEntries.length > 0) {
          // Primary reliable baseline: Official BWF Extranet (Top 500 -> full 2,200+ via Stage 2 sync)
          // merged with BadmintonPeople Top 100 profile slugs.
          basePool = mergeExtranetAndPrimaryEntries(
            discipline,
            bpEntries,
            extranetEntries,
            wikiEntries,
            raceEntries,
          );

          // If Badonavi is reachable, gently attach weekly pointsDelta (and extend to Top 250 only if Extranet hasn't synced yet).
          // Avoid firing dozens of concurrent requests to Badonavi so it is never rate-limited.
          if (badonaviAllowed && bucket0Result && bucket0Result.entries.length > 0) {
            maxOffset = bucket0Result.maxOffset;
            let allBadonavi: RankedEntry[] = bucket0Result.entries;
            if (extranetEntries.length < 250) {
              const catalog = await loadGentleBadonaviBaseBuckets(
                discipline,
                bucket0Result,
                forceRefresh,
                5,
              );
              badonaviMultiPageHealthy = catalog.multiPageHealthy;
              badonaviComplete = catalog.completeCatalog;
              allBadonavi = catalog.entries;
            } else {
              badonaviMultiPageHealthy = true;
            }

            const badonaviIndex = buildEntryLookupIndex(allBadonavi);
            basePool = basePool.map((e) => {
              const bm = badonaviIndex.find(e.name, e.countryCode);
              return bm ? { ...e, pointsDelta: bm.pointsDelta } : e;
            });

            if (extranetEntries.length < 250) {
              const existingIndex = buildEntryLookupIndex(basePool);
              const seenExtraKeys = new Set<string>();
              const beyondRaw: RankedEntry[] = [];
              for (const e of allBadonavi) {
                if (e.points <= 0 && !matchPlayerRecord(e.name, discProgress, e.countryCode)) continue;
                if (existingIndex.find(e.name, e.countryCode)) continue;
                if (
                  e.points > 0 &&
                  basePool.some((b) => {
                    if (b.rank !== e.rank || b.points !== e.points || b.countryCode !== e.countryCode) {
                      return false;
                    }
                    const bToks = b.name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 3);
                    const eToks = e.name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 3);
                    return bToks.some((t) => eToks.includes(t));
                  })
                ) {
                  continue;
                }
                const dedupKey = entryIdentityKey(e.name, e.countryCode);
                if (seenExtraKeys.has(dedupKey)) continue;
                seenExtraKeys.add(dedupKey);
                beyondRaw.push(e);
              }
              if (beyondRaw.length > 0) {
                basePool.push(...enrichEntriesWithMetadata(beyondRaw, wikiEntries, raceEntries));
              }
            }
          }
        } else if (badonaviAllowed && bucket0Result && bucket0Result.entries.length > 0) {
          maxOffset = bucket0Result.maxOffset;
          const catalog = await loadGentleBadonaviBaseBuckets(
            discipline,
            bucket0Result,
            forceRefresh,
            5,
          );
          badonaviMultiPageHealthy = catalog.multiPageHealthy;
          badonaviComplete = catalog.completeCatalog;

          const seenKeys = new Set<string>();
          const dedupedRaw: RankedEntry[] = [];
          for (const e of catalog.entries) {
            if (e.points <= 0 && !matchPlayerRecord(e.name, discProgress, e.countryCode)) continue;
            const dedupKey = entryIdentityKey(e.name, e.countryCode);
            if (seenKeys.has(dedupKey)) continue;
            seenKeys.add(dedupKey);
            dedupedRaw.push(e);
          }
          basePool = enrichEntriesWithMetadata(dedupedRaw, wikiEntries, raceEntries);
        } else {
          // Last-resort official Top-20 Wikipedia baseline (never fabricate 0-point entries)
          basePool = enrichEntriesWithMetadata(wikiEntries, wikiEntries, raceEntries);
        }

        const loadedCompleteCatalog = extranetComplete || badonaviComplete;

        const bucket0 = bucket0Result ?? {
          discipline,
          bucketIndex: 0,
          entries: basePool,
          maxOffset,
          weekLabel:
            extranetRankings?.weekLabel ??
            bpSnapshot?.weekLabel ??
            wikiMap[discipline]?.weekLabel ??
            'Official BWF World Rankings',
          fetchedAt:
            extranetRankings?.fetchedAt ?? bpSnapshot?.fetchedAt ?? new Date().toISOString(),
        };

        // Resolve exact 52-week 10th-best & 11th-best tournament floors (BWF Clause 2.2, 5.1 & 5.2)
        // for players impacted by either completed tournaments (folded into Official) or ongoing live tournaments.
        const discCompletedProgress = liveWeek.completedProgressByDiscipline[discKey] ?? [];
        const discCompletedExpiring = liveWeek.completedExpiringByDiscipline[discKey] ?? [];
        const floorRequests: PlayerFloorRequest[] = [];
        for (const entry of basePool) {
          const hasOngoing = Boolean(matchPlayerRecord(entry.name, discProgress, entry.countryCode));
          const hasCompleted = Boolean(
            matchPlayerRecord(entry.name, discCompletedProgress, entry.countryCode),
          );
          const matchedLiveExp = matchAllPlayerRecords(entry.name, discExpiring, entry.countryCode);
          const matchedCompExp = matchAllPlayerRecords(
            entry.name,
            discCompletedExpiring,
            entry.countryCode,
          );
          if (!hasOngoing && !hasCompleted && matchedLiveExp.length === 0 && matchedCompExp.length === 0) {
            continue;
          }

          // Players with < 10 counted tournaments can still have 52-week expiring tournaments (Clause 2.2),
          // so never skip them when official BWF Extranet breakdown data is cached or directly fetchable.
          const hasExtranetFloor = Boolean(
            getExtranetPlayerFloor(discKey, entry.name, entry.countryCode),
          );
          const hasChromiumRawRow =
            isChromiumClientRuntime() &&
            Boolean(getCachedExtranetPlayerData(discKey, entry.name, entry.countryCode));
          const isUnderTen = entry.tournamentsCount !== undefined && entry.tournamentsCount < 10;
          if (!hasExtranetFloor && !hasChromiumRawRow && (!entry.profileSlug || isUnderTen)) {
            continue;
          }

          const matchedPrevActive = matchAllPlayerRecords(
            entry.name,
            discPrevYearActive,
            entry.countryCode,
          );
          const extraPriorTournaments = buildExtraPriorTournaments(matchedPrevActive, [
            ...matchedCompExp,
            ...matchedLiveExp,
          ]);
          const extraPriorScores = extraPriorTournaments.map((t) => t.points);

          floorRequests.push({
            entryId: entry.id,
            name: entry.name,
            countryCode: entry.countryCode,
            profileSlug: entry.profileSlug,
            discipline: discKey,
            officialPoints: entry.points,
            tournamentsCount: entry.tournamentsCount,
            extraPriorScores,
            extraPriorTournaments,
          });
        }

        const exactFloors =
          floorRequests.length > 0
            ? await fetchPlayersTenthBestFloors(floorRequests, liveWeek.completedWeekStart)
            : new Map<string, PlayerFloorResult>();

        // 1. Fold any completed tournaments into the Official baseline first (so completed tournaments
        //    belong to Official rankings rather than Live).
        const { adjustedPool: officialBaselinePool, adjustedFloors } =
          await applyCompletedTournamentsToOfficialPool({
            pool: basePool,
            discKey,
            liveWeek,
            loadedCompleteCatalog,
            preloadedFloors: exactFloors,
          });

        // 2. Apply BWF Section 5.3.3.1 V6.0 live points projection ONLY for ongoing tournaments
        const activeLiveTournamentNames = liveWeek.tournaments
          .filter((t) => t.status !== 'Upcoming')
          .map((t) => t.name);
        const projectedPool: RankedEntry[] = officialBaselinePool.map((entry) => {
          const floorData =
            adjustedFloors.get(entry.id) ??
            getExtranetPlayerFloor(discKey, entry.name, entry.countryCode) ??
            null;
          const proj = computeLiveProjectionForEntry(
            {
              id: entry.id,
              rank: entry.rank,
              name: entry.name,
              countryCode: entry.countryCode,
              points: entry.points,
              tournamentsCount: entry.tournamentsCount,
              exactTenthBest: floorData ? floorData.tenthBestFloor : null,
              exactEleventhBest: floorData ? floorData.eleventhBestFloor : null,
              floorData,
              weekStart: liveWeek.liveWindow.weekStart,
              activeTournamentNames: activeLiveTournamentNames,
            },
            discProgress,
            discExpiring,
          );

          return {
            ...entry,
            officialRank: proj.officialRank,
            officialPoints: proj.officialPoints,
            points: proj.projectedPoints,
            pointsDelta: proj.projectedDelta,
            earnedThisWeek: proj.earnedThisWeek,
            expiringPoints: proj.expiringPoints,
            projectedDelta: proj.projectedDelta,
            nextPoints: proj.nextPoints,
            maxPoints: proj.maxPoints,
            liveActivity: proj.liveActivity,
          };
        });

        // If we do not have the full ranking catalog (e.g. Badonavi temporarily offline),
        // track the contiguous official rank prefix so sparse search-merged entries below the gap
        // aren't falsely assigned liveRank = 501 when their live points remain below the gap.
        let contiguousEndRank = Number.POSITIVE_INFINITY;
        let contiguousMinPoints = 0;
        if (!loadedCompleteCatalog && projectedPool.length > 0) {
          const byOfficial = [...projectedPool].sort(
            (a, b) => (a.officialRank ?? a.rank) - (b.officialRank ?? b.rank),
          );
          let lastRank = 0;
          let minPts = Number.POSITIVE_INFINITY;
          for (const item of byOfficial) {
            const offRank = item.officialRank ?? item.rank;
            if (lastRank > 0 && offRank - lastRank > 50) {
              contiguousEndRank = lastRank;
              contiguousMinPoints = Number.isFinite(minPts) ? minPts : 0;
              break;
            }
            lastRank = offRank;
            if (item.points < minPts) minPts = item.points;
          }
        }

        // Re-rank by projected points descending (Clause 6.1 & 6.2 tie-breaker: preserve official rank)
        projectedPool.sort((a, b) => {
          if (b.points !== a.points) return b.points - a.points;
          return (a.officialRank ?? a.rank) - (b.officialRank ?? b.rank);
        });

        let prevLiveRank = 1;
        let prevPoints = -1;
        const rerankedPool: RankedEntry[] = projectedPool.map((entry, idx) => {
          const offRank = entry.officialRank ?? entry.rank;
          const isBelowPartialGap =
            !loadedCompleteCatalog &&
            offRank > contiguousEndRank &&
            entry.points < contiguousMinPoints;

          let liveRank: number;
          if (isBelowPartialGap) {
            liveRank = offRank;
          } else if (idx > 0 && entry.points === prevPoints) {
            liveRank = prevLiveRank;
          } else {
            liveRank = idx + 1;
          }

          if (!isBelowPartialGap) {
            prevLiveRank = liveRank;
            prevPoints = entry.points;
          }

          return {
            ...entry,
            rank: liveRank,
            previousRank: offRank,
            rankChange: offRank - liveRank,
          };
        });

        const activePlayersCount = rerankedPool.filter(
          (e) => Boolean(e.liveActivity) || (e.earnedThisWeek ?? 0) > 0 || (e.expiringPoints ?? 0) > 0,
        ).length;

        const hasBadonaviCatalog = Boolean(
          badonaviMultiPageHealthy && bucket0Result && bucket0Result.entries.length > 0,
        );
        const estimatedTotal = loadedCompleteCatalog
          ? rerankedPool.length
          : hasBadonaviCatalog
            ? (exactTotalByDiscipline.get(discipline) ??
              Math.max(bucket0.maxOffset + BUCKET_SIZE, rerankedPool.length))
            : rerankedPool.length;

        const isDefaultLiveOrder =
          sortBy === 'rank' && sortDir === 'asc' && !search && country === 'ALL' && !onlyActive;

        let pageEntries: RankedEntry[] = [];
        let totalCount = estimatedTotal;
        let totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
        let safePage = Math.min(pageParam, totalPages);
        let searchScopeCount: number | null = null;

        if (isDefaultLiveOrder) {
          const startIdx = (safePage - 1) * pageSize;
          const endIdx = startIdx + pageSize;

          if (endIdx <= rerankedPool.length || !hasBadonaviCatalog || loadedCompleteCatalog) {
            pageEntries = rerankedPool.slice(startIdx, endIdx);
          } else {
            // Fallback when partial Badonavi catalog failed: fetch deeper buckets and avoid duplicates
            const firstBucket = Math.floor(startIdx / BUCKET_SIZE);
            const lastBucket = Math.floor((endIdx - 1) / BUCKET_SIZE);
            const bucketsToFetch: number[] = [];
            for (let b = firstBucket; b <= lastBucket; b++) {
              if (b * BUCKET_SIZE <= bucket0.maxOffset) bucketsToFetch.push(b);
            }
            const fetchedBuckets = await Promise.all(
              bucketsToFetch.map((b) =>
                b === 0
                  ? Promise.resolve(bucket0)
                  : fetchBadonaviBucket(discipline, b, forceRefresh).catch(() => null),
              ),
            );
            const validBuckets = fetchedBuckets.filter(
              (b): b is BadonaviBucket => Boolean(b && b.entries.length > 0),
            );

            if (validBuckets.length === 0) {
              // Badonavi failed on deeper bucket: enter cooldown and gracefully clamp to available pool
              badonaviCooldownUntil = Date.now() + 5 * 60 * 1000;
              totalCount = rerankedPool.length;
              totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
              safePage = Math.min(pageParam, totalPages);
              const clampedStart = (safePage - 1) * pageSize;
              pageEntries = rerankedPool.slice(clampedStart, clampedStart + pageSize);
            } else {
              totalCount =
                exactTotalByDiscipline.get(discipline) ??
                Math.max(bucket0.maxOffset + BUCKET_SIZE, rerankedPool.length);
              totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
              safePage = Math.min(pageParam, totalPages);

              const rerankedIndex = buildEntryLookupIndex(rerankedPool);
              const poolFloorPoints =
                rerankedPool.length > 0 ? rerankedPool[rerankedPool.length - 1].points : 0;
              const combined: RankedEntry[] = [];
              for (const b of validBuckets) {
                const enriched = enrichEntriesWithMetadata(b.entries, wikiEntries, raceEntries);
                for (const entry of enriched) {
                  if (rerankedIndex.find(entry.name)) continue;
                  const proj = computeLiveProjectionForEntry(
                    {
                      id: entry.id,
                      rank: entry.rank,
                      name: entry.name,
                      countryCode: entry.countryCode,
                      points: entry.points,
                      weekStart: liveWeek.liveWindow.weekStart,
                      activeTournamentNames: activeLiveTournamentNames,
                    },
                    discProgress,
                    discExpiring,
                  );
                  let computedRank = entry.rank;
                  let computedChange = 0;
                  if (proj.projectedPoints > poolFloorPoints && rerankedPool.length > 0) {
                    const higherCount = rerankedPool.filter(
                      (r) => r.points > proj.projectedPoints,
                    ).length;
                    computedRank = higherCount + 1;
                    computedChange = entry.rank - computedRank;
                  }
                  combined.push({
                    ...entry,
                    rank: computedRank,
                    officialRank: proj.officialRank,
                    officialPoints: proj.officialPoints,
                    points: proj.projectedPoints,
                    pointsDelta: proj.projectedDelta,
                    earnedThisWeek: proj.earnedThisWeek,
                    expiringPoints: proj.expiringPoints,
                    projectedDelta: proj.projectedDelta,
                    nextPoints: proj.nextPoints,
                    maxPoints: proj.maxPoints,
                    liveActivity: proj.liveActivity,
                    previousRank: entry.rank,
                    rankChange: computedChange,
                  });
                }
              }
              const bucketBaseOffset = firstBucket * BUCKET_SIZE;
              const localStart = Math.max(0, (safePage - 1) * pageSize - bucketBaseOffset);
              pageEntries = combined.slice(localStart, localStart + pageSize);
            }
          }
        } else {
          searchScopeCount = rerankedPool.length;
          const includeCompleted = req.query.includeCompleted === 'true';
          const filtered = rerankedPool.filter((entry) => {
            if (
              onlyActive &&
              !entry.liveActivity &&
              !(includeCompleted && Boolean(entry.previousWeekResult?.tournamentName))
            ) {
              return false;
            }
            if (country !== 'ALL' && entry.countryCode !== country) return false;
            if (!search) return true;
            return (
              entry.name.toLowerCase().includes(search) ||
              entry.countryCode.toLowerCase().includes(search) ||
              entry.countryName.toLowerCase().includes(search) ||
              (entry.liveActivity?.tournamentName.toLowerCase().includes(search) ?? false) ||
              (entry.previousWeekResult?.tournamentName?.toLowerCase().includes(search) ?? false) ||
              String(entry.rank) === search
            );
          });

          const sorted = sortEntries(filtered, sortBy, sortDir);
          totalCount = sorted.length;
          totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
          safePage = Math.min(pageParam, totalPages);
          const startIdx = (safePage - 1) * pageSize;
          pageEntries = sorted.slice(startIdx, startIdx + pageSize);
        }

        const top50 = rerankedPool.slice(0, 50);
        const summary = buildSummary(top50, totalCount);
        const liveBiggestClimber = rerankedPool.reduce<RankedEntry | null>((best, curr) => {
          if (curr.rankChange <= 0) return best;
          if (!best || curr.rankChange > best.rankChange) return curr;
          return best;
        }, null);
        if (liveBiggestClimber) {
          summary.biggestClimber = liveBiggestClimber;
        }

        const availableCountries = buildCountryFacets(rerankedPool);
        const includeTopEntries = req.query.includeTop !== 'false';
        const extranetCachedRec = extranetRankingsCache.get(discipline);
        const livePageEntries = pageEntries.map((entry) => ({
          ...entry,
          hasExactBreakdown:
            getExtranetPlayerFloor(
              discipline as LiveDisciplineCode,
              entry.name,
              entry.countryCode,
            ) !== null,
        }));

        res.json({
          discipline,
          mode: 'live',
          weekLabel: `Live Calculated · ${liveWeek.liveWindow.weekDisplay}`,
          asOfDate: liveWeek.liveWindow.todayIso,
          fetchedAt: liveWeek.fetchedAt,
          cached: !forceRefresh,
          page: safePage,
          pageSize,
          totalCount,
          totalPages,
          searchScopeCount,
          entries: livePageEntries,
          summary,
          availableCountries,
          topEntries: includeTopEntries ? top50 : [],
          extranetSyncStatus: {
            rankingsFresh: Boolean(extranetCachedRec && extranetCachedRec.expiresAt > Date.now()),
            rankingsCount: extranetEntries.length,
            rankingsComplete: extranetComplete,
            rankingsExpiresAt: extranetCachedRec?.expiresAt ?? null,
          },
          liveMeta: {
            weekStart: liveWeek.liveWindow.weekStart,
            weekEnd: liveWeek.liveWindow.weekEnd,
            weekDisplay: liveWeek.liveWindow.weekDisplay,
            activeTournamentsCount: liveWeek.tournaments.filter(
              (t) => t.status === 'In Progress' || t.status === 'Finals Day',
            ).length,
            activePlayersCount,
            totalMatchesProcessed: liveWeek.totalMatchesProcessed,
            specVersion: getBwfSpecMeta(liveWeek.liveWindow.weekStart).specVersion,
            specUrl: getBwfSpecMeta(liveWeek.liveWindow.weekStart).specUrl,
            bwfCalendarUrl: liveWeek.liveWindow.bwfCalendarUrl,
          },
          sources: [
            {
              title: `BWF ${Math.max(2027, liveWeek.liveWindow.year)} Tournament Calendar`,
              uri: `https://corporate.bwfbadminton.com/events/calendar/${Math.max(2027, liveWeek.liveWindow.year)}/remaining/0/-1/`,
            },
            ...(extranetEntries.length > 0
              ? [
                  {
                    title: 'BWF Official World Rankings (Extranet)',
                    uri: 'https://bwfbadminton.com/rankings/?id=2',
                  },
                ]
              : []),
            {
              title: 'BWF World Rankings & Live Match Results',
              uri: 'https://www.badmintonpeople.com/world-rankings/',
            },
          ],
        });
        return;
      }

      // RACE MODE
      if (mode === 'race') {
        const [raceMap, wikiMap, bpSnapshot, bucket0] = await Promise.all([
          loadRaceSnapshot(forceRefresh),
          loadWikiWorldMeta(false),
          loadBadmintonPeopleRankings(false),
          fetchBadonaviBucket(discipline, 0, false).catch(() => null),
        ]);

        const baseRace = raceMap[discipline] ?? [];
        const worldRef =
          bpSnapshot?.byDiscipline[discipline] ??
          bucket0?.entries ??
          wikiMap[discipline]?.entries ??
          [];
        const enriched = baseRace.map((re) => {
          const matchedWorld = findMatchingEntry(re.name, worldRef);
          const matchedWiki = findMatchingEntry(re.name, wikiMap[discipline]?.entries ?? []);
          return {
            ...re,
            points: matchedWorld?.points ?? re.points,
            pointsDelta: matchedWorld?.pointsDelta ?? 0,
            peakRank: matchedWiki?.peakRank ?? null,
            peakDate: matchedWiki?.peakDate ?? null,
            atCareerHigh: matchedWiki?.atCareerHigh ?? false,
          };
        });

        const availableCountries = buildCountryFacets(enriched);
        const summary = buildSummary(enriched, enriched.length);

        const filtered = enriched.filter((entry) => {
          if (country !== 'ALL' && entry.countryCode !== country) return false;
          if (!search) return true;
          return (
            entry.name.toLowerCase().includes(search) ||
            entry.countryCode.toLowerCase().includes(search) ||
            entry.countryName.toLowerCase().includes(search) ||
            String(entry.rank) === search
          );
        });

        const sorted = sortEntries(filtered, sortBy, sortDir);
        const totalCount = sorted.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
        const safePage = Math.min(pageParam, totalPages);
        const startIdx = (safePage - 1) * pageSize;

        res.json({
          discipline,
          mode: 'race',
          weekLabel: '2026 BWF World Tour Finals Race',
          asOfDate: new Date().toISOString().slice(0, 10),
          fetchedAt: new Date().toISOString(),
          cached: !forceRefresh,
          page: safePage,
          pageSize,
          totalCount,
          totalPages,
          searchScopeCount: null,
          entries: sorted.slice(startIdx, startIdx + pageSize),
          summary,
          availableCountries,
          topEntries: enriched,
          sources: [
            {
              title: 'BWF World Tour Rankings',
              uri: 'https://bwfworldtour.bwfbadminton.com/rankings/',
            },
            {
              title: '2026 BWF World Tour Finals Standings',
              uri: 'https://en.wikipedia.org/wiki/2026_BWF_World_Tour_Finals#Eligible_players',
            },
          ],
        });
        return;
      }

      // WORLD RANKINGS MODE (Official BWF Extranet Top 500+ merged with BadmintonPeople Top 100 + Badonavi when reachable)
      const [extranetRankings, bpSnapshot, wikiMap, raceMap, bucket0Result, liveWeek] =
        await Promise.all([
          loadExtranetRankings(discipline, forceRefresh),
          loadBadmintonPeopleRankings(forceRefresh),
          loadWikiWorldMeta(false),
          loadRaceSnapshot(false),
          fetchBadonaviBucket(discipline, 0, forceRefresh).catch(() => null),
          loadLiveWeekDataset(forceRefresh).catch(() => null),
        ]);

      const extranetEntries = extranetRankings?.entries ?? [];
      const bpEntries = bpSnapshot?.byDiscipline[discipline] ?? [];
      const wikiEntries = wikiMap[discipline]?.entries ?? [];
      const raceEntries = raceMap[discipline] ?? [];

      const hasBadonavi = Boolean(
        Date.now() >= badonaviCooldownUntil && bucket0Result && bucket0Result.entries.length > 0,
      );
      const rawPrimaryTopList =
        extranetEntries.length > 0 || bpEntries.length > 0
          ? mergeExtranetAndPrimaryEntries(
              discipline,
              bpEntries,
              extranetEntries,
              wikiEntries,
              raceEntries,
            )
          : hasBadonavi && bucket0Result
            ? enrichEntriesWithMetadata(bucket0Result.entries, wikiEntries, raceEntries)
            : enrichEntriesWithMetadata(wikiEntries, wikiEntries, raceEntries);

      // Fold any completed tournaments into the Official World Ranking baseline so completed
      // tournaments are reflected in Official rankings rather than Live.
      const extranetCompleteWorld = Boolean(
        extranetRankings &&
          extranetEntries.length >= 500 &&
          extranetEntries.length >= Math.min(extranetRankings.totalCount, 3000) - 25,
      );
      const primaryTopList = liveWeek
        ? (
            await applyCompletedTournamentsToOfficialPool({
              pool: rawPrimaryTopList,
              discKey: discipline as LiveDisciplineCode,
              liveWeek,
              loadedCompleteCatalog: extranetCompleteWorld,
            })
          ).adjustedPool
        : rawPrimaryTopList;

      const bucket0: BadonaviBucket =
        hasBadonavi && bucket0Result
          ? bucket0Result
          : {
              discipline,
              bucketIndex: 0,
              entries: primaryTopList,
              maxOffset: 0,
              weekLabel:
                extranetRankings?.weekLabel ??
                bpSnapshot?.weekLabel ??
                wikiMap[discipline]?.weekLabel ??
                'Official BWF World Rankings',
              fetchedAt:
                extranetRankings?.fetchedAt ?? bpSnapshot?.fetchedAt ?? new Date().toISOString(),
            };

      const estimatedTotal = hasBadonavi
        ? (exactTotalByDiscipline.get(discipline) ??
          Math.max(bucket0.maxOffset + BUCKET_SIZE, primaryTopList.length))
        : primaryTopList.length;

      const isDefaultRankOrder = sortBy === 'rank' && sortDir === 'asc' && !search && country === 'ALL';

      let pageEntries: RankedEntry[] = [];
      let totalCount = estimatedTotal;
      let totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      let safePage = Math.min(pageParam, totalPages);
      let availableCountries = buildCountryFacets(primaryTopList);
      let searchScopeCount: number | null = null;

      if (isDefaultRankOrder) {
        const startIdx = (safePage - 1) * pageSize;
        const endIdx = startIdx + pageSize;

        if (endIdx <= primaryTopList.length || !hasBadonavi) {
          pageEntries = primaryTopList.slice(startIdx, endIdx);
        } else {
          const firstBucket = Math.floor(startIdx / BUCKET_SIZE);
          const lastBucket = Math.floor((endIdx - 1) / BUCKET_SIZE);

          const bucketsToFetch: number[] = [];
          for (let b = firstBucket; b <= lastBucket; b++) {
            if (b * BUCKET_SIZE <= bucket0.maxOffset) {
              bucketsToFetch.push(b);
            }
          }

          const fetchedBuckets = await Promise.all(
            bucketsToFetch.map((b) =>
              b === 0
                ? Promise.resolve(bucket0)
                : fetchBadonaviBucket(discipline, b, forceRefresh).catch(() => null),
            ),
          );
          const validBuckets = fetchedBuckets.filter(
            (b): b is BadonaviBucket => Boolean(b && b.entries.length > 0),
          );

          if (validBuckets.length === 0) {
            badonaviCooldownUntil = Date.now() + 5 * 60 * 1000;
            totalCount = primaryTopList.length;
            totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
            safePage = Math.min(pageParam, totalPages);
            const clampedStart = (safePage - 1) * pageSize;
            pageEntries = primaryTopList.slice(clampedStart, clampedStart + pageSize);
          } else {
            totalCount =
              exactTotalByDiscipline.get(discipline) ??
              Math.max(bucket0.maxOffset + BUCKET_SIZE, primaryTopList.length);
            totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
            safePage = Math.min(pageParam, totalPages);

            const combined: RankedEntry[] = [];
            for (const b of validBuckets) {
              combined.push(...enrichEntriesWithMetadata(b.entries, wikiEntries, raceEntries));
            }

            const bucketBaseOffset = firstBucket * BUCKET_SIZE;
            const localStart = Math.max(0, (safePage - 1) * pageSize - bucketBaseOffset);
            pageEntries = combined.slice(localStart, localStart + pageSize);
          }
        }
      } else {
        let topPool: RankedEntry[] = [...primaryTopList];
        if (hasBadonavi) {
          const maxScanBucket = Math.min(
            SEARCH_SCAN_BUCKETS - 1,
            Math.floor(bucket0.maxOffset / BUCKET_SIZE),
          );
          const startB = bpEntries.length >= 100 ? 2 : 1;
          const bucketIndices: number[] = [];
          for (let b = startB; b <= maxScanBucket; b++) {
            bucketIndices.push(b);
          }

          const extraBuckets = await Promise.all(
            bucketIndices.map((b) =>
              fetchBadonaviBucket(discipline, b, forceRefresh).catch(() => null),
            ),
          );

          for (const b of extraBuckets) {
            if (!b) continue;
            topPool.push(
              ...enrichEntriesWithMetadata(
                b.entries.filter((e) => e.rank > primaryTopList.length),
                wikiEntries,
                raceEntries,
              ),
            );
          }
        }

        searchScopeCount = topPool.length;
        availableCountries = buildCountryFacets(topPool);

        const filtered = topPool.filter((entry) => {
          if (country !== 'ALL' && entry.countryCode !== country) return false;
          if (!search) return true;
          return (
            entry.name.toLowerCase().includes(search) ||
            entry.countryCode.toLowerCase().includes(search) ||
            entry.countryName.toLowerCase().includes(search) ||
            String(entry.rank) === search
          );
        });

        const sorted = sortEntries(filtered, sortBy, sortDir);
        totalCount = sorted.length;
        totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
        safePage = Math.min(pageParam, totalPages);
        const startIdx = (safePage - 1) * pageSize;
        pageEntries = sorted.slice(startIdx, startIdx + pageSize);
      }

      const top50Summary = primaryTopList.slice(0, 50);
      const summary = buildSummary(top50Summary, totalCount);
      const includeTopWorld = req.query.includeTop !== 'false';
      const worldExtranetCachedRec = extranetRankingsCache.get(discipline);

      const worldPageEntries = pageEntries.map((entry) => ({
        ...entry,
        hasExactBreakdown:
          getExtranetPlayerFloor(
            discipline as LiveDisciplineCode,
            entry.name,
            entry.countryCode,
          ) !== null,
      }));

      res.json({
        discipline,
        mode: 'world',
        weekLabel: bpSnapshot?.weekLabel ?? bucket0.weekLabel,
        asOfDate:
          bpSnapshot?.asOfDate ?? wikiMap[discipline]?.asOfDate ?? new Date().toISOString().slice(0, 10),
        fetchedAt: bpSnapshot?.fetchedAt ?? bucket0.fetchedAt,
        cached: !forceRefresh,
        page: safePage,
        pageSize,
        totalCount,
        totalPages,
        searchScopeCount,
        entries: worldPageEntries,
        summary,
        availableCountries,
        topEntries: includeTopWorld ? top50Summary : [],
        extranetSyncStatus: {
          rankingsFresh: Boolean(
            worldExtranetCachedRec && worldExtranetCachedRec.expiresAt > Date.now(),
          ),
          rankingsCount: extranetEntries.length,
          rankingsComplete: extranetCompleteWorld,
          rankingsExpiresAt: worldExtranetCachedRec?.expiresAt ?? null,
        },
        sources: [
          {
            title: 'BWF Official World Rankings',
            uri: 'https://bwfbadminton.com/rankings/?id=2',
          },
          {
            title: `BadmintonPeople ${DISCIPLINE_NAMES[discipline]} Top 100`,
            uri: 'https://www.badmintonpeople.com/world-rankings/',
          },
          {
            title: 'BWF Ranking Archive (Wikipedia)',
            uri: `https://en.wikipedia.org/wiki/BWF_World_Ranking#${encodeURIComponent(WIKI_SECTION_HEADERS[discipline].replace(/ /g, '_'))}`,
          },
        ],
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to retrieve live BWF ranking data.';
      res.status(502).json({ error: message, code: 'UPSTREAM_ERROR' });
    }
  });
}

export function handlePlayerProfile(
  body: Record<string, unknown> = {},
): Promise<ApiResult> {
  const req = { body };
  return runWithResponder(async (res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
      const discipline = String(body.discipline ?? 'MS').toUpperCase();
      const countryCode =
        typeof body.countryCode === 'string' ? body.countryCode.trim().toUpperCase().slice(0, 3) : '';
      const countryName =
        typeof body.countryName === 'string' ? body.countryName.trim().slice(0, 80) : '';

      if (!name || !VALID_DISCIPLINES.has(discipline)) {
        res.status(400).json({ error: 'Valid player name and discipline are required.' });
        return;
      }

      const [liveWeek, extranetRankings, bpSnapshot, wikiMap, raceMap] =
        await Promise.all([
          loadLiveWeekDataset(false),
          loadExtranetRankings(discipline, false),
          loadBadmintonPeopleRankings(false),
          loadWikiWorldMeta(false),
          loadRaceSnapshot(false),
        ]);

      // If the client passed an official BWF Extranet breakdown for this player, ingest it first
      // so both this dossier response and live ranking projections use the exact official 52-week data.
      if (body.extranetBreakdown && typeof body.extranetBreakdown === 'object') {
        const bdObj = body.extranetBreakdown as Record<string, unknown>;
        const sanitizedTournaments = sanitizeExtranetBreakdownItems(bdObj.tournaments);
        if (sanitizedTournaments.length > 0) {
          const bdPts =
            typeof bdObj.officialPoints === 'number' && Number.isFinite(bdObj.officialPoints) && bdObj.officialPoints > 0
              ? Math.round(bdObj.officialPoints)
              : typeof body.officialPoints === 'number' && Number.isFinite(body.officialPoints) && body.officialPoints > 0
                ? Math.round(body.officialPoints)
                : 0;
          const bdCount =
            typeof bdObj.tournamentsCount === 'number' && Number.isFinite(bdObj.tournamentsCount)
              ? Math.round(bdObj.tournamentsCount)
              : null;
          ingestExtranetPlayerBreakdown({
            discipline: discipline as LiveDisciplineCode,
            name,
            countryCode,
            officialPoints: bdPts,
            tournamentsCount: bdCount,
            tournaments: sanitizedTournaments,
          });
          profileCache.delete(
            `${discipline}:${normalizeNameKey(name)}:${normalizeEntryCountry(countryCode) || 'ANY'}:${liveWeek.window.weekStart}`,
          );
        }
      }

      const cacheKey = `${discipline}:${normalizeNameKey(name)}:${normalizeEntryCountry(countryCode) || 'ANY'}:${liveWeek.window.weekStart}`;
      const cached = profileCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.data);
        return;
      }

      const extranetEntries = extranetRankings?.entries ?? [];
      const bpEntries = bpSnapshot?.byDiscipline[discipline] ?? [];
      const wikiEntries = wikiMap[discipline]?.entries ?? [];
      const raceEntries = raceMap[discipline] ?? [];
      const bucket0 =
        extranetEntries.length === 0 && bpEntries.length === 0
          ? await fetchBadonaviBucket(discipline, 0, false).catch(() => null)
          : null;
      const topList =
        extranetEntries.length > 0 || bpEntries.length > 0
          ? mergeExtranetAndPrimaryEntries(
              discipline,
              bpEntries,
              extranetEntries,
              wikiEntries,
              raceEntries,
            )
          : bucket0
            ? enrichEntriesWithMetadata(bucket0.entries, wikiEntries, raceEntries)
            : wikiEntries;

      const matchedEntry =
        findMatchingEntry(name, topList, countryCode) ??
        findMatchingEntry(name, wikiEntries, countryCode) ??
        null;
      const top50 = topList.slice(0, 100);

      // Kick off 52-week tournament breakdown fetch in parallel with Wikipedia bios
      const discKey = discipline as LiveDisciplineCode;
      const discProgress = liveWeek.progressByDiscipline[discKey] ?? [];
      const discExpiring = liveWeek.expiringByDiscipline[discKey] ?? [];
      const discPrevYearActive = liveWeek.prevYearActiveByDiscipline[discKey] ?? [];

      const fallbackOfficialPoints =
        typeof body.officialPoints === 'number' && Number.isFinite(body.officialPoints) && body.officialPoints > 0
          ? body.officialPoints
          : typeof body.points === 'number' && Number.isFinite(body.points) && body.points > 0
            ? body.points
            : 0;
      const officialPtsForBreakdown = matchedEntry?.points ?? fallbackOfficialPoints;
      const breakdownName = matchedEntry?.name ?? name;
      const breakdownCountryCode = matchedEntry?.countryCode ?? countryCode;

      const discCompletedProgress = liveWeek.completedProgressByDiscipline[discKey] ?? [];
      const discCompletedExpiring = liveWeek.completedExpiringByDiscipline[discKey] ?? [];

      const matchedProgressAll = matchAllPlayerRecords(
        breakdownName,
        discProgress,
        breakdownCountryCode,
      );
      const matchedProgress =
        matchedProgressAll.find((r) => r.isStillInTournament) ??
        matchedProgressAll.find((r) => r.earnedPoints > 0) ??
        matchedProgressAll[0];
      const matchedCompletedProgress = matchAllPlayerRecords(
        breakdownName,
        discCompletedProgress,
        breakdownCountryCode,
      );
      const matchedExpiringAll = matchAllPlayerRecords(
        breakdownName,
        discExpiring,
        breakdownCountryCode,
      );
      const matchedCompletedExpiringAll = matchAllPlayerRecords(
        breakdownName,
        discCompletedExpiring,
        breakdownCountryCode,
      );
      const matchedExpiring = matchedExpiringAll[0];
      const matchedPrevActive = matchAllPlayerRecords(
        breakdownName,
        discPrevYearActive,
        breakdownCountryCode,
      );

      const extraPriorTournaments = buildExtraPriorTournaments(matchedPrevActive, [
        ...matchedCompletedExpiringAll,
        ...matchedExpiringAll,
      ]);

      const floorPromise =
        officialPtsForBreakdown > 0
          ? fetchSinglePlayerFloorWithBreakdown(
              {
                entryId: matchedEntry?.id ?? slugifyEntryId(discipline, name),
                name: breakdownName,
                countryCode: breakdownCountryCode,
                profileSlug: matchedEntry?.profileSlug ?? null,
                discipline: discKey,
                officialPoints: officialPtsForBreakdown,
                tournamentsCount: matchedEntry?.tournamentsCount,
                extraPriorScores: extraPriorTournaments.map((t) => t.points),
                extraPriorTournaments,
                includeBreakdown: true,
              },
              liveWeek.completedWeekStart,
            ).catch(() => null)
          : Promise.resolve(null);

      const isDoubles =
        discipline === 'MD' || discipline === 'WD' || discipline === 'XD' || name.includes('/');
      const partnerNames = name
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);
      const resolvedCountry = COUNTRY_NAMES[countryCode] ?? countryName ?? countryCode;

      // Align matched Wikipedia titles to the same order as partnerNames
      const entryWikiTitles = matchedEntry?.wikiTitles ?? [];
      const resolveWikiTitleForPartner = (partner: string, idx: number): string => {
        if (entryWikiTitles.length === 0) return partner;
        const partnerTokens = partner
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2);
        const bestMatch = entryWikiTitles.find((wt) => {
          const wtLower = wt
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          return partnerTokens.some((tok) => wtLower.includes(tok));
        });
        return bestMatch ?? entryWikiTitles[idx] ?? partner;
      };

      const sources: GroundingSource[] = [
        {
          title: 'BWF Official World Rankings',
          uri: 'https://bwfbadminton.com/rankings/?id=2',
        },
      ];

      let summary = '';
      let partnerProfiles: Array<{ name: string; summary: string; wikiUrl?: string }> | undefined;

      if (isDoubles && partnerNames.length >= 2) {
        const pairNames = partnerNames.slice(0, 2);
        const bios = await Promise.all(
          pairNames.map(async (partner, idx) => {
            const preferredTitle = resolveWikiTitleForPartner(partner, idx);
            const primary = await fetchWikiSummary(preferredTitle);
            if (primary) return primary;
            if (preferredTitle !== partner) {
              return fetchWikiSummary(partner);
            }
            return null;
          }),
        );

        partnerProfiles = pairNames.map((partner, idx) => {
          const bio = bios[idx];
          const otherPartner = pairNames[idx === 0 ? 1 : 0];
          if (bio) {
            sources.push({ title: `${bio.title} — Wikipedia`, uri: bio.url });
            return {
              name: partner,
              summary: truncateSentences(bio.extract, 2),
              wikiUrl: bio.url,
            };
          }
          return {
            name: partner,
            summary: `${partner} represents ${resolvedCountry} in BWF ${DISCIPLINE_NAMES[discipline]} alongside partner ${otherPartner}.`,
          };
        });

        const foundBiosCount = bios.filter(Boolean).length;
        if (foundBiosCount === 0) {
          summary = `${pairNames[0]} and ${pairNames[1]} represent ${resolvedCountry} together in BWF ${DISCIPLINE_NAMES[discipline]} international competition.`;
        } else {
          summary = partnerProfiles.map((p) => p.summary).join(' ');
        }
      } else {
        const singleTitle = entryWikiTitles[0] ?? name;
        const bio = (await fetchWikiSummary(singleTitle)) ?? (singleTitle !== name ? await fetchWikiSummary(name) : null);
        if (bio) {
          sources.push({ title: `${bio.title} — Wikipedia`, uri: bio.url });
          summary = truncateSentences(bio.extract, 3);
        } else {
          summary = `${name} represents ${resolvedCountry} in BWF ${DISCIPLINE_NAMES[discipline]} international competition.`;
        }
      }

      const recentTournaments = (matchedEntry?.seasonEvents ?? []).map((ev) => ({
        tournament: ev.tournament,
        date: '2026 Season',
        level: ev.level,
        result: ev.result,
      }));

      const careerHighRank = matchedEntry?.peakRank
        ? `World No. ${matchedEntry.peakRank}${matchedEntry.peakDate ? ` (${matchedEntry.peakDate})` : ''}`
        : matchedEntry
          ? `Currently #${matchedEntry.rank}`
          : 'BWF Ranked Competitor';

      const keyRivals = top50
        .filter((e) => e.name !== name && matchedEntry && Math.abs(e.rank - matchedEntry.rank) <= 3)
        .slice(0, 3)
        .map((e) => e.name);

      const tourSummary =
        matchedEntry && (matchedEntry.seasonTitles > 0 || matchedEntry.seasonFinals > 0)
          ? `Recorded ${matchedEntry.seasonTitles} title${matchedEntry.seasonTitles === 1 ? '' : 's'}, ${matchedEntry.seasonFinals} runner-up finish${matchedEntry.seasonFinals === 1 ? '' : 'es'}, and ${matchedEntry.seasonSemis} semifinal appearance${matchedEntry.seasonSemis === 1 ? '' : 's'} on the 2026 BWF World Tour.`
          : isDoubles
            ? `Active BWF World Tour partnership in ${DISCIPLINE_NAMES[discipline]}.`
            : `Active BWF World Tour competitor in ${DISCIPLINE_NAMES[discipline]}.`;

      const rawFloorData = await floorPromise;
      let liveBreakdown: LivePointsBreakdown | null = null;
      if (officialPtsForBreakdown > 0) {
        // Fold completed tournaments into Official baseline first
        let effectiveOfficialPoints = officialPtsForBreakdown;
        let effectiveFloorData = rawFloorData;
        let effectiveTournamentsCount = matchedEntry?.tournamentsCount;

        const activeLiveTournamentNames = liveWeek.tournaments
          .filter((t) => t.status !== 'Upcoming')
          .map((t) => t.name);
        if (matchedCompletedProgress.length > 0 || matchedCompletedExpiringAll.length > 0) {
          const compProj = computeLiveProjectionForEntry(
            {
              id: matchedEntry?.id ?? slugifyEntryId(discipline, name),
              rank: matchedEntry?.rank ?? 0,
              name: breakdownName,
              countryCode: matchedEntry?.countryCode ?? countryCode,
              points: officialPtsForBreakdown,
              tournamentsCount: effectiveTournamentsCount,
              exactTenthBest: rawFloorData ? rawFloorData.tenthBestFloor : null,
              exactEleventhBest: rawFloorData ? rawFloorData.eleventhBestFloor : null,
              floorData: rawFloorData,
              weekStart: liveWeek.completedWeekStart,
              activeTournamentNames: liveWeek.completedTournaments.map((t) => t.name),
            },
            discCompletedProgress,
            discCompletedExpiring,
          );
          effectiveOfficialPoints = compProj.projectedPoints;
          if (effectiveTournamentsCount !== undefined) {
            const added = matchedCompletedProgress.filter((p) => p.earnedPoints > 0).length;
            const removed = compProj.expiringPoints > 0 ? 1 : 0;
            effectiveTournamentsCount = Math.max(0, effectiveTournamentsCount + added - removed);
          }
          if (rawFloorData) {
            effectiveFloorData = applyCompletedToFloorData(
              rawFloorData,
              compProj,
              matchedCompletedProgress,
              matchedCompletedExpiringAll,
              liveWeek.window.weekEnd,
              effectiveTournamentsCount,
            );
          }
        }

        const proj = computeLiveProjectionForEntry(
          {
            id: matchedEntry?.id ?? slugifyEntryId(discipline, name),
            rank: matchedEntry?.rank ?? 0,
            name: breakdownName,
            countryCode: matchedEntry?.countryCode ?? countryCode,
            points: effectiveOfficialPoints,
            tournamentsCount: effectiveTournamentsCount,
            exactTenthBest: effectiveFloorData ? effectiveFloorData.tenthBestFloor : null,
            exactEleventhBest: effectiveFloorData ? effectiveFloorData.eleventhBestFloor : null,
            floorData: effectiveFloorData,
            weekStart: liveWeek.liveWindow.weekStart,
            activeTournamentNames: activeLiveTournamentNames,
          },
          discProgress,
          discExpiring,
        );

        liveBreakdown = buildPlayerLivePointsBreakdown({
          officialPoints: effectiveOfficialPoints,
          tournamentsCount: effectiveTournamentsCount,
          floorData: effectiveFloorData,
          projection: proj,
          matchedProgress,
          matchedExpiring,
          weekDisplay: liveWeek.liveWindow.weekDisplay,
          weekStart: liveWeek.liveWindow.weekStart,
          weekEnd: liveWeek.liveWindow.weekEnd,
          activeTournamentNames: activeLiveTournamentNames,
        });

        if (matchedEntry?.profileSlug) {
          sources.push({
            title: 'BadmintonPeople Match History',
            uri: `https://www.badmintonpeople.com${matchedEntry.profileSlug}`,
          });
        }
      }

      const payload = {
        name,
        discipline,
        countryCode,
        countryName: resolvedCountry,
        summary,
        ...(partnerProfiles ? { partnerProfiles } : {}),
        tourSummary,
        playingStyle: null,
        careerHighRank,
        recentTournaments,
        liveBreakdown,
        keyRivals,
        sources,
        fetchedAt: new Date().toISOString(),
      };

      profileCache.set(cacheKey, {
        expiresAt: Date.now() + DETAIL_TTL_MS,
        data: payload,
      });

      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load player dossier.';
      res.status(502).json({ error: message });
    }
  });
}

export function handleCompare(
  body: Record<string, unknown> = {},
): Promise<ApiResult> {
  const req = { body };
  return runWithResponder(async (res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const playerA = typeof body.playerA === 'string' ? body.playerA.trim().slice(0, 120) : '';
      const playerB = typeof body.playerB === 'string' ? body.playerB.trim().slice(0, 120) : '';
      const discipline = String(body.discipline ?? 'MS').toUpperCase();

      if (!playerA || !playerB || !VALID_DISCIPLINES.has(discipline)) {
        res.status(400).json({ error: 'Two competitors and a valid discipline are required.' });
        return;
      }

      const pairKey = [normalizeNameKey(playerA), normalizeNameKey(playerB)].sort().join('::');
      const cacheKey = `${discipline}:${pairKey}`;
      const cached = compareCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.data);
        return;
      }

      const [bpSnapshot, wikiMap, raceMap, bucket0] = await Promise.all([
        loadBadmintonPeopleRankings(false),
        loadWikiWorldMeta(false),
        loadRaceSnapshot(false),
        fetchBadonaviBucket(discipline, 0, false).catch(() => null),
      ]);
      const bpEntries = bpSnapshot?.byDiscipline[discipline] ?? [];
      const list =
        bpEntries.length > 0
          ? enrichEntriesWithMetadata(
              bpEntries,
              wikiMap[discipline]?.entries ?? [],
              raceMap[discipline] ?? [],
            )
          : bucket0
            ? enrichEntriesWithMetadata(
                bucket0.entries,
                wikiMap[discipline]?.entries ?? [],
                raceMap[discipline] ?? [],
              )
            : (wikiMap[discipline]?.entries ?? []);

      const entryA = findMatchingEntry(playerA, list);
      const entryB = findMatchingEntry(playerB, list);

      const sources: GroundingSource[] = [
        {
          title: 'BWF Official World Rankings',
          uri: 'https://bwfbadminton.com/rankings/?id=2',
        },
        {
          title: `BadmintonPeople ${DISCIPLINE_NAMES[discipline]} Rankings`,
          uri: 'https://www.badmintonpeople.com/world-rankings/',
        },
      ];

      let overallRecord =
        entryA && entryB
          ? `Rank #${entryA.rank} vs #${entryB.rank} (${Math.abs(entryA.points - entryB.points).toLocaleString('en-US')} pt gap)`
          : 'BWF World Tour Matchup';

      let recentMeetings: Array<{ tournament: string; year: string; winner: string; score: string }> = [];

      const titlesA = entryA?.seasonTitles ?? 0;
      const titlesB = entryB?.seasonTitles ?? 0;
      const finalsA = entryA?.seasonFinals ?? 0;
      const finalsB = entryB?.seasonFinals ?? 0;

      let tacticalSummary =
        entryA && entryB
          ? `${entryA.name} (${entryA.countryCode}, #${entryA.rank}, ${entryA.points.toLocaleString('en-US')} pts) enters with ${titlesA} title${titlesA === 1 ? '' : 's'} and ${finalsA} final${finalsA === 1 ? '' : 's'} in 2026, compared to ${entryB.name} (${entryB.countryCode}, #${entryB.rank}, ${entryB.points.toLocaleString('en-US')} pts) with ${titlesB} title${titlesB === 1 ? '' : 's'} and ${finalsB} final${finalsB === 1 ? '' : 's'}.`
          : `Comparison of ${playerA} and ${playerB} in BWF ${DISCIPLINE_NAMES[discipline]}.`;

      const payload = {
        playerA,
        playerB,
        discipline,
        overallRecord,
        recentMeetings,
        tacticalSummary,
        sources,
        fetchedAt: new Date().toISOString(),
      };

      compareCache.set(cacheKey, {
        expiresAt: Date.now() + DETAIL_TTL_MS,
        data: payload,
      });

      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to compare competitors.';
      res.status(502).json({ error: message });
    }
  });
}

export async function handleExtranetSync(
  body: Record<string, unknown>,
): Promise<ApiResult> {
  return runWithResponder(async (res) => {
    const result = ingestExtranetSyncPayload(body);
    if (!result.accepted) {
      res.status(400).json({ error: result.reason || 'Invalid Extranet sync payload.' });
      return;
    }
    res.json({
      ok: true,
      tournamentCount: result.tournamentCount,
      matchCount: result.matchCount,
    });
  });
}

export async function handleExtranetRankingsSync(
  body: Record<string, unknown>,
): Promise<ApiResult> {
  return runWithResponder(async (res) => {
    const result = ingestExtranetRankingsPayload(body);
    if (!result.accepted) {
      res.status(400).json({ error: result.reason || 'Invalid Extranet rankings sync payload.' });
      return;
    }
    res.json({
      ok: true,
      discipline: result.discipline,
      entryCount: result.entryCount,
      totalCount: result.totalCount,
    });
  });
}

function sanitizeExtranetBreakdownItems(raw: unknown): ExtranetBreakdownTournament[] {
  if (!Array.isArray(raw)) return [];
  const out: ExtranetBreakdownTournament[] = [];
  for (const item of raw.slice(0, 60)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const tournament =
      typeof obj.tournament === 'string'
        ? obj.tournament.replace(/\s+/g, ' ').trim().slice(0, 140)
        : '';
    if (!tournament) continue;
    const points =
      typeof obj.points === 'number' && Number.isFinite(obj.points) ? Math.round(obj.points) : -1;
    if (points < 0 || points > 100000) continue;
    const round =
      typeof obj.round === 'string' && obj.round.trim()
        ? obj.round.replace(/\s+/g, ' ').trim().slice(0, 60)
        : 'Main Draw';
    const date =
      typeof obj.date === 'string' && obj.date.trim()
        ? obj.date.trim().slice(0, 30)
        : null;
    const counted =
      typeof obj.counted === 'boolean' ? obj.counted : null;
    const url =
      typeof obj.url === 'string' &&
      (obj.url.startsWith('https://') || obj.url.startsWith('http://'))
        ? obj.url.slice(0, 300)
        : undefined;
    out.push({ tournament, date, round, points, counted, url });
  }
  return out;
}

export async function handleExtranetBreakdownsSync(
  body: Record<string, unknown>,
): Promise<ApiResult> {
  return runWithResponder(async (res) => {
    const discipline = String(body.discipline ?? '').toUpperCase().trim();
    if (!VALID_DISCIPLINES.has(discipline)) {
      res.status(400).json({ error: 'Invalid discipline. Expected MS, WS, MD, WD, or XD.' });
      return;
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ error: 'Missing breakdown items array.' });
      return;
    }
    if (body.items.length > 500) {
      res.status(400).json({ error: 'Too many breakdown items in single batch (max 500).' });
      return;
    }

    let ingestedCount = 0;
    for (const rawItem of body.items) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
      const item = rawItem as Record<string, unknown>;
      const name =
        typeof item.name === 'string' ? item.name.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
      if (!name) continue;
      const officialPoints =
        typeof item.officialPoints === 'number' &&
        Number.isFinite(item.officialPoints) &&
        item.officialPoints >= 0 &&
        item.officialPoints <= 500000
          ? Math.round(item.officialPoints)
          : 0;
      const tournamentsCount =
        typeof item.tournamentsCount === 'number' &&
        Number.isFinite(item.tournamentsCount) &&
        item.tournamentsCount >= 0 &&
        item.tournamentsCount <= 200
          ? Math.round(item.tournamentsCount)
          : null;
      const itemCountryCode =
        typeof item.countryCode === 'string'
          ? item.countryCode.trim().toUpperCase().slice(0, 6)
          : undefined;
      const tournaments = sanitizeExtranetBreakdownItems(item.tournaments);
      if (tournaments.length === 0) continue;

      const stored = ingestExtranetPlayerBreakdown({
        discipline: discipline as LiveDisciplineCode,
        name,
        countryCode: itemCountryCode,
        officialPoints,
        tournamentsCount,
        tournaments,
      });
      if (stored) {
        ingestedCount += 1;
        // Clear any cached profile for this player so dossier picks up the exact breakdown immediately
        const prefix = `${discipline}:${normalizeNameKey(name)}:`;
        for (const key of profileCache.keys()) {
          if (key.startsWith(prefix)) profileCache.delete(key);
        }
      }
    }

    if (ingestedCount === 0) {
      res.status(400).json({ error: 'No valid player breakdowns found in payload.' });
      return;
    }

    res.json({
      ok: true,
      discipline,
      ingestedCount,
    });
  });
}

export async function dispatchApiRequest(
  method: string,
  urlPath: string,
  body?: Record<string, unknown>,
): Promise<ApiResult> {
  const upperMethod = method.toUpperCase();
  const parsed = new URL(urlPath, "http://shuttlerank.local");
  const query: Record<string, unknown> = {};
  parsed.searchParams.forEach((value, key) => {
    query[key] = value;
  });

  if (upperMethod === "GET" && parsed.pathname === "/api/tournaments/current-week") {
    return handleCurrentWeekTournaments(query);
  }
  if (upperMethod === "POST" && parsed.pathname === "/api/tournaments/extranet-sync") {
    return handleExtranetSync(body ?? {});
  }
  if (upperMethod === "POST" && parsed.pathname === "/api/rankings/extranet-sync") {
    return handleExtranetRankingsSync(body ?? {});
  }
  if (upperMethod === "POST" && parsed.pathname === "/api/rankings/extranet-breakdowns-sync") {
    return handleExtranetBreakdownsSync(body ?? {});
  }
  if (upperMethod === "GET" && parsed.pathname === "/api/rankings") {
    return handleRankings(query);
  }
  if (upperMethod === "POST" && parsed.pathname === "/api/player-profile") {
    return handlePlayerProfile(body ?? {});
  }
  if (upperMethod === "POST" && parsed.pathname === "/api/compare") {
    return handleCompare(body ?? {});
  }

  return { status: 404, data: { error: `Unknown API endpoint: ${upperMethod} ${parsed.pathname}` } };
}
