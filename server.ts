import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  BWF_V6_POINTS_TABLE,
  BWF_V6_SPEC_URL,
  BWF_V6_SPEC_VERSION,
  computeLiveProjectionForEntry,
  fetchPlayersTenthBestFloors,
  loadLiveWeekDataset,
  matchAllPlayerRecords,
  matchPlayerRecord,
} from './bwfLiveEngine.ts';
import type {
  DisciplineCode as LiveDisciplineCode,
  PlayerFloorRequest,
} from './bwfLiveEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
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
  tournamentsCount?: number;
  profileSlug?: string | null;
  liveActivity?: LiveActivityInfo | null;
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
const DETAIL_TTL_MS = 30 * 60 * 1000;
const BUCKET_SIZE = 50;
const SEARCH_SCAN_BUCKETS = 5; // Top 250 for instant search / country / custom sort

const badonaviBucketCache = new Map<string, CacheRecord<BadonaviBucket>>();
const badonaviBucketInFlight = new Map<string, Promise<BadonaviBucket>>();
const exactTotalByDiscipline = new Map<string, number>();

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

function getOptionalGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function supportsThinkingLevel(modelName: string): boolean {
  return /gemini-[34]/i.test(modelName);
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  const out: GroundingSource[] = [];
  const candidates = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })?.candidates;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return out;
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri?.trim();
    const title = chunk?.web?.title?.trim();
    if (uri && /^https?:\/\//i.test(uri)) {
      out.push({ title: title || uri, uri });
    }
  }
  return out;
}

function mergeUniqueSources(target: GroundingSource[], incoming: GroundingSource[]): void {
  const seen = new Set(target.map((s) => s.uri));
  for (const src of incoming) {
    if (!seen.has(src.uri)) {
      seen.add(src.uri);
      target.push(src);
    }
  }
}

function formatGeminiError(err: unknown, modelName: string): string {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown Gemini API error');
  const status = (err as { status?: number })?.status;
  if (status === 404 || /NOT_FOUND|is not found|not supported for generateContent/i.test(rawMessage)) {
    return `Gemini model "${modelName}" was not found for this API key. Set GEMINI_MODEL in your .env to a model enabled for your key.`;
  }
  if (status === 401 || status === 403 || /PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(rawMessage)) {
    return 'Gemini API key was rejected (401/403). Verify GEMINI_API_KEY in your environment.';
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    return 'Gemini API quota exceeded (429). Check billing or rate limits for your API key.';
  }
  return `Gemini API error (${modelName}): ${rawMessage.slice(0, 180)}`;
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

function findMatchingEntry(targetName: string, list: RankedEntry[]): RankedEntry | undefined {
  const exactKey = normalizeNameKey(targetName);
  const exact = list.find((e) => normalizeNameKey(e.name) === exactKey);
  if (exact) return exact;

  // Handle inverted order (e.g., "Se Young AN" vs "An Se-young", "Weikeng LIANG" vs "Liang Weikeng")
  const tokensOf = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .sort()
      .join(' ');

  const targetSorted = tokensOf(targetName);
  const byTokens = list.find((e) => tokensOf(e.name) === targetSorted);
  if (byTokens) return byTokens;

  // Fallback for doubles pairs with spelling variants (e.g. Izzudin vs Izzuddin)
  const targetParts = targetName.split('/').map((p) => normalizeNameKey(p)).filter(Boolean);
  if (targetParts.length === 2) {
    return list.find((e) => {
      const parts = e.name.split('/').map((p) => normalizeNameKey(p)).filter(Boolean);
      if (parts.length !== 2) return false;
      return targetParts.some((tp) => tp.length >= 6 && parts.includes(tp));
    });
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
        const res = await fetch(url, {
          headers: { 'User-Agent': BROWSER_USER_AGENT },
          signal: AbortSignal.timeout(10000),
        });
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
    throw lastError instanceof Error
      ? lastError
      : new Error('Unable to reach live BWF rankings source.');
  })().finally(() => {
    badonaviBucketInFlight.delete(key);
  });

  badonaviBucketInFlight.set(key, promise);
  return promise;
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
    const res = await fetch('https://badmintonpeople.com/world-rankings/', {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`BadmintonPeople rankings returned HTTP ${res.status}`);
    }
    const html = await res.text();
    const parsed = parseBadmintonPeopleWorldRankings(html);
    badmintonPeopleCache = {
      expiresAt: Date.now() + RANKINGS_TTL_MS,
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
    wikiWorldMetaCache = { expiresAt: Date.now() + RANKINGS_TTL_MS, data: out };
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
    raceSnapshotCache = { expiresAt: Date.now() + RANKINGS_TTL_MS, data: out };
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
    const matchedWiki = wikiEntries.length > 0 ? findMatchingEntry(entry.name, wikiEntries) : undefined;
    const matchedRace = raceEntries.length > 0 ? findMatchingEntry(entry.name, raceEntries) : undefined;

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

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // continue
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim()) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // GET /api/tournaments/current-week?refresh=false
  app.get('/api/tournaments/current-week', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const dataset = await loadLiveWeekDataset(forceRefresh);

      res.json({
        weekStart: dataset.window.weekStart,
        weekEnd: dataset.window.weekEnd,
        todayIso: dataset.window.todayIso,
        year: dataset.window.year,
        weekDisplay: dataset.window.weekDisplay,
        bwfCalendarUrl: dataset.window.bwfCalendarUrl,
        specUrl: BWF_V6_SPEC_URL,
        specVersion: BWF_V6_SPEC_VERSION,
        tournaments: dataset.tournaments,
        totalMatchesProcessed: dataset.totalMatchesProcessed,
        bwfDirectReachable: dataset.bwfDirectReachable,
        dataSourceNote: dataset.dataSourceNote,
        pointsTable: Object.values(BWF_V6_POINTS_TABLE),
        fetchedAt: dataset.fetchedAt,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load current-week BWF tournaments.';
      res.status(502).json({ error: message, code: 'TOURNAMENTS_ERROR' });
    }
  });

  // GET /api/rankings?discipline=MS&mode=live|world|race&page=1&pageSize=25&search=&country=ALL&onlyActive=false&sortBy=rank&sortDir=asc&refresh=false
  app.get('/api/rankings', async (req: Request, res: Response) => {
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
        for (const k of badonaviBucketCache.keys()) {
          if (k.startsWith(`${discipline}:`)) badonaviBucketCache.delete(k);
        }
        exactTotalByDiscipline.delete(discipline);
        badmintonPeopleCache = null;
      }

      // LIVE CALCULATED RANKING MODE (BWF Section 5.3.3.1 — 26 April 2026 V6.0)
      if (mode === 'live') {
        const discKey = discipline as LiveDisciplineCode;
        const [liveWeek, bpSnapshot, wikiMap, raceMap, bucket0Result] = await Promise.all([
          loadLiveWeekDataset(forceRefresh),
          loadBadmintonPeopleRankings(forceRefresh),
          loadWikiWorldMeta(false),
          loadRaceSnapshot(false),
          fetchBadonaviBucket(discipline, 0, forceRefresh).catch(() => null),
        ]);

        const bpEntries = bpSnapshot?.byDiscipline[discipline] ?? [];
        const wikiEntries = wikiMap[discipline]?.entries ?? [];
        const raceEntries = raceMap[discipline] ?? [];
        const discProgress = liveWeek.progressByDiscipline[discKey] ?? [];
        const discExpiring = liveWeek.expiringByDiscipline[discKey] ?? [];
        const discPrevYearActive = liveWeek.prevYearActiveByDiscipline[discKey] ?? [];

        let basePool: RankedEntry[] = [];
        let maxOffset = 0;

        if (bpEntries.length > 0) {
          // Primary reliable baseline: Official Top 100 with exact 52-week tournament counts & profile slugs
          basePool = enrichEntriesWithMetadata(bpEntries, wikiEntries, raceEntries);

          // If Badonavi is also reachable, merge weekly pointsDelta onto Top 100 and extend ranks 101..250+
          if (bucket0Result && bucket0Result.entries.length > 0) {
            maxOffset = bucket0Result.maxOffset;
            const LIVE_POOL_BUCKETS = 5;
            const maxLiveBucket = Math.min(
              LIVE_POOL_BUCKETS - 1,
              Math.floor(bucket0Result.maxOffset / BUCKET_SIZE),
            );
            const extraBuckets: BadonaviBucket[] = [];
            for (let b = 1; b <= maxLiveBucket; b += 2) {
              const batch = [b, b + 1].filter((idx) => idx <= maxLiveBucket);
              const settled = await Promise.allSettled(
                batch.map((idx) => fetchBadonaviBucket(discipline, idx, forceRefresh)),
              );
              for (const item of settled) {
                if (item.status === 'fulfilled') extraBuckets.push(item.value);
              }
            }

            const allBadonavi = [
              ...bucket0Result.entries,
              ...extraBuckets.flatMap((b) => b.entries),
            ];
            basePool = basePool.map((e) => {
              const bm = findMatchingEntry(e.name, allBadonavi);
              return bm ? { ...e, pointsDelta: bm.pointsDelta } : e;
            });

            // Append ranks 101+ from Badonavi with real official points
            const beyond100 = enrichEntriesWithMetadata(
              allBadonavi.filter((e) => e.rank > basePool.length && e.points > 0),
              wikiEntries,
              raceEntries,
            );
            basePool.push(...beyond100);
          }
        } else if (bucket0Result && bucket0Result.entries.length > 0) {
          maxOffset = bucket0Result.maxOffset;
          const LIVE_POOL_BUCKETS = 5;
          const maxLiveBucket = Math.min(
            LIVE_POOL_BUCKETS - 1,
            Math.floor(bucket0Result.maxOffset / BUCKET_SIZE),
          );
          const extraBuckets: BadonaviBucket[] = [];
          for (let b = 1; b <= maxLiveBucket; b += 2) {
            const batch = [b, b + 1].filter((idx) => idx <= maxLiveBucket);
            const settled = await Promise.allSettled(
              batch.map((idx) => fetchBadonaviBucket(discipline, idx, forceRefresh)),
            );
            for (const item of settled) {
              if (item.status === 'fulfilled') extraBuckets.push(item.value);
            }
          }

          basePool = [...enrichEntriesWithMetadata(bucket0Result.entries, wikiEntries, raceEntries)];
          for (const b of extraBuckets) {
            basePool.push(...enrichEntriesWithMetadata(b.entries, wikiEntries, raceEntries));
          }
        } else {
          // Last-resort official Top-20 Wikipedia baseline (never fabricate 0-point entries)
          basePool = enrichEntriesWithMetadata(wikiEntries, wikiEntries, raceEntries);
        }

        const bucket0 = bucket0Result ?? {
          discipline,
          bucketIndex: 0,
          entries: basePool,
          maxOffset,
          weekLabel:
            bpSnapshot?.weekLabel ??
            wikiMap[discipline]?.weekLabel ??
            'Official BWF World Rankings',
          fetchedAt: bpSnapshot?.fetchedAt ?? new Date().toISOString(),
        };

        // Resolve exact 52-week 10th-best & 11th-best tournament floors (BWF Clause 2.2, 5.1 & 5.2)
        const floorRequests: PlayerFloorRequest[] = [];
        for (const entry of basePool) {
          const hasProgress = Boolean(matchPlayerRecord(entry.name, discProgress));
          const matchedExpiringAll = matchAllPlayerRecords(entry.name, discExpiring);
          const hasExpiring = matchedExpiringAll.length > 0;
          if (!hasProgress && !hasExpiring) continue;
          if (entry.tournamentsCount !== undefined && entry.tournamentsCount < 10) continue;
          if (!entry.profileSlug) continue;

          const matchedPrevActive = matchAllPlayerRecords(entry.name, discPrevYearActive);
          const extraPriorScores = [
            ...matchedPrevActive.map((r) => r.earnedPoints),
            ...matchedExpiringAll.map((r) => r.expiringPoints),
          ].filter((v) => v > 0);

          floorRequests.push({
            entryId: entry.id,
            name: entry.name,
            profileSlug: entry.profileSlug,
            discipline: discKey,
            officialPoints: entry.points,
            tournamentsCount: entry.tournamentsCount,
            extraPriorScores,
          });
        }

        const exactFloors =
          floorRequests.length > 0
            ? await fetchPlayersTenthBestFloors(floorRequests, liveWeek.window.weekStart)
            : new Map();

        // Apply BWF Section 5.3.3.1 V6.0 live points projection
        const projectedPool: RankedEntry[] = basePool.map((entry) => {
          const floorData = exactFloors.get(entry.id);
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
            liveActivity: proj.liveActivity,
          };
        });

        // Re-rank by projected points descending (Clause 6.1 & 6.2 tie-breaker: preserve official rank)
        projectedPool.sort((a, b) => {
          if (b.points !== a.points) return b.points - a.points;
          return (a.officialRank ?? a.rank) - (b.officialRank ?? b.rank);
        });

        const rerankedPool: RankedEntry[] = projectedPool.map((entry, idx) => {
          const liveRank = idx + 1;
          const offRank = entry.officialRank ?? entry.rank;
          return {
            ...entry,
            rank: liveRank,
            previousRank: offRank,
            rankChange: offRank - liveRank,
          };
        });

        const activePlayersCount = rerankedPool.filter(
          (e) => (e.earnedThisWeek ?? 0) > 0 || (e.expiringPoints ?? 0) > 0,
        ).length;

        const hasBadonaviCatalog = Boolean(bucket0Result && bucket0Result.entries.length > 0);
        const estimatedTotal = hasBadonaviCatalog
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

          if (endIdx <= rerankedPool.length || !hasBadonaviCatalog) {
            pageEntries = rerankedPool.slice(startIdx, endIdx);
          } else {
            // Seamlessly extend pagination beyond the Top 250 live re-ranked pool across the full Badonavi catalog
            const firstBucket = Math.floor(startIdx / BUCKET_SIZE);
            const lastBucket = Math.floor((endIdx - 1) / BUCKET_SIZE);
            const bucketsToFetch: number[] = [];
            for (let b = firstBucket; b <= lastBucket; b++) {
              if (b * BUCKET_SIZE <= bucket0.maxOffset) bucketsToFetch.push(b);
            }
            const fetchedBuckets = await Promise.all(
              bucketsToFetch.map((b) =>
                b === 0 ? Promise.resolve(bucket0) : fetchBadonaviBucket(discipline, b, forceRefresh),
              ),
            );
            totalCount =
              exactTotalByDiscipline.get(discipline) ??
              Math.max(bucket0.maxOffset + BUCKET_SIZE, rerankedPool.length);
            totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
            safePage = Math.min(pageParam, totalPages);

            const combined: RankedEntry[] = [];
            for (const b of fetchedBuckets) {
              const enriched = enrichEntriesWithMetadata(b.entries, wikiEntries, raceEntries);
              for (const entry of enriched) {
                const proj = computeLiveProjectionForEntry(
                  {
                    id: entry.id,
                    rank: entry.rank,
                    name: entry.name,
                    countryCode: entry.countryCode,
                    points: entry.points,
                  },
                  discProgress,
                  discExpiring,
                );
                combined.push({
                  ...entry,
                  officialRank: proj.officialRank,
                  officialPoints: proj.officialPoints,
                  points: proj.projectedPoints,
                  pointsDelta: proj.projectedDelta,
                  earnedThisWeek: proj.earnedThisWeek,
                  expiringPoints: proj.expiringPoints,
                  projectedDelta: proj.projectedDelta,
                  liveActivity: proj.liveActivity,
                  previousRank: entry.rank,
                  rankChange: 0,
                });
              }
            }
            const bucketBaseOffset = firstBucket * BUCKET_SIZE;
            const localStart = Math.max(0, (safePage - 1) * pageSize - bucketBaseOffset);
            pageEntries = combined.slice(localStart, localStart + pageSize);
          }
        } else {
          searchScopeCount = rerankedPool.length;
          const filtered = rerankedPool.filter((entry) => {
            if (onlyActive && !entry.liveActivity) return false;
            if (country !== 'ALL' && entry.countryCode !== country) return false;
            if (!search) return true;
            return (
              entry.name.toLowerCase().includes(search) ||
              entry.countryCode.toLowerCase().includes(search) ||
              entry.countryName.toLowerCase().includes(search) ||
              (entry.liveActivity?.tournamentName.toLowerCase().includes(search) ?? false) ||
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

        res.json({
          discipline,
          mode: 'live',
          weekLabel: `Live Calculated · ${liveWeek.window.weekDisplay}`,
          asOfDate: liveWeek.window.todayIso,
          fetchedAt: liveWeek.fetchedAt,
          cached: !forceRefresh,
          page: safePage,
          pageSize,
          totalCount,
          totalPages,
          searchScopeCount,
          entries: pageEntries,
          summary,
          availableCountries,
          topEntries: top50,
          liveMeta: {
            weekStart: liveWeek.window.weekStart,
            weekEnd: liveWeek.window.weekEnd,
            weekDisplay: liveWeek.window.weekDisplay,
            activeTournamentsCount: liveWeek.tournaments.length,
            activePlayersCount,
            totalMatchesProcessed: liveWeek.totalMatchesProcessed,
            specVersion: BWF_V6_SPEC_VERSION,
            specUrl: BWF_V6_SPEC_URL,
            bwfCalendarUrl: liveWeek.window.bwfCalendarUrl,
          },
          sources: [
            {
              title: 'BWF Section 5.3.3.1 (26 Apr 2026 V6.0)',
              uri: BWF_V6_SPEC_URL,
            },
            {
              title: `BWF ${liveWeek.window.year} Tournament Calendar`,
              uri: liveWeek.window.bwfCalendarUrl,
            },
            {
              title: 'BWF World Rankings & Live Match Results',
              uri: 'https://badmintonpeople.com/world-rankings/',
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

      // WORLD RANKINGS MODE (Official Top 100 via BadmintonPeople + Full 1,200-2,200+ catalog via Badonavi when reachable)
      const [bpSnapshot, wikiMap, raceMap, bucket0Result] = await Promise.all([
        loadBadmintonPeopleRankings(forceRefresh),
        loadWikiWorldMeta(false),
        loadRaceSnapshot(false),
        fetchBadonaviBucket(discipline, 0, forceRefresh).catch(() => null),
      ]);

      const bpEntries = bpSnapshot?.byDiscipline[discipline] ?? [];
      const wikiEntries = wikiMap[discipline]?.entries ?? [];
      const raceEntries = raceMap[discipline] ?? [];

      const hasBadonavi = Boolean(bucket0Result && bucket0Result.entries.length > 0);
      const primaryTopList =
        bpEntries.length > 0
          ? enrichEntriesWithMetadata(bpEntries, wikiEntries, raceEntries)
          : hasBadonavi && bucket0Result
            ? enrichEntriesWithMetadata(bucket0Result.entries, wikiEntries, raceEntries)
            : enrichEntriesWithMetadata(wikiEntries, wikiEntries, raceEntries);

      const bucket0: BadonaviBucket =
        hasBadonavi && bucket0Result
          ? bucket0Result
          : {
              discipline,
              bucketIndex: 0,
              entries: primaryTopList,
              maxOffset: 0,
              weekLabel:
                bpSnapshot?.weekLabel ??
                wikiMap[discipline]?.weekLabel ??
                'Official BWF World Rankings',
              fetchedAt: bpSnapshot?.fetchedAt ?? new Date().toISOString(),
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
              b === 0 ? Promise.resolve(bucket0) : fetchBadonaviBucket(discipline, b, forceRefresh),
            ),
          );

          totalCount =
            exactTotalByDiscipline.get(discipline) ??
            Math.max(bucket0.maxOffset + BUCKET_SIZE, primaryTopList.length);
          totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
          safePage = Math.min(pageParam, totalPages);

          const combined: RankedEntry[] = [];
          for (const b of fetchedBuckets) {
            combined.push(...enrichEntriesWithMetadata(b.entries, wikiEntries, raceEntries));
          }

          const bucketBaseOffset = firstBucket * BUCKET_SIZE;
          const localStart = Math.max(0, (safePage - 1) * pageSize - bucketBaseOffset);
          pageEntries = combined.slice(localStart, localStart + pageSize);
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
        entries: pageEntries,
        summary,
        availableCountries,
        topEntries: top50Summary,
        sources: [
          {
            title: 'BWF Official World Rankings',
            uri: 'https://bwfbadminton.com/rankings/?id=2',
          },
          {
            title: `BadmintonPeople ${DISCIPLINE_NAMES[discipline]} Top 100`,
            uri: 'https://badmintonpeople.com/world-rankings/',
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

  // POST /api/player-profile
  app.post('/api/player-profile', async (req: Request, res: Response) => {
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

      const cacheKey = `${discipline}:${normalizeNameKey(name)}`;
      const cached = profileCache.get(cacheKey);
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
      const wikiEntries = wikiMap[discipline]?.entries ?? [];
      const raceEntries = raceMap[discipline] ?? [];
      const topList =
        bpEntries.length > 0
          ? enrichEntriesWithMetadata(bpEntries, wikiEntries, raceEntries)
          : bucket0
            ? enrichEntriesWithMetadata(bucket0.entries, wikiEntries, raceEntries)
            : wikiEntries;

      const matchedEntry =
        findMatchingEntry(name, topList) ?? findMatchingEntry(name, wikiEntries) ?? null;
      const top50 = topList;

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

      let playingStyle: string | null = null;
      let aiError: string | undefined;

      const ai = getOptionalGeminiClient();
      if (ai) {
        try {
          const subjectLabel = isDoubles ? 'doubles partnership' : 'player';
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: `Describe the tactical badminton playing style of ${DISCIPLINE_NAMES[discipline]} ${subjectLabel} ${name} (${resolvedCountry}) in 1-2 concise sentences.${isDoubles ? ' Mention how both partners complement each other on court.' : ''}`,
            config: {
              systemInstruction:
                'You are a concise badminton analyst. Reply in 1-2 plain sentences of tactical playing style only. Do not use markdown, bullet points, headings, or JSON.',
              tools: [{ googleSearch: {} }],
              ...(supportsThinkingLevel(MODEL_NAME)
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });

          mergeUniqueSources(sources, extractGroundingSources(response));

          const rawText = (response.text ?? '').trim();
          const parsedJson = extractJsonObject(rawText);
          if (parsedJson && typeof parsedJson.playingStyle === 'string' && parsedJson.playingStyle.trim()) {
            playingStyle = parsedJson.playingStyle.trim();
          } else if (rawText) {
            playingStyle = rawText
              .replace(/^```(?:\w+)?\s*|\s*```$/g, '')
              .replace(/^(?:playing style|tactical style)\s*:\s*/i, '')
              .replace(/\*\*/g, '')
              .replace(/\s+/g, ' ')
              .trim();
          } else {
            aiError = `Gemini model "${MODEL_NAME}" returned an empty playing style response.`;
          }
        } catch (err) {
          console.error('[Gemini /api/player-profile error]', err);
          aiError = formatGeminiError(err, MODEL_NAME);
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
        playingStyle,
        ...(aiError ? { aiError } : {}),
        careerHighRank,
        recentTournaments,
        keyRivals,
        sources,
        fetchedAt: new Date().toISOString(),
      };

      if (!aiError) {
        profileCache.set(cacheKey, {
          expiresAt: Date.now() + DETAIL_TTL_MS,
          data: payload,
        });
      }

      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load player dossier.';
      res.status(502).json({ error: message });
    }
  });

  // POST /api/compare
  app.post('/api/compare', async (req: Request, res: Response) => {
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
          uri: 'https://badmintonpeople.com/world-rankings/',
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

      let aiError: string | undefined;
      const ai = getOptionalGeminiClient();
      if (ai) {
        try {
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: [
              `Search for the official BWF badminton head-to-head record between ${playerA} and ${playerB} in ${DISCIPLINE_NAMES[discipline]}.`,
              `Return ONLY valid JSON: {"overallRecord":"e.g. Player A leads 4 - 2","recentMeetings":[{"tournament":"...","year":"2026","winner":"...","score":"21-18, 21-15"}],"tacticalSummary":"2-sentence matchup summary"}`,
            ].join('\n'),
            config: {
              tools: [{ googleSearch: {} }],
              ...(supportsThinkingLevel(MODEL_NAME)
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });

          mergeUniqueSources(sources, extractGroundingSources(response));

          const rawText = (response.text ?? '').trim();
          const parsed = extractJsonObject(rawText);
          if (parsed) {
            if (typeof parsed.overallRecord === 'string' && parsed.overallRecord.trim()) {
              overallRecord = parsed.overallRecord.trim();
            }
            if (typeof parsed.tacticalSummary === 'string' && parsed.tacticalSummary.trim()) {
              tacticalSummary = parsed.tacticalSummary.trim();
            }
            if (Array.isArray(parsed.recentMeetings)) {
              recentMeetings = parsed.recentMeetings
                .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
                .slice(0, 4)
                .map((m) => ({
                  tournament: String(m.tournament ?? 'BWF World Tour').trim(),
                  year: String(m.year ?? '').trim(),
                  winner: String(m.winner ?? '').trim(),
                  score: String(m.score ?? '').trim(),
                }));
            }
          } else if (rawText) {
            tacticalSummary = truncateSentences(rawText.replace(/\*\*/g, ''), 3);
          }
        } catch (err) {
          console.error('[Gemini /api/compare error]', err);
          aiError = formatGeminiError(err, MODEL_NAME);
        }
      }

      const payload = {
        playerA,
        playerB,
        discipline,
        overallRecord,
        recentMeetings,
        tacticalSummary,
        ...(aiError ? { aiError } : {}),
        sources,
        fetchedAt: new Date().toISOString(),
      };

      if (!aiError) {
        compareCache.set(cacheKey, {
          expiresAt: Date.now() + DETAIL_TTL_MS,
          data: payload,
        });
      }

      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to compare competitors.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShuttleRank server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start ShuttleRank server:', err);
  process.exit(1);
});
