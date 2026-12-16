/**
 * Direct BWF Extranet JSON API Client (`https://extranet-lv.bwfbadminton.com`)
 *
 * Follows the `bwf_result_viewer` architecture:
 * - The Extranet JSON API reflects any `Origin` (`Vary: Origin`), so browser, Chrome Extension,
 *   Electron renderer, and Android Capacitor WebView clients can fetch official BWF tournament
 *   calendars, tournament details, and daily match results directly without CORS issues.
 * - On Android Capacitor, prefers `globalThis.CapacitorWebFetch` (the WebView's original Chromium
 *   `fetch` before CapacitorHttp patches `window.fetch`) so requests use Chromium's TLS stack
 *   instead of Android's `HttpURLConnection`, avoiding Cloudflare 403 challenges.
 */

export const BWF_EXTRANET_BASE = 'https://extranet-lv.bwfbadminton.com';

export const BWF_BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

export type ExtranetDisciplineCode = 'MS' | 'WS' | 'MD' | 'WD' | 'XD';

export interface ExtranetMatchRecord {
  roundRaw: string;
  roundTier: number;
  matchDate: string;
  winnerNames: string[];
  loserNames: string[];
  winnerCountry: string;
  loserCountry: string;
  score: string;
  isWalkover: boolean;
  isScheduled?: boolean;
}

export interface ExtranetTournamentPayload {
  tmtId: string;
  code: string;
  name: string;
  slug: string;
  category: string;
  host: string;
  venue: string;
  prizeMoney: string | null;
  startDate: string;
  endDate: string;
  bwfResultsUrl: string;
  day1SchedulePublished?: boolean;
  matchesByDiscipline: Record<ExtranetDisciplineCode, ExtranetMatchRecord[]>;
}

export interface ExtranetSyncPayload {
  weekStart: string;
  weekEnd: string;
  todayIso: string;
  fetchedAt: string;
  tournaments: ExtranetTournamentPayload[];
}

interface RawExtranetCalendarItem {
  id?: number | string | null;
  name?: string | null;
  url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  date?: string | null;
  location?: string | null;
  country?: string | null;
  flag_url?: string | null;
  category?: string | null;
}

interface RawExtranetGroupedYearResponse {
  results?: Array<{
    month?: string;
    monthNo?: number;
    tournaments?: RawExtranetCalendarItem[] | null;
  }> | null;
}

interface RawExtranetTournamentDetail {
  id?: number | string;
  code?: string;
  name?: string;
  start_date?: string;
  end_date?: string;
  slug?: string;
  prize_money?: string;
  venue_name?: string;
  venue_address1?: string;
  tmtLink?: string | null;
  categoryModel?: { id?: number; name?: string } | null;
}

interface RawExtranetPlayer {
  id?: string | number;
  nameDisplay?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  nameShort?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
}

interface RawExtranetTeam {
  countryCode?: string | null;
  teamName?: string | null;
  players?: RawExtranetPlayer[] | null;
}

interface RawExtranetScoreSet {
  home?: number | null;
  away?: number | null;
}

interface RawExtranetDayMatch {
  id?: number | string;
  code?: string;
  isTeamMatch?: boolean;
  scoreStatus?: number;
  scoreStatusValue?: string | null;
  winner?: number | null;
  team1?: RawExtranetTeam | null;
  team2?: RawExtranetTeam | null;
  matchTime?: string | null;
  matchTimeUtc?: string | null;
  matchStatus?: string | null;
  matchStatusValue?: string | null;
  oopRound?: string | null;
  eventName?: string | null;
  roundName?: string | null;
  drawName?: string | null;
  drawCode?: string | null;
  matchTypeValue?: string | null;
  score?: RawExtranetScoreSet[] | null;
  matches?: RawExtranetDayMatch[] | null;
}

function isCapacitorNativeRuntime(): boolean {
  const g = globalThis as { Capacitor?: { isNativePlatform?: () => boolean } };
  return typeof g.Capacitor?.isNativePlatform === 'function' && g.Capacitor.isNativePlatform() === true;
}

function getWebViewFetch(): typeof fetch | null {
  if (!isCapacitorNativeRuntime()) return null;
  const g = globalThis as { CapacitorWebFetch?: typeof fetch };
  return typeof g.CapacitorWebFetch === 'function' ? g.CapacitorWebFetch.bind(globalThis) : null;
}

/** True when running in a Chromium browser, Extension, Electron renderer, or Capacitor WebView. */
export function isChromiumClientRuntime(): boolean {
  const g = globalThis as {
    window?: unknown;
    chrome?: { runtime?: { id?: string } };
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  return Boolean(
    typeof g.window !== 'undefined' ||
      g.chrome?.runtime?.id ||
      (typeof g.Capacitor?.isNativePlatform === 'function' && g.Capacitor.isNativePlatform()),
  );
}

let lastExtranetFetchError: string | null = null;

export function getLastExtranetFetchError(): string | null {
  return lastExtranetFetchError;
}

/**
 * Fetches a BWF Extranet JSON endpoint using the WebView/Chromium network stack.
 */
export async function bwfExtranetFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (isCapacitorNativeRuntime() && !headers.has('User-Agent')) {
    headers.set('User-Agent', BWF_BROWSER_USER_AGENT);
  }
  const isBrowserFetch = isChromiumClientRuntime() && !isCapacitorNativeRuntime();
  const reqInit: RequestInit = {
    ...init,
    headers,
    ...(isBrowserFetch && !init.cache ? { cache: 'no-store' } : {}),
    ...(isBrowserFetch && !init.referrerPolicy ? { referrerPolicy: 'no-referrer' } : {}),
  };
  const webViewFetch = getWebViewFetch();
  if (webViewFetch) {
    return webViewFetch(url, reqInit);
  }

  try {
    const res = await fetch(url, reqInit);
    if (
      isBrowserFetch &&
      res.status === 403 &&
      !init.credentials &&
      !init.signal?.aborted
    ) {
      try {
        const withCreds = await fetch(url, { ...reqInit, credentials: 'include' });
        if (withCreds.ok) return withCreds;
      } catch {
        // Ignore credentialed retry CORS failure and return original response
      }
    }
    return res;
  } catch (err) {
    if (
      isBrowserFetch &&
      !init.credentials &&
      !init.signal?.aborted &&
      !(err instanceof DOMException && err.name === 'AbortError')
    ) {
      try {
        return await fetch(url, { ...reqInit, credentials: 'include' });
      } catch {
        // Rethrow original error below
      }
    }
    throw err;
  }
}

function normalizeWhitespace(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function extractIsoDate(value: string | null | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (m) return m[1];
  // Parse human-readable BWF dates such as "15 December 2026" or "Dec 15, 2026"
  if (/[a-zA-Z]{3}/.test(trimmed) && /\b20\d{2}\b/.test(trimmed)) {
    const parsed = Date.parse(trimmed.includes('UTC') || trimmed.includes('GMT') ? trimmed : `${trimmed} UTC`);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }
  return '';
}

function datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA <= endB && endA >= startB;
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getIsoDateRange(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  if (!startIso || !endIso || startIso > endIso) return dates;
  let cur = startIso;
  let guard = 0;
  while (cur <= endIso && guard < 14) {
    dates.push(cur);
    cur = addDaysIso(cur, 1);
    guard += 1;
  }
  return dates;
}

let latestExtranetOfficialAsOfDate: string | null = null;

export function setExtranetOfficialRankingsDate(asOfDate: string | null | undefined): void {
  if (typeof asOfDate !== 'string') return;
  const trimmed = asOfDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return;
  // Never allow a lagging mirror (e.g. BadmintonPeople) to roll back a newer official BWF date
  if (latestExtranetOfficialAsOfDate && trimmed <= latestExtranetOfficialAsOfDate) return;
  latestExtranetOfficialAsOfDate = trimmed;
}

export function getExtranetOfficialRankingsDate(): string | null {
  return latestExtranetOfficialAsOfDate;
}

function getMondayOfIsoDateUtc(isoDate: string): Date | null {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return null;
  const day = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() - ((day + 6) % 7));
  return dt;
}

/**
 * Computes the active BWF Live Ranking tournament week window (Mon–Sun).
 * Official BWF World Rankings publish every Tuesday, absorbing the prior Mon–Sun week's
 * tournaments. On Monday (and on Tuesday before the new official ranking is published),
 * the live ranking MUST still project the prior Mon–Sun week's completed tournaments
 * onto the latest published official rankings until BWF publishes the new Tuesday list.
 */
export function getExtranetTournamentWeekWindow(
  now = new Date(),
  officialAsOfDate?: string | null,
): {
  year: number;
  weekStart: string;
  weekEnd: string;
  calendarYear: number;
  calendarWeekStart: string;
  calendarWeekEnd: string;
  todayIso: string;
} {
  const utcMidday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0),
  );
  const day = utcMidday.getUTCDay(); // 0=Sun, 1=Mon, 2=Tue, ..., 6=Sat
  const calendarMonday = new Date(utcMidday);
  calendarMonday.setUTCDate(utcMidday.getUTCDate() - ((day + 6) % 7));
  const calendarSunday = new Date(calendarMonday);
  calendarSunday.setUTCDate(calendarMonday.getUTCDate() + 6);

  const resolvedAsOf = officialAsOfDate ?? latestExtranetOfficialAsOfDate;
  let monday = new Date(calendarMonday);

  if (resolvedAsOf) {
    const asOfMonday = getMondayOfIsoDateUtc(resolvedAsOf);
    if (asOfMonday) {
      const weekDiffDays = Math.round(
        (calendarMonday.getTime() - asOfMonday.getTime()) / (24 * 60 * 60 * 1000),
      );
      if (weekDiffDays === 7 && (day === 1 || day === 2)) {
        // Official BWF rankings are still from last Tuesday -> keep last week's tournaments live
        monday = asOfMonday;
      } else if (weekDiffDays > 7 && day === 1) {
        monday.setUTCDate(calendarMonday.getUTCDate() - 7);
      }
    }
  } else if (day === 1 || (day === 2 && now.getUTCHours() < 9)) {
    // Before official ranking asOfDate is known: BWF never publishes on Monday (and usually
    // publishes Tuesday morning UTC), so Monday / early Tuesday belongs to the pending prior week.
    monday.setUTCDate(calendarMonday.getUTCDate() - 7);
  }

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    year: monday.getUTCFullYear(),
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
    calendarYear: calendarMonday.getUTCFullYear(),
    calendarWeekStart: calendarMonday.toISOString().slice(0, 10),
    calendarWeekEnd: calendarSunday.toISOString().slice(0, 10),
    todayIso: utcMidday.toISOString().slice(0, 10),
  };
}

function isExcludedNonWorldRankingEvent(name: string, category: string): boolean {
  const combined = `${name} ${category}`.toLowerCase();
  return /\b(u11|u13|u15|u17|u19|u21|u23|junior|youth|para\b|para-|senior\s+championship|veteran|masters\s+35|world\s+senior|mixed\s+team|team\s+championship|thomas\s+cup|uber\s+cup|sudirman\s+cup)\b/i.test(
    combined,
  );
}

function mapExtranetDiscipline(match: RawExtranetDayMatch): ExtranetDisciplineCode | null {
  const raw = `${match.eventName ?? ''} ${match.drawName ?? ''} ${match.matchTypeValue ?? ''}`
    .trim()
    .toUpperCase();
  if (!raw) return null;
  if (/\bU1[13579]\b|\bU2[13]\b|JUNIOR|PARA/.test(raw)) return null;
  if (/\bWS\b|\bWOMEN'?S\s+SINGLES\b|\bWOMEN\s+SINGLES\b/.test(raw)) return 'WS';
  if (/\bWD\b|\bWOMEN'?S\s+DOUBLES\b|\bWOMEN\s+DOUBLES\b/.test(raw)) return 'WD';
  if (/\bXD\b|\bMIXED\s+DOUBLES\b/.test(raw)) return 'XD';
  if (/\bMS\b|\bMEN'?S\s+SINGLES\b|\bMEN\s+SINGLES\b/.test(raw)) return 'MS';
  if (/\bMD\b|\bMEN'?S\s+DOUBLES\b|\bMEN\s+DOUBLES\b/.test(raw)) return 'MD';
  return null;
}

function isQualificationRound(roundRaw: string, drawName: string): boolean {
  const combined = `${roundRaw} ${drawName}`.toLowerCase();
  if (/qualif/.test(combined)) return true;
  if (/\bq\d+\b|\bqr\d+\b|\bqualification\b/.test(combined)) return true;
  // BWF drawName often ends in " - Qualification" or "- Q"
  if (/-\s*q\b/.test(combined)) return true;
  return false;
}

function parseExplicitExtranetRoundTier(roundRaw: string, drawName = ''): number | null {
  const lower = roundRaw.toLowerCase().trim();
  const combined = `${lower} ${drawName.toLowerCase()}`;
  if (/(^|\b)final(s)?(\b|$)/.test(lower) && !/semi|quarter|1\/2|1\/4/.test(lower)) return 0;
  if (/semi|\bsf\b|1\/2/.test(lower)) return 1;
  if (/quarter|\bqf\b|1\/4/.test(lower)) return 2;
  if (/\bgroup\b|\bround\s*robin\b|\bpool\b/.test(combined)) return 2;
  if (/\bround\s*(?:of\s*)?16\b|\br16\b|\blast\s*16\b|\b1\/8\b/.test(lower)) return 3;
  if (/\bround\s*(?:of\s*)?32\b|\br32\b|\blast\s*32\b|\b1\/16\b/.test(lower)) return 4;
  if (/\bround\s*(?:of\s*)?64\b|\br64\b|\blast\s*64\b|\b1\/32\b/.test(lower)) return 5;
  if (/\bround\s*(?:of\s*)?128\b|\br128\b|\blast\s*128\b|\b1\/64\b/.test(lower)) return 6;
  return null;
}

function resolveRelativeRoundTier(roundRaw: string, is64Draw: boolean): number {
  const lower = roundRaw.toLowerCase().trim();
  if (/fourth\s+round|\bround\s*4\b|\br4\b/.test(lower)) return is64Draw ? 2 : 1;
  if (/third\s+round|\bround\s*3\b|\br3\b/.test(lower)) return is64Draw ? 3 : 2;
  if (/second\s+round|\bround\s*2\b|\br2\b/.test(lower)) return is64Draw ? 4 : 3;
  if (/first\s+round|\bround\s*1\b|\br1\b/.test(lower)) return is64Draw ? 5 : 4;
  return is64Draw ? 5 : 4;
}

function extractTeamInfo(team: RawExtranetTeam | null | undefined): {
  names: string[];
  country: string;
} {
  if (!team) return { names: [], country: '' };
  const players = Array.isArray(team.players) ? team.players : [];
  const names = players
    .map((p) => {
      const display = normalizeWhitespace(p.nameDisplay);
      if (display) return display;
      const combined = normalizeWhitespace(`${p.firstName ?? ''} ${p.lastName ?? ''}`);
      if (combined) return combined;
      return normalizeWhitespace(p.nameShort);
    })
    .filter((n) => n.length >= 2)
    .slice(0, 2);

  const country = normalizeWhitespace(
    team.countryCode || players[0]?.countryCode || players[0]?.countryName || '',
  );
  return { names, country };
}

function formatExtranetScore(
  match: RawExtranetDayMatch,
  winnerSide: 1 | 2,
): { score: string; isWalkover: boolean } {
  const statusVal = normalizeWhitespace(match.scoreStatusValue).toLowerCase();
  const isWalkover =
    statusVal.includes('walkover') ||
    statusVal.includes('w/o') ||
    statusVal.includes('retired') ||
    statusVal.includes('ret') ||
    match.scoreStatus === 2 ||
    match.scoreStatus === 3;

  const sets = Array.isArray(match.score) ? match.score : [];
  const formattedSets = sets
    .filter((s) => typeof s.home === 'number' && typeof s.away === 'number')
    .map((s) => (winnerSide === 1 ? `${s.home}-${s.away}` : `${s.away}-${s.home}`));

  if (formattedSets.length > 0) {
    return {
      score: isWalkover ? `${formattedSets.join(', ')} (Ret.)` : formattedSets.join(', '),
      isWalkover,
    };
  }
  return { score: isWalkover ? 'Walkover' : '', isWalkover };
}

function buildOfficialResultsUrl(
  tmtLink: string | null | undefined,
  tmtId: string,
  slug: string,
  todayIso: string,
): string {
  const cleanLink = normalizeWhitespace(tmtLink);
  if (cleanLink && cleanLink.includes('bwfbadminton.com/tournament')) {
    const withProto = /^https?:\/\//i.test(cleanLink) ? cleanLink : `https://${cleanLink}`;
    try {
      const parsed = new URL(withProto);
      let pathname = parsed.pathname.replace(/\/+$/, '');
      if (/\/overview$/i.test(pathname)) {
        pathname = pathname.replace(/\/overview$/i, `/results/${todayIso}`);
      } else if (/\/results\/\d{4}-\d{2}-\d{2}$/i.test(pathname)) {
        pathname = pathname.replace(/\d{4}-\d{2}-\d{2}$/, todayIso);
      } else if (/\/results$/i.test(pathname)) {
        pathname = `${pathname}/${todayIso}`;
      } else {
        pathname = `${pathname}/results/${todayIso}`;
      }
      return `${parsed.origin}${pathname}`;
    } catch {
      // fall through
    }
  }
  const safeSlug = slug || 'tournament';
  return `https://bwfbadminton.com/tournament/${encodeURIComponent(tmtId)}/${encodeURIComponent(safeSlug)}/results/${todayIso}`;
}

function normalizePrizeMoney(raw: string | null | undefined): string | null {
  const cleaned = normalizeWhitespace(raw);
  if (!cleaned || cleaned === '0' || cleaned === '$0') return null;
  if (cleaned.startsWith('$') || cleaned.toUpperCase().startsWith('USD')) return cleaned;
  const num = Number(cleaned.replace(/[^0-9.]/g, ''));
  if (Number.isFinite(num) && num > 0) {
    return `$${Math.round(num).toLocaleString('en-US')}`;
  }
  return cleaned;
}

function isPlaceholderExtranetName(name: string): boolean {
  const cleaned = name.trim().toLowerCase();
  if (cleaned.length < 2) return true;
  return /^(bye|tbd|tba|n\/a|unknown|qualifier|qual\.?|q\d+|a[12]|b[12]|winner\b|loser\b|walkover|w\.?o\.?|\?+)$/i.test(
    cleaned,
  );
}

function parseExtranetDisciplineMatches(
  rawMatches: Array<{ match: RawExtranetDayMatch; dateIso: string }>,
): Record<ExtranetDisciplineCode, ExtranetMatchRecord[]> {
  const byDiscRaw: Record<
    ExtranetDisciplineCode,
    Array<{
      match: RawExtranetDayMatch;
      dateIso: string;
      roundRaw: string;
      drawName: string;
      isQual: boolean;
      isScheduled: boolean;
      explicitTier: number | null;
      winner: { names: string[]; country: string };
      loser: { names: string[]; country: string };
      score: string;
      isWalkover: boolean;
    }>
  > = { MS: [], WS: [], MD: [], WD: [], XD: [] };

  const seenIds = new Set<string>();

  for (const { match, dateIso } of rawMatches) {
    if (match.isTeamMatch) continue;
    const disc = mapExtranetDiscipline(match);
    if (!disc) continue;

    const winnerNum = Number(match.winner);
    const isCompleted = winnerNum === 1 || winnerNum === 2;

    const rawRoundName = normalizeWhitespace(match.roundName || match.oopRound || 'Main Draw');
    const drawName = normalizeWhitespace(match.drawName);
    const groupDrawMatch = drawName.match(/\b(group\s+[a-z0-9]+|group\s+stage|round\s*robin)\b/i);
    const roundRaw =
      groupDrawMatch && !/\b(group|semi|final)\b/i.test(rawRoundName)
        ? groupDrawMatch[1]
        : rawRoundName;
    const isQual = isQualificationRound(roundRaw, drawName);

    // For unplayed/scheduled matches, only track main-draw matches so active players get Next/Max projections
    if (!isCompleted && isQual) continue;

    const team1 = extractTeamInfo(match.team1);
    const team2 = extractTeamInfo(match.team2);

    if (isCompleted) {
      if (team1.names.length === 0 || team2.names.length === 0) continue;
    } else {
      const team1Valid = team1.names.filter((n) => !isPlaceholderExtranetName(n));
      const team2Valid = team2.names.filter((n) => !isPlaceholderExtranetName(n));
      if (team1Valid.length === 0 && team2Valid.length === 0) continue;
      team1.names = team1Valid;
      team2.names = team2Valid;
    }

    const dedupKey =
      match.id !== undefined && match.id !== null
        ? `${isCompleted ? 'C' : 'S'}:${String(match.id)}`
        : `${isCompleted ? 'C' : 'S'}|${disc}|${dateIso}|${team1.names.join('/')}|${team2.names.join('/')}|${match.roundName ?? ''}`;
    if (seenIds.has(dedupKey)) continue;
    seenIds.add(dedupKey);

    const explicitTier = isQual ? 7 : parseExplicitExtranetRoundTier(roundRaw, drawName);
    if (isCompleted) {
      const winnerSide: 1 | 2 = winnerNum === 1 ? 1 : 2;
      const { score, isWalkover } = formatExtranetScore(match, winnerSide);
      byDiscRaw[disc].push({
        match,
        dateIso: extractIsoDate(match.matchTime) || dateIso,
        roundRaw,
        drawName,
        isQual,
        isScheduled: false,
        explicitTier,
        winner: winnerSide === 1 ? team1 : team2,
        loser: winnerSide === 1 ? team2 : team1,
        score,
        isWalkover,
      });
    } else {
      byDiscRaw[disc].push({
        match,
        dateIso: extractIsoDate(match.matchTime) || dateIso,
        roundRaw,
        drawName,
        isQual: false,
        isScheduled: true,
        explicitTier,
        winner: team1,
        loser: team2,
        score: '',
        isWalkover: false,
      });
    }
  }

  const out: Record<ExtranetDisciplineCode, ExtranetMatchRecord[]> = {
    MS: [],
    WS: [],
    MD: [],
    WD: [],
    XD: [],
  };

  for (const disc of ['MS', 'WS', 'MD', 'WD', 'XD'] as ExtranetDisciplineCode[]) {
    const items = byDiscRaw[disc];
    if (items.length === 0) continue;

    // Detect 64-player draws when generic "Round 1/2/3" labels appear:
    // true if any explicit R64 match exists, any "Third round"/"Round 3" label exists,
    // or "Round 1"/"First round" has > 16 matches.
    let round1Count = 0;
    let hasThirdRound = false;
    let hasExplicitR64 = false;
    for (const item of items) {
      if (item.isQual) continue;
      if (item.explicitTier === 5 || item.explicitTier === 6) hasExplicitR64 = true;
      const lower = item.roundRaw.toLowerCase();
      if (/third\s+round|\bround\s*3\b|\br3\b/.test(lower)) hasThirdRound = true;
      if (/first\s+round|\bround\s*1\b|\br1\b/.test(lower)) round1Count += 1;
    }
    const is64Draw = hasExplicitR64 || hasThirdRound || round1Count > 16;

    out[disc] = items.map((item) => ({
      roundRaw: item.roundRaw,
      roundTier:
        item.explicitTier !== null
          ? item.explicitTier
          : resolveRelativeRoundTier(item.roundRaw, is64Draw),
      matchDate: item.dateIso,
      winnerNames: item.winner.names,
      loserNames: item.loser.names,
      winnerCountry: item.winner.country,
      loserCountry: item.loser.country,
      score: item.score,
      isWalkover: item.isWalkover,
      ...(item.isScheduled ? { isScheduled: true } : {}),
    }));
  }

  return out;
}

/**
 * Fetches all ongoing current-week graded BWF tournaments and their completed matches
 * directly from `https://extranet-lv.bwfbadminton.com` (using the browser / WebView stack).
 */
export async function fetchExtranetCurrentWeekDataset(
  signal?: AbortSignal,
): Promise<ExtranetSyncPayload | null> {
  const window = getExtranetTournamentWeekWindow();
  const rangeEnd = window.calendarWeekEnd > window.weekEnd ? window.calendarWeekEnd : window.weekEnd;
  const yearsToFetch =
    window.calendarYear !== window.year ? [window.year, window.calendarYear] : [window.year];

  // 1. Fetch yearly calendar(s) from BWF Extranet
  const calendarGroups: Array<{ tournaments?: RawExtranetCalendarItem[] | null }> = [];
  let anyCalendarOk = false;
  for (const yr of yearsToFetch) {
    const calRes = await bwfExtranetFetch(
      `${BWF_EXTRANET_BASE}/api/vue-grouped-year-tournaments?year=${encodeURIComponent(String(yr))}`,
      { signal },
    );
    if (!calRes.ok) continue;
    anyCalendarOk = true;
    const calJson = (await calRes.json()) as RawExtranetGroupedYearResponse;
    if (Array.isArray(calJson?.results)) {
      calendarGroups.push(...calJson.results);
    }
  }
  if (!anyCalendarOk) {
    return null;
  }

  interface CalendarCandidate {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    location: string;
    country: string;
    category: string;
    url: string | null;
  }

  const candidates: CalendarCandidate[] = [];
  const seenIds = new Set<string>();

  for (const group of calendarGroups) {
    const items = Array.isArray(group?.tournaments) ? group.tournaments : [];
    for (const item of items) {
      const id = item?.id !== undefined && item?.id !== null ? String(item.id).trim() : '';
      const name = normalizeWhitespace(item?.name);
      if (!id || !name || seenIds.has(id)) continue;

      const startDate = extractIsoDate(item?.start_date);
      const endDate = extractIsoDate(item?.end_date) || startDate;
      if (!startDate) continue;

      if (!datesOverlap(startDate, endDate, window.weekStart, rangeEnd)) continue;

      const category = normalizeWhitespace(item?.category);
      if (isExcludedNonWorldRankingEvent(name, category)) continue;

      seenIds.add(id);
      candidates.push({
        id,
        name,
        startDate,
        endDate,
        location: normalizeWhitespace(item?.location),
        country: normalizeWhitespace(item?.country),
        category,
        url: typeof item?.url === 'string' && item.url.trim() ? item.url.trim() : null,
      });
    }
  }

  if (candidates.length === 0) {
    return {
      weekStart: window.weekStart,
      weekEnd: rangeEnd,
      todayIso: window.todayIso,
      fetchedAt: new Date().toISOString(),
      tournaments: [],
    };
  }

  // 2. For each current-week tournament, fetch detail (for tournamentCode) and played + upcoming scheduled match days
  const tournaments: ExtranetTournamentPayload[] = [];
  const lookaheadIso = addDaysIso(window.todayIso, 3);

  for (let i = 0; i < candidates.length; i += 2) {
    const batch = candidates.slice(i, i + 2);
    const resolvedBatch = await Promise.all(
      batch.map(async (cand): Promise<ExtranetTournamentPayload | null> => {
        try {
          const detailRes = await bwfExtranetFetch(
            `${BWF_EXTRANET_BASE}/api/match-center/vue-tournament-detail?tmtId=${encodeURIComponent(cand.id)}`,
            { signal },
          );
          if (!detailRes.ok) return null;
          const detailJson = (await detailRes.json()) as {
            results?: RawExtranetTournamentDetail;
          };
          const detail = detailJson?.results;
          const code = normalizeWhitespace(detail?.code);
          if (!code) return null;

          const startDate = extractIsoDate(detail?.start_date) || cand.startDate;
          const endDate = extractIsoDate(detail?.end_date) || cand.endDate;
          // Cover all completed days AND upcoming scheduled main-draw/group-stage days (startDate..startDate+2 or today+3)
          const startLookahead = addDaysIso(startDate, 2);
          const targetHorizon = lookaheadIso > startLookahead ? lookaheadIso : startLookahead;
          const maxFetchDate =
            endDate < window.todayIso
              ? endDate
              : endDate < targetHorizon
                ? endDate
                : targetHorizon;
          const daysToFetch = getIsoDateRange(startDate, maxFetchDate);

          const rawMatches: Array<{ match: RawExtranetDayMatch; dateIso: string }> = [];
          await Promise.all(
            daysToFetch.map(async (dateIso) => {
              try {
                const params = new URLSearchParams({
                  tournamentCode: code,
                  date: dateIso,
                  order: '2',
                  court: '0',
                });
                const dayRes = await bwfExtranetFetch(
                  `${BWF_EXTRANET_BASE}/api/tournaments/day-matches?${params.toString()}`,
                  { signal },
                );
                if (!dayRes.ok) return;
                const dayJson = (await dayRes.json()) as unknown;
                const list = Array.isArray(dayJson)
                  ? (dayJson as RawExtranetDayMatch[])
                  : Array.isArray((dayJson as { results?: unknown })?.results)
                    ? ((dayJson as { results: RawExtranetDayMatch[] }).results)
                    : [];
                for (const m of list) {
                  rawMatches.push({ match: m, dateIso });
                }
              } catch {
                // Individual day failure is non-fatal
              }
            }),
          );

          const slug = normalizeWhitespace(detail?.slug) || cand.id;
          const category =
            normalizeWhitespace(detail?.categoryModel?.name) || cand.category || '';
          const host = cand.location || cand.country || 'International';
          const venue = normalizeWhitespace(detail?.venue_name);
          const prizeMoney = normalizePrizeMoney(detail?.prize_money);
          const resultsDate =
            window.todayIso < startDate
              ? startDate
              : window.todayIso <= endDate
                ? window.todayIso
                : endDate;
          const bwfResultsUrl = buildOfficialResultsUrl(
            detail?.tmtLink ?? cand.url,
            cand.id,
            slug,
            resultsDate,
          );

          const day1SchedulePublished = rawMatches.some(({ match }) => {
            if (match.isTeamMatch) return false;
            const t1 = extractTeamInfo(match.team1).names.filter(
              (n) => !isPlaceholderExtranetName(n),
            );
            const t2 = extractTeamInfo(match.team2).names.filter(
              (n) => !isPlaceholderExtranetName(n),
            );
            return t1.length > 0 || t2.length > 0;
          });

          return {
            tmtId: cand.id,
            code,
            name: normalizeWhitespace(detail?.name) || cand.name,
            slug,
            category,
            host,
            venue,
            prizeMoney,
            startDate,
            endDate,
            bwfResultsUrl,
            day1SchedulePublished,
            matchesByDiscipline: parseExtranetDisciplineMatches(rawMatches),
          };
        } catch {
          return null;
        }
      }),
    );

    for (const item of resolvedBatch) {
      if (item) tournaments.push(item);
    }
  }

  return {
    weekStart: window.weekStart,
    weekEnd: rangeEnd,
    todayIso: window.todayIso,
    fetchedAt: new Date().toISOString(),
    tournaments,
  };
}

// ============================================================================
// DIRECT BWF EXTRANET WORLD RANKINGS (`/api/vue-rankingtable`)
// ============================================================================

export const EXTRANET_WORLD_RANK_ID = 2;
export const EXTRANET_RACE_RANK_ID = 9;
export const WORLD_TOUR_RACE_SEASON_YEAR = 2027;

export const EXTRANET_RANKING_CATEGORIES: Record<
  ExtranetDisciplineCode,
  { catId: number; doubles: boolean }
> = {
  MS: { catId: 6, doubles: false },
  WS: { catId: 7, doubles: false },
  MD: { catId: 8, doubles: true },
  WD: { catId: 9, doubles: true },
  XD: { catId: 10, doubles: true },
};

// Official BWF World Tour Rankings / HSBC Race to Finals (`rankId=9`) primary category IDs
export const EXTRANET_RACE_CATEGORIES: Record<
  ExtranetDisciplineCode,
  { catId: number; doubles: boolean }
> = {
  MS: { catId: 47, doubles: false },
  WS: { catId: 48, doubles: false },
  MD: { catId: 49, doubles: true },
  WD: { catId: 50, doubles: true },
  XD: { catId: 51, doubles: true },
};

const DISCIPLINE_ORDER: ExtranetDisciplineCode[] = ['MS', 'WS', 'MD', 'WD', 'XD'];
const resolvedRaceCatIds: Partial<Record<ExtranetDisciplineCode, number>> = {};

export function clearResolvedRaceCatIds(): void {
  for (const d of DISCIPLINE_ORDER) {
    delete resolvedRaceCatIds[d];
  }
}

export function getResolvedRaceCatId(discipline: ExtranetDisciplineCode): number {
  return resolvedRaceCatIds[discipline] ?? EXTRANET_RACE_CATEGORIES[discipline].catId;
}

export interface ExtranetRankingEntry {
  rank: number;
  previousRank: number | null;
  rankChange: number;
  name: string;
  countryCode: string;
  countryName: string;
  points: number;
  tournamentsCount?: number;
  playerId?: string;
}

export interface ExtranetRankingsPageResult {
  discipline: ExtranetDisciplineCode;
  page: number;
  pageKey: number;
  totalCount: number;
  lastPage: number;
  weekLabel: string | null;
  asOfDate: string | null;
  entries: ExtranetRankingEntry[];
  firstRawRow?: Record<string, unknown> | null;
}

export interface ExtranetRankingsSyncPayload {
  discipline: ExtranetDisciplineCode;
  rankingType?: 'world' | 'race';
  seasonYear?: number;
  seasonStatus?: 'active' | 'awaiting_season';
  latestPublishedDate?: string | null;
  totalCount: number;
  weekLabel: string | null;
  asOfDate: string | null;
  fetchedAt: string;
  mode?: 'replace' | 'merge';
  pageKey?: number;
  lastPage?: number;
  nextPage?: number | null;
  entries: ExtranetRankingEntry[];
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function parseLooseInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s#]/g, '').trim();
    if (!cleaned) return null;
    if (/^[+-]?\d+(\.\d+)?$/.test(cleaned)) {
      const parsed = Number(cleaned);
      return Number.isFinite(parsed) ? Math.round(parsed) : null;
    }
  }
  return null;
}

function stripHtmlTags(value: string): string {
  return value.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&');
}

function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return normalizeWhitespace(stripHtmlTags(value));
}

function extractPlayerObjectName(obj: UnknownRecord | null): string {
  if (!obj) return '';
  const directFields = [
    obj.name_display,
    obj.nameDisplay,
    obj.name_display_bold,
    obj.nameDisplayBold,
    obj.name_locked,
    obj.full_name,
    obj.fullName,
    obj.player_name,
    obj.playerName,
    obj.name,
  ];
  for (const field of directFields) {
    const cleaned = cleanText(field);
    if (cleaned) return cleaned;
  }
  const first = cleanText(
    obj.first_name ?? obj.firstName ?? obj.given_name ?? obj.firstname ?? obj.name1,
  );
  const last = cleanText(
    obj.last_name ?? obj.lastName ?? obj.family_name ?? obj.lastname ?? obj.name2,
  );
  if (first || last) {
    return normalizeWhitespace(`${first} ${last}`);
  }
  return cleanText(
    obj.name_short1 ?? obj.name_short2 ?? obj.name_short ?? obj.nameShort ?? obj.nameShort2,
  );
}

function extractCountryCodeFromFlagUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  const pathMatch = value.match(/\/([A-Za-z]{3})\.(?:png|svg|jpg|jpeg|webp)(?:[?#]|$)/i);
  if (pathMatch) return pathMatch[1].toUpperCase();
  const flagMatch = value.match(/flag[_-]([A-Za-z]{3})\b/i);
  return flagMatch ? flagMatch[1].toUpperCase() : '';
}

const EXTRANET_COUNTRY_NAME_TO_CODE: Record<string, string> = {
  china: 'CHN',
  'people s republic of china': 'CHN',
  korea: 'KOR',
  'south korea': 'KOR',
  'republic of korea': 'KOR',
  denmark: 'DEN',
  indonesia: 'INA',
  japan: 'JPN',
  malaysia: 'MAS',
  'chinese taipei': 'TPE',
  taiwan: 'TPE',
  india: 'IND',
  thailand: 'THA',
  france: 'FRA',
  spain: 'ESP',
  'hong kong': 'HKG',
  'hong kong china': 'HKG',
  singapore: 'SGP',
  'united states': 'USA',
  usa: 'USA',
  canada: 'CAN',
  england: 'ENG',
  'great britain': 'GBR',
  scotland: 'SCO',
  wales: 'WAL',
  netherlands: 'NED',
  germany: 'GER',
  bulgaria: 'BUL',
  australia: 'AUS',
  brazil: 'BRA',
  guatemala: 'GUA',
  vietnam: 'VIE',
  ireland: 'IRL',
  belgium: 'BEL',
  finland: 'FIN',
  switzerland: 'SUI',
  sweden: 'SWE',
  czechia: 'CZE',
  'czech republic': 'CZE',
  israel: 'ISR',
  ukraine: 'UKR',
  estonia: 'EST',
  turkey: 'TUR',
  turkiye: 'TUR',
  mexico: 'MEX',
  peru: 'PER',
  salvador: 'ESA',
  'el salvador': 'ESA',
  mauritius: 'MRI',
  nigeria: 'NGR',
  'south africa': 'RSA',
  algeria: 'ALG',
  egypt: 'EGY',
  'new zealand': 'NZL',
  philippines: 'PHI',
  myanmar: 'MYA',
  'sri lanka': 'SRI',
  kazakhstan: 'KAZ',
  azerbaijan: 'AZE',
  poland: 'POL',
  austria: 'AUT',
  italy: 'ITA',
  hungary: 'HUN',
  slovakia: 'SVK',
  slovenia: 'SLO',
  croatia: 'CRO',
  serbia: 'SRB',
  norway: 'NOR',
  portugal: 'POR',
  macau: 'MAC',
  'macau china': 'MAC',
  'united arab emirates': 'UAE',
  uae: 'UAE',
  bahrain: 'BRN',
  nepal: 'NEP',
  pakistan: 'PAK',
  bangladesh: 'BAN',
  maldives: 'MDV',
  uganda: 'UGA',
  kenya: 'KEN',
};

function mapCountryNameToCode(name: string): string {
  if (!name) return '';
  const key = name.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  return EXTRANET_COUNTRY_NAME_TO_CODE[key] ?? '';
}

function extractCountryInfoFromObj(obj: UnknownRecord | null): { code: string; name: string } {
  if (!obj) return { code: '', name: '' };

  const nestedCountry =
    asRecord(obj.p1_country_model) ??
    asRecord(obj.p2_country_model) ??
    asRecord(obj.country_model) ??
    asRecord(obj.countryModel) ??
    asRecord(obj.country) ??
    asRecord(obj.nation);

  const codeCandidates = [
    obj.country_code,
    obj.countryCode,
    obj.player1_country_code,
    obj.player1_country,
    obj.noc,
    obj.country_iso,
    nestedCountry?.code,
    nestedCountry?.iso3,
    nestedCountry?.noc,
    nestedCountry?.country_code,
    nestedCountry?.countryCode,
    typeof obj.country === 'string' && /^[A-Za-z]{3}$/.test(obj.country.trim())
      ? obj.country.trim()
      : '',
  ];

  let code = '';
  for (const cand of codeCandidates) {
    if (typeof cand === 'string' && /^[A-Za-z]{2,3}$/.test(cand.trim())) {
      code = cand.trim().toUpperCase();
      break;
    }
  }

  if (!code) {
    const flagCandidates = [
      obj.flag_url,
      obj.flagUrl,
      obj.flag,
      obj.country_flag,
      obj.countryFlagUrl,
      nestedCountry?.flag_url,
      nestedCountry?.flagUrl,
      nestedCountry?.flag,
      nestedCountry?.flag_name_svg,
    ];
    for (const cand of flagCandidates) {
      const fromUrl = extractCountryCodeFromFlagUrl(cand);
      if (fromUrl) {
        code = fromUrl;
        break;
      }
    }
  }

  const nameCandidates = [
    obj.country_name,
    obj.countryName,
    nestedCountry?.name,
    nestedCountry?.country_name,
    typeof obj.country === 'string' && obj.country.trim().length > 3 ? obj.country.trim() : '',
  ];
  let name = '';
  for (const cand of nameCandidates) {
    const cleaned = cleanText(cand);
    if (cleaned) {
      name = cleaned;
      break;
    }
  }

  if (!code && name) {
    code = mapCountryNameToCode(name);
  }
  if (!code && typeof nestedCountry?.flag_name_svg === 'string') {
    const stem = nestedCountry.flag_name_svg.replace(/\.svg$/i, '').replace(/[_-]+/g, ' ');
    code = mapCountryNameToCode(stem);
  }

  return { code, name };
}

function parseExtranetRankingRow(
  rawRow: unknown,
  isDoubles: boolean,
): ExtranetRankingEntry | null {
  const row = asRecord(rawRow);
  if (!row) return null;

  const rank =
    parseLooseInt(row.rank) ??
    parseLooseInt(row.ranking) ??
    parseLooseInt(row.position) ??
    parseLooseInt(row.pos) ??
    parseLooseInt(row.current_rank) ??
    parseLooseInt(row.currentRank) ??
    parseLooseInt(row.rank_position) ??
    parseLooseInt(row.rank_no) ??
    parseLooseInt(row.order);

  if (rank === null || rank <= 0) return null;

  const points =
    parseLooseInt(row.points) ??
    parseLooseInt(row.total_points) ??
    parseLooseInt(row.totalPoints) ??
    parseLooseInt(row.rank_points) ??
    parseLooseInt(row.ranking_points) ??
    parseLooseInt(row.score) ??
    parseLooseInt(row.total) ??
    parseLooseInt(row.pts) ??
    0;

  if (points < 0) return null;

  const p1 =
    asRecord(row.player1_model) ??
    asRecord(row.player1Model) ??
    asRecord(row.player1) ??
    asRecord(row.player_1) ??
    asRecord(row.player_model) ??
    asRecord(row.playerModel) ??
    asRecord(row.player) ??
    asRecord(row.p1);

  const p2 =
    asRecord(row.player2_model) ??
    asRecord(row.player2Model) ??
    asRecord(row.player2) ??
    asRecord(row.player_2) ??
    asRecord(row.p2);

  const playersArray = Array.isArray(row.players)
    ? row.players.map(asRecord).filter((p): p is UnknownRecord => p !== null)
    : Array.isArray(asRecord(row.team)?.players)
      ? (asRecord(row.team)!.players as unknown[])
          .map(asRecord)
          .filter((p): p is UnknownRecord => p !== null)
      : Array.isArray(asRecord(row.team_model)?.players)
        ? (asRecord(row.team_model)!.players as unknown[])
            .map(asRecord)
            .filter((p): p is UnknownRecord => p !== null)
        : [];

  const names: string[] = [];
  const p1Name =
    extractPlayerObjectName(p1) ||
    cleanText(
      row.player1_name_display ??
        row.player1NameDisplay ??
        row.player1_name ??
        row.player1Name ??
        row.p1_name ??
        (typeof row.player1 === 'string' ? row.player1 : '') ??
        (typeof row.player === 'string' ? row.player : ''),
    ) ||
    normalizeWhitespace(
      `${cleanText(row.player1_firstname ?? row.player1_name1)} ${cleanText(row.player1_lastname ?? row.player1_name2)}`,
    );

  const p2Name =
    extractPlayerObjectName(p2) ||
    cleanText(
      row.player2_name_display ??
        row.player2NameDisplay ??
        row.player2_name ??
        row.player2Name ??
        row.p2_name ??
        (typeof row.player2 === 'string' ? row.player2 : ''),
    ) ||
    normalizeWhitespace(
      `${cleanText(row.player2_firstname ?? row.player2_name1)} ${cleanText(row.player2_lastname ?? row.player2_name2)}`,
    );

  if (p1Name) names.push(p1Name);
  if (p2Name && p2Name.toLowerCase() !== p1Name.toLowerCase()) names.push(p2Name);

  if (names.length === 0 && playersArray.length > 0) {
    for (const p of playersArray.slice(0, isDoubles ? 2 : 1)) {
      const n = extractPlayerObjectName(p);
      if (n && !names.some((existing) => existing.toLowerCase() === n.toLowerCase())) {
        names.push(n);
      }
    }
  }

  if (names.length === 0) {
    const directRowName =
      extractPlayerObjectName(row) ||
      cleanText(row.team_name ?? row.teamName ?? row.pair_name ?? row.match_name);
    if (directRowName) {
      names.push(directRowName);
    }
  }

  const name = names.join(' / ');
  if (!name) return null;

  const rowCountry = extractCountryInfoFromObj(row);
  const p1Country = extractCountryInfoFromObj(p1 ?? playersArray[0] ?? null);
  const p2Country = extractCountryInfoFromObj(p2 ?? playersArray[1] ?? null);

  const countryCode = rowCountry.code || p1Country.code || p2Country.code || 'INT';
  const countryName = rowCountry.name || p1Country.name || p2Country.name || countryCode;

  const previousRankRaw =
    parseLooseInt(row.rank_previous) ??
    parseLooseInt(row.previous_rank) ??
    parseLooseInt(row.previousRank) ??
    parseLooseInt(row.last_rank) ??
    parseLooseInt(row.prev_rank) ??
    parseLooseInt(row.old_rank);
  const previousRank = previousRankRaw !== null && previousRankRaw > 0 ? previousRankRaw : null;

  let rankChange = 0;
  if (previousRank !== null) {
    rankChange = previousRank - rank;
  } else {
    const rawChange =
      parseLooseInt(row.rank_change) ??
      parseLooseInt(row.rankChange) ??
      parseLooseInt(row.change) ??
      parseLooseInt(row.ranking_change) ??
      parseLooseInt(row.rank_diff) ??
      parseLooseInt(row.diff);
    if (rawChange !== null) {
      const dirField = String(
        row.rank_change_status ??
          row.rankChangeStatus ??
          row.rank_change_direction ??
          row.change_status ??
          row.status ??
          row.arrow ??
          row.direction ??
          row.move ??
          '',
      )
        .toLowerCase()
        .trim();
      if (
        rawChange > 0 &&
        (dirField === 'down' ||
          dirField === 'fall' ||
          dirField === 'decrease' ||
          dirField === 'negative' ||
          dirField === 'red' ||
          dirField === '-1' ||
          dirField === '2')
      ) {
        rankChange = -rawChange;
      } else {
        rankChange = rawChange;
      }
    }
  }

  const tournamentsRaw =
    parseLooseInt(row.tournaments) ??
    parseLooseInt(row.tournaments_count) ??
    parseLooseInt(row.tournamentsCount) ??
    parseLooseInt(row.tournament_count) ??
    parseLooseInt(row.tournaments_played) ??
    parseLooseInt(row.played) ??
    parseLooseInt(row.events);

  const playerIdRaw = p1?.id ?? row.player1_id ?? row.player_id ?? row.id;
  const playerId =
    playerIdRaw !== undefined && playerIdRaw !== null && String(playerIdRaw).trim()
      ? String(playerIdRaw).trim()
      : undefined;

  return {
    rank,
    previousRank,
    rankChange,
    name,
    countryCode,
    countryName,
    points,
    tournamentsCount: tournamentsRaw !== null && tournamentsRaw >= 0 ? tournamentsRaw : undefined,
    playerId,
  };
}

function toRowCandidateArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const rec = asRecord(value);
  if (!rec) return [];
  const vals = Object.values(rec);
  if (vals.length === 0) return [];
  // PHP/Laravel collections often serialize as {"0": {...}, "1": {...}}
  const objectVals = vals.filter((v) => asRecord(v) !== null);
  return objectVals.length >= Math.max(1, Math.floor(vals.length * 0.7)) ? objectVals : [];
}

function findDeepRankingRows(
  node: unknown,
  isDoubles: boolean,
  depth = 0,
): { rows: ExtranetRankingEntry[]; container: UnknownRecord | null } {
  if (depth > 4 || !node || typeof node !== 'object') {
    return { rows: [], container: null };
  }

  const directCandidates = toRowCandidateArray(node);
  if (directCandidates.length > 0) {
    const parsed: ExtranetRankingEntry[] = [];
    for (const item of directCandidates) {
      const row = parseExtranetRankingRow(item, isDoubles);
      if (row) parsed.push(row);
    }
    if (parsed.length > 0) {
      return { rows: parsed, container: null };
    }
  }

  const rec = asRecord(node);
  if (!rec) return { rows: [], container: null };

  let best: { rows: ExtranetRankingEntry[]; container: UnknownRecord | null } = {
    rows: [],
    container: null,
  };

  for (const val of Object.values(rec)) {
    if (!val || typeof val !== 'object') continue;
    const child = findDeepRankingRows(val, isDoubles, depth + 1);
    if (child.rows.length > best.rows.length) {
      best = { rows: child.rows, container: child.container ?? rec };
    }
  }
  return best;
}

export function parseExtranetRankingTableResponse(
  json: unknown,
  discipline: ExtranetDisciplineCode,
  page: number,
  pageKey: number,
  options: { cachePlayerData?: boolean; rankId?: number } = {},
): ExtranetRankingsPageResult {
  const root = asRecord(json);
  const resultsObj = asRecord(root?.results);
  const dataObj = asRecord(root?.data);
  const isDoubles = EXTRANET_RANKING_CATEGORIES[discipline].doubles;
  const shouldCachePlayers = options.cachePlayerData !== false;
  const isRaceTable = options.rankId === EXTRANET_RACE_RANK_ID;

  const candidateContainers: Array<{ value: unknown; metaObj: UnknownRecord | null }> = [
    { value: resultsObj?.data, metaObj: resultsObj },
    { value: asRecord(resultsObj?.ranking)?.data, metaObj: asRecord(resultsObj?.ranking) },
    { value: asRecord(resultsObj?.rankings)?.data, metaObj: asRecord(resultsObj?.rankings) },
    { value: asRecord(resultsObj?.table)?.data, metaObj: asRecord(resultsObj?.table) },
    { value: resultsObj?.rankings, metaObj: resultsObj },
    { value: resultsObj?.ranking, metaObj: resultsObj },
    { value: resultsObj?.items, metaObj: resultsObj },
    { value: resultsObj?.rows, metaObj: resultsObj },
    { value: resultsObj?.players, metaObj: resultsObj },
    { value: root?.results, metaObj: root },
    { value: dataObj?.data, metaObj: dataObj },
    { value: root?.data, metaObj: root },
    { value: root?.rankings, metaObj: root },
    { value: root?.ranking, metaObj: root },
    { value: root?.records, metaObj: root },
    { value: json, metaObj: root },
  ];

  let entries: ExtranetRankingEntry[] = [];
  let metaObj: UnknownRecord | null = resultsObj ?? dataObj ?? root;

  for (const cand of candidateContainers) {
    const rawRows = toRowCandidateArray(cand.value);
    if (rawRows.length === 0) continue;
    const parsed: ExtranetRankingEntry[] = [];
    for (const rawRow of rawRows) {
      const row = parseExtranetRankingRow(rawRow, isDoubles);
      if (row) {
        parsed.push(row);
        if (shouldCachePlayers) {
          const rec = asRecord(rawRow);
          if (rec) cacheExtranetPlayerData(discipline, row.name, rec, row.countryCode);
        }
      }
    }
    if (parsed.length > 0) {
      entries = parsed;
      metaObj = cand.metaObj ?? metaObj;
      break;
    }
  }

  // Deep structural fallback if BWF nests rows under an unexpected key
  if (entries.length === 0) {
    const deep = findDeepRankingRows(json, isDoubles);
    if (deep.rows.length > 0) {
      entries = deep.rows;
      metaObj = deep.container ?? metaObj;
    }
  }

  const perPage =
    parseLooseInt(metaObj?.per_page) ??
    parseLooseInt(metaObj?.perPage) ??
    parseLooseInt(resultsObj?.per_page) ??
    parseLooseInt(resultsObj?.perPage) ??
    parseLooseInt(root?.per_page) ??
    parseLooseInt(root?.perPage) ??
    (entries.length > 0 ? entries.length : pageKey);

  const explicitTotal =
    parseLooseInt(metaObj?.total) ??
    parseLooseInt(metaObj?.total_records) ??
    parseLooseInt(metaObj?.recordsTotal) ??
    parseLooseInt(resultsObj?.total) ??
    parseLooseInt(resultsObj?.total_records) ??
    parseLooseInt(resultsObj?.recordsTotal) ??
    parseLooseInt(root?.total) ??
    parseLooseInt(root?.recordsTotal) ??
    parseLooseInt(root?.recordsFiltered);

  const explicitLastPage =
    parseLooseInt(metaObj?.last_page) ??
    parseLooseInt(metaObj?.lastPage) ??
    parseLooseInt(resultsObj?.last_page) ??
    parseLooseInt(resultsObj?.lastPage) ??
    parseLooseInt(root?.last_page) ??
    parseLooseInt(root?.lastPage);

  const computedTotal =
    explicitTotal ??
    (explicitLastPage !== null ? explicitLastPage * Math.max(perPage, 1) : entries.length);

  // If API did not provide last_page or total, allow pagination to probe ahead when a full page arrived
  const inferredLastPage =
    explicitLastPage ??
    (explicitTotal !== null
      ? Math.max(1, Math.ceil(explicitTotal / Math.max(perPage, 1)))
      : entries.length >= Math.min(pageKey, 10)
        ? page + 50
        : page);

  const firstRawRow = (() => {
    for (const cand of candidateContainers) {
      const rawRows = toRowCandidateArray(cand.value);
      if (rawRows.length > 0) return asRecord(rawRows[0]);
    }
    return null;
  })();

  const pubObj =
    asRecord(root?.publication) ??
    asRecord(resultsObj?.publication) ??
    asRecord(metaObj?.publication) ??
    asRecord(root?.ranking_publication) ??
    asRecord(resultsObj?.ranking_publication) ??
    asRecord(firstRawRow?.publication) ??
    asRecord(firstRawRow?.ranking_publication);
  const rawDate =
    (typeof pubObj?.date === 'string' && pubObj.date) ||
    (typeof pubObj?.publication_date === 'string' && pubObj.publication_date) ||
    (typeof pubObj?.published_at === 'string' && pubObj.published_at) ||
    (typeof root?.publication_date === 'string' && root.publication_date) ||
    (typeof root?.publicationDate === 'string' && root.publicationDate) ||
    (typeof root?.date === 'string' && root.date) ||
    (typeof resultsObj?.publication_date === 'string' && resultsObj.publication_date) ||
    (typeof resultsObj?.publicationDate === 'string' && resultsObj.publicationDate) ||
    (typeof resultsObj?.date === 'string' && resultsObj.date) ||
    (typeof metaObj?.publication_date === 'string' && metaObj.publication_date) ||
    (typeof firstRawRow?.publication_date === 'string' && firstRawRow.publication_date) ||
    (typeof firstRawRow?.publicationDate === 'string' && firstRawRow.publicationDate) ||
    (typeof firstRawRow?.date === 'string' && firstRawRow.date) ||
    '';
  const asOfDate = extractIsoDate(rawDate) || null;
  if (asOfDate && !isRaceTable) {
    setExtranetOfficialRankingsDate(asOfDate);
  }
  const weekLabel =
    (typeof pubObj?.name === 'string' && pubObj.name.trim()) ||
    (typeof root?.week === 'string' && root.week.trim()) ||
    (asOfDate
      ? isRaceTable
        ? `Race to BWF World Tour Finals ${WORLD_TOUR_RACE_SEASON_YEAR} · ${asOfDate}`
        : `BWF World Rankings · ${asOfDate}`
      : null);

  return {
    discipline,
    page,
    pageKey: Math.max(perPage, 1),
    totalCount: Math.max(computedTotal, entries.length),
    lastPage: Math.max(inferredLastPage, 1),
    weekLabel,
    asOfDate,
    entries,
    firstRawRow,
  };
}

/**
 * Fetches a single page from the official BWF Extranet rankings table endpoint:
 * `GET https://extranet-lv.bwfbadminton.com/api/vue-rankingtable?rankId=...&catId=...&publicationId=0&doubles=...&searchKey=...&pageKey=...&page=...&drawCount=...`
 */
export async function fetchExtranetRankingsPage(
  discipline: ExtranetDisciplineCode,
  options: {
    rankId?: number;
    catId?: number;
    page?: number;
    pageKey?: number;
    searchKey?: string;
    drawCount?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ExtranetRankingsPageResult | null> {
  const cat = EXTRANET_RANKING_CATEGORIES[discipline];
  if (!cat) return null;

  const rankId =
    typeof options.rankId === 'number' && Number.isFinite(options.rankId) && options.rankId > 0
      ? Math.floor(options.rankId)
      : EXTRANET_WORLD_RANK_ID;
  const effectiveCatId =
    typeof options.catId === 'number' && Number.isFinite(options.catId) && options.catId > 0
      ? Math.floor(options.catId)
      : rankId === EXTRANET_RACE_RANK_ID
        ? getResolvedRaceCatId(discipline)
        : cat.catId;
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageKey = Math.max(10, Math.min(200, Math.floor(options.pageKey ?? 100)));
  const searchKey = (options.searchKey ?? '').trim();
  const dynamicDrawCount = (Math.floor(Date.now() / 1000) % 900000) + page;
  const drawCount =
    typeof options.drawCount === 'number' && Number.isFinite(options.drawCount) && options.drawCount > 0
      ? Math.floor(options.drawCount)
      : dynamicDrawCount;

  const params = new URLSearchParams({
    rankId: String(rankId),
    catId: String(effectiveCatId),
    publicationId: '0',
    doubles: cat.doubles ? 'true' : 'false',
    searchKey,
    pageKey: String(pageKey),
    page: String(page),
    drawCount: String(drawCount),
  });

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let localController: AbortController | null = null;
  let effectiveSignal = options.signal;
  if (!effectiveSignal && typeof AbortController !== 'undefined') {
    localController = new AbortController();
    effectiveSignal = localController.signal;
    timeoutId = setTimeout(() => localController?.abort(), 10000);
  }

  try {
    const res = await bwfExtranetFetch(
      `${BWF_EXTRANET_BASE}/api/vue-rankingtable?${params.toString()}`,
      { signal: effectiveSignal },
    );
    if (!res.ok) {
      lastExtranetFetchError =
        res.status === 403
          ? 'HTTP 403 (Cloudflare challenge) from extranet-lv.bwfbadminton.com'
          : `HTTP ${res.status} from extranet-lv.bwfbadminton.com`;
      return null;
    }

    const json = (await res.json()) as unknown;
    const parsed = parseExtranetRankingTableResponse(json, discipline, page, pageKey, {
      cachePlayerData: rankId === EXTRANET_WORLD_RANK_ID,
      rankId,
    });
    if (parsed.entries.length > 0) {
      lastExtranetFetchError = null;
    } else if (!searchKey && rankId === EXTRANET_WORLD_RANK_ID) {
      lastExtranetFetchError = 'Empty ranking table returned by extranet-lv.bwfbadminton.com';
    }
    return parsed;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      lastExtranetFetchError = 'Request timed out contacting extranet-lv.bwfbadminton.com';
    } else {
      lastExtranetFetchError =
        err instanceof Error && err.message
          ? `Blocked/network error contacting extranet-lv.bwfbadminton.com (${err.message})`
          : 'Network or CORS error contacting extranet-lv.bwfbadminton.com';
    }
    throw err;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
  }
}

/**
 * Fetches multiple pages of official BWF World Rankings directly from BWF Extranet
 * (defaulting to Top 500 per discipline, adapting automatically to the API's supported `pageKey`).
 */
export async function fetchExtranetRankingsForDiscipline(
  discipline: ExtranetDisciplineCode,
  options: {
    targetCount?: number;
    startPage?: number;
    pageKey?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ExtranetRankingsSyncPayload | null> {
  const targetCount = Math.max(50, Math.min(4000, Math.floor(options.targetCount ?? 500)));
  const startPage = Math.max(1, Math.floor(options.startPage ?? 1));

  // Try caller-supplied pageKey first (e.g. Stage 2 continuation), otherwise probe 100 -> 50 -> 25 -> 10
  const candidateKeys =
    options.pageKey && options.pageKey >= 10
      ? [options.pageKey, 100, 50, 25, 10].filter((v, idx, arr) => arr.indexOf(v) === idx)
      : [100, 50, 25, 10];

  let firstPage: ExtranetRankingsPageResult | null = null;
  let activePageKey = candidateKeys[0];
  for (const candidateKey of candidateKeys) {
    try {
      const attempt = await fetchExtranetRankingsPage(discipline, {
        page: startPage,
        pageKey: candidateKey,
        signal: options.signal,
      });
      if (attempt && attempt.entries.length > 0) {
        firstPage = attempt;
        activePageKey = candidateKey;
        break;
      }
    } catch {
      if (options.signal?.aborted) return null;
    }
  }

  if (!firstPage || firstPage.entries.length === 0) {
    return null;
  }

  const effectivePerPage = Math.max(firstPage.entries.length, 1);
  const desiredPages = Math.ceil(targetCount / effectivePerPage);
  const maxPagesCap = effectivePerPage >= 50 ? 60 : effectivePerPage >= 25 ? 100 : 120;
  const lastTargetPage = Math.min(
    firstPage.lastPage,
    startPage + Math.min(desiredPages, maxPagesCap) - 1,
  );

  const byKey = new Map<string, ExtranetRankingEntry>();
  const addEntry = (e: ExtranetRankingEntry) => {
    const key = `${e.rank}:${e.name.toLowerCase()}`;
    if (!byKey.has(key)) byKey.set(key, e);
  };
  for (const e of firstPage.entries) addEntry(e);

  const remainingPages: number[] = [];
  for (let p = startPage + 1; p <= lastTargetPage; p++) {
    remainingPages.push(p);
  }

  let reachedEnd = firstPage.entries.length < activePageKey && startPage >= firstPage.lastPage;
  let lastFetchedPage = startPage;

  // Fetch remaining pages in polite batches of 4
  for (let i = 0; i < remainingPages.length; i += 4) {
    if (options.signal?.aborted) break;
    const batch = remainingPages.slice(i, i + 4);
    const results = await Promise.all(
      batch.map((p) =>
        fetchExtranetRankingsPage(discipline, {
          page: p,
          pageKey: activePageKey,
          signal: options.signal,
        }).catch(() => null),
      ),
    );
    let addedAny = false;
    let reachedShortPage = false;
    for (let idx = 0; idx < results.length; idx++) {
      const pageRes = results[idx];
      if (!pageRes) {
        continue;
      }
      if (pageRes.entries.length === 0) {
        reachedShortPage = true;
        continue;
      }
      lastFetchedPage = Math.max(lastFetchedPage, batch[idx]);
      if (pageRes.entries.length < effectivePerPage) {
        reachedShortPage = true;
      }
      for (const e of pageRes.entries) {
        addEntry(e);
        addedAny = true;
      }
    }
    if (!addedAny || reachedShortPage) {
      reachedEnd = true;
      break;
    }
  }

  const entries = Array.from(byKey.values()).sort((a, b) => a.rank - b.rank);
  const nextPage =
    !reachedEnd && lastFetchedPage < firstPage.lastPage ? lastFetchedPage + 1 : null;

  return {
    discipline,
    rankingType: 'world',
    totalCount: Math.max(firstPage.totalCount, entries.length),
    weekLabel: firstPage.weekLabel,
    asOfDate: firstPage.asOfDate,
    fetchedAt: new Date().toISOString(),
    mode: startPage === 1 ? 'replace' : 'merge',
    pageKey: activePageKey,
    lastPage: firstPage.lastPage,
    nextPage,
    entries,
  };
}

/**
 * Determines whether an official BWF Extranet HSBC Race to Finals response (`rankId=9`)
 * is active or empty/awaiting publication.
 * Note: BWF's official World Tour Rankings (`bwfbadminton.com/rankings/?id=9`) starts the next
 * season's Race immediately after the prior Finals cutoff (including late-November / December
 * World Tour tournaments), so ANY non-empty official `rankId=9` publication MUST be displayed
 * verbatim as active rather than discarded by a calendar-year boundary check.
 */
export function detectRaceSeasonStatus(input: {
  entriesCount?: number;
  asOfDate?: string | null;
  weekLabel?: string | null;
  breakdownDates?: Array<string | null | undefined>;
  targetYear?: number;
  now?: Date;
}): 'active' | 'awaiting_season' {
  if (typeof input.entriesCount === 'number') {
    return input.entriesCount > 0 ? 'active' : 'awaiting_season';
  }
  return 'active';
}

function matchesRaceDisciplineFormat(
  entries: ExtranetRankingEntry[],
  isDoubles: boolean,
): boolean {
  if (entries.length === 0) return false;
  const sample = entries.slice(0, Math.min(10, entries.length));
  const slashCount = sample.filter((e) => e.name.includes(' / ')).length;
  return isDoubles ? slashCount >= Math.ceil(sample.length * 0.5) : slashCount <= Math.floor(sample.length * 0.2);
}

function cacheRaceCatIdBlockFromMatch(
  discipline: ExtranetDisciplineCode,
  matchedCatId: number,
): void {
  const idx = DISCIPLINE_ORDER.indexOf(discipline);
  if (idx < 0) return;
  const base = matchedCatId - idx;
  if (base >= 1) {
    for (let i = 0; i < DISCIPLINE_ORDER.length; i++) {
      resolvedRaceCatIds[DISCIPLINE_ORDER[i]] = base + i;
    }
  } else {
    resolvedRaceCatIds[discipline] = matchedCatId;
  }
}

function extractCategoriesFromExtranetMeta(
  node: unknown,
  depth = 0,
): Partial<Record<ExtranetDisciplineCode, number>> {
  const found: Partial<Record<ExtranetDisciplineCode, number>> = {};
  if (depth > 4 || !node || typeof node !== 'object') return found;

  const mapNameToDiscipline = (rawName: string): ExtranetDisciplineCode | null => {
    const lower = rawName.toLowerCase().trim();
    if (!lower || /junior|para|wheelchair|team|u19/.test(lower)) return null;
    if (/\bmen'?s?\s+singles\b|^ms$/.test(lower)) return 'MS';
    if (/\bwomen'?s?\s+singles\b|^ws$/.test(lower)) return 'WS';
    if (/\bmen'?s?\s+doubles\b|^md$/.test(lower)) return 'MD';
    if (/\bwomen'?s?\s+doubles\b|^wd$/.test(lower)) return 'WD';
    if (/\bmixed\s+doubles\b|^xd$/.test(lower)) return 'XD';
    return null;
  };

  if (Array.isArray(node)) {
    for (const item of node) {
      const rec = asRecord(item);
      if (!rec) continue;
      const id = parseLooseInt(rec.id ?? rec.cat_id ?? rec.catId ?? rec.category_id);
      const label = cleanText(rec.name ?? rec.title ?? rec.category_name ?? rec.slug ?? rec.code);
      if (id !== null && id > 0 && label) {
        const disc = mapNameToDiscipline(label);
        if (disc && !found[disc]) found[disc] = id;
      }
      if (Object.keys(found).length < 5) {
        const nested = extractCategoriesFromExtranetMeta(rec, depth + 1);
        for (const [k, v] of Object.entries(nested)) {
          const dk = k as ExtranetDisciplineCode;
          if (v && !found[dk]) found[dk] = v;
        }
      }
    }
    return found;
  }

  const rec = asRecord(node);
  if (!rec) return found;
  for (const val of Object.values(rec)) {
    if (!val || typeof val !== 'object') continue;
    const child = extractCategoriesFromExtranetMeta(val, depth + 1);
    for (const [k, v] of Object.entries(child)) {
      const dk = k as ExtranetDisciplineCode;
      if (v && !found[dk]) found[dk] = v;
    }
  }
  return found;
}

async function discoverRaceCategoriesFromExtranet(
  signal?: AbortSignal,
): Promise<Partial<Record<ExtranetDisciplineCode, number>>> {
  const endpoints = [
    `${BWF_EXTRANET_BASE}/api/vue-ranking-categories?rankId=${EXTRANET_RACE_RANK_ID}`,
    `${BWF_EXTRANET_BASE}/api/vue-rankingcategories?rankId=${EXTRANET_RACE_RANK_ID}`,
    `${BWF_EXTRANET_BASE}/api/vue-ranking?rankId=${EXTRANET_RACE_RANK_ID}`,
  ];
  const results = await Promise.all(
    endpoints.map(async (url) => {
      try {
        const res = await bwfExtranetFetch(url, { signal });
        if (!res.ok) return {};
        const json = (await res.json()) as unknown;
        return extractCategoriesFromExtranetMeta(json);
      } catch {
        return {};
      }
    }),
  );
  const merged: Partial<Record<ExtranetDisciplineCode, number>> = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r)) {
      const dk = k as ExtranetDisciplineCode;
      if (v && !merged[dk]) merged[dk] = v;
    }
  }
  return merged;
}

/**
 * Fetches official BWF World Tour Rankings (HSBC Race to Finals 2027) directly from BWF Extranet
 * (`rankId=9`, corresponding to `https://bwfbadminton.com/rankings/?id=9`).
 * Auto-resolves the exact official `catId` for `rankId=9` (checking `47..51`, `6..10`, Extranet
 * category metadata, and secondary category blocks) and never falls back to Wikipedia or mirrors.
 */
export async function fetchExtranetRaceRankingsForDiscipline(
  discipline: ExtranetDisciplineCode,
  options: {
    targetCount?: number;
    startPage?: number;
    pageKey?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ExtranetRankingsSyncPayload | null> {
  const targetCount = Math.max(50, Math.min(2000, Math.floor(options.targetCount ?? 300)));
  const startPage = Math.max(1, Math.floor(options.startPage ?? 1));
  const discIndex = DISCIPLINE_ORDER.indexOf(discipline);
  const isDoubles = EXTRANET_RANKING_CATEGORIES[discipline].doubles;
  const candidateKeys =
    options.pageKey && options.pageKey >= 10
      ? [options.pageKey, 100, 50, 25].filter((v, idx, arr) => arr.indexOf(v) === idx)
      : [100, 50, 25];

  let firstPage: ExtranetRankingsPageResult | null = null;
  let activePageKey = candidateKeys[0];
  let activeCatId = getResolvedRaceCatId(discipline);
  let receivedEmpty200: ExtranetRankingsPageResult | null = null;

  const tryCatId = async (
    catId: number,
    pageKey: number,
  ): Promise<{ catId: number; pageKey: number; res: ExtranetRankingsPageResult | null }> => {
    try {
      const res = await fetchExtranetRankingsPage(discipline, {
        rankId: EXTRANET_RACE_RANK_ID,
        catId,
        page: startPage,
        pageKey,
        signal: options.signal,
      });
      return { catId, pageKey, res };
    } catch {
      return { catId, pageKey, res: null };
    }
  };

  // Step 1: If we already resolved a valid catId for rankId=9, query it directly (trying pageKeys)
  if (resolvedRaceCatIds[discipline]) {
    for (const candidateKey of candidateKeys) {
      if (options.signal?.aborted) return null;
      const attempt = await tryCatId(resolvedRaceCatIds[discipline]!, candidateKey);
      if (!attempt.res) continue;
      if (attempt.res.entries.length > 0 && matchesRaceDisciplineFormat(attempt.res.entries, isDoubles)) {
        firstPage = attempt.res;
        activePageKey = candidateKey;
        activeCatId = attempt.catId;
        break;
      }
      receivedEmpty200 = attempt.res;
    }
  }

  // Step 2: Primary parallel probe of official rankId=9 catId (`47..51`) AND global catId (`6..10`)
  if (!firstPage && !options.signal?.aborted) {
    const primaryCatIds = [
      EXTRANET_RACE_CATEGORIES[discipline].catId, // 47..51
      EXTRANET_RANKING_CATEGORIES[discipline].catId, // 6..10
    ].filter((id, idx, arr) => arr.indexOf(id) === idx);

    for (const candidateKey of [candidateKeys[0], 25].filter((v, idx, arr) => arr.indexOf(v) === idx)) {
      if (options.signal?.aborted) return null;
      const probeResults = await Promise.all(primaryCatIds.map((cid) => tryCatId(cid, candidateKey)));
      for (const item of probeResults) {
        if (!item.res) continue;
        if (item.res.entries.length > 0 && matchesRaceDisciplineFormat(item.res.entries, isDoubles)) {
          firstPage = item.res;
          activePageKey = item.pageKey;
          activeCatId = item.catId;
          cacheRaceCatIdBlockFromMatch(discipline, item.catId);
          break;
        }
        receivedEmpty200 = item.res;
      }
      if (firstPage) break;
    }
  }

  // Step 3: Secondary discovery via Extranet category metadata + alternative BWF category blocks
  if (!firstPage && receivedEmpty200 && !options.signal?.aborted) {
    const discovered = await discoverRaceCategoriesFromExtranet(options.signal);
    const secondaryCatIds: number[] = [];
    if (discovered[discipline]) {
      secondaryCatIds.push(discovered[discipline]!);
    }
    for (const base of [57, 21, 26, 31, 36, 41, 52, 62, 71]) {
      const cid = base + Math.max(0, discIndex);
      if (
        cid !== EXTRANET_RACE_CATEGORIES[discipline].catId &&
        cid !== EXTRANET_RANKING_CATEGORIES[discipline].catId &&
        !secondaryCatIds.includes(cid)
      ) {
        secondaryCatIds.push(cid);
      }
    }

    const probeResults = await Promise.all(secondaryCatIds.map((cid) => tryCatId(cid, 25)));
    for (const item of probeResults) {
      if (!item.res) continue;
      if (item.res.entries.length > 0 && matchesRaceDisciplineFormat(item.res.entries, isDoubles)) {
        firstPage = item.res;
        activePageKey = item.pageKey;
        activeCatId = item.catId;
        if (Object.keys(discovered).length >= 5) {
          for (const d of DISCIPLINE_ORDER) {
            if (discovered[d]) resolvedRaceCatIds[d] = discovered[d];
          }
        } else {
          cacheRaceCatIdBlockFromMatch(discipline, item.catId);
        }
        break;
      }
    }
  }

  if (!firstPage) {
    if (receivedEmpty200) {
      lastExtranetFetchError = null;
      return {
        discipline,
        rankingType: 'race',
        seasonYear: WORLD_TOUR_RACE_SEASON_YEAR,
        seasonStatus: 'awaiting_season',
        latestPublishedDate: receivedEmpty200.asOfDate,
        totalCount: 0,
        weekLabel: `Race to BWF World Tour Finals ${WORLD_TOUR_RACE_SEASON_YEAR}`,
        asOfDate: null,
        fetchedAt: new Date().toISOString(),
        mode: 'replace',
        pageKey: activePageKey,
        lastPage: 1,
        nextPage: null,
        entries: [],
      };
    }
    return null;
  }

  const effectivePerPage = Math.max(firstPage.entries.length, 1);
  const desiredPages = Math.ceil(targetCount / effectivePerPage);
  const maxPagesCap = effectivePerPage >= 50 ? 20 : 40;
  const lastTargetPage = Math.min(
    firstPage.lastPage,
    startPage + Math.min(desiredPages, maxPagesCap) - 1,
  );

  const byKey = new Map<string, ExtranetRankingEntry>();
  const addEntry = (e: ExtranetRankingEntry) => {
    const key = `${e.rank}:${e.name.toLowerCase()}`;
    if (!byKey.has(key)) byKey.set(key, e);
  };
  for (const e of firstPage.entries) addEntry(e);

  const remainingPages: number[] = [];
  for (let p = startPage + 1; p <= lastTargetPage; p++) {
    remainingPages.push(p);
  }

  let reachedEnd = firstPage.entries.length < activePageKey && startPage >= firstPage.lastPage;
  let lastFetchedPage = startPage;

  for (let i = 0; i < remainingPages.length; i += 4) {
    if (options.signal?.aborted) break;
    const batch = remainingPages.slice(i, i + 4);
    const results = await Promise.all(
      batch.map((p) =>
        fetchExtranetRankingsPage(discipline, {
          rankId: EXTRANET_RACE_RANK_ID,
          catId: activeCatId,
          page: p,
          pageKey: activePageKey,
          signal: options.signal,
        }).catch(() => null),
      ),
    );
    let addedAny = false;
    let reachedShortPage = false;
    for (let idx = 0; idx < results.length; idx++) {
      const pageRes = results[idx];
      if (!pageRes) continue;
      if (pageRes.entries.length === 0) {
        reachedShortPage = true;
        continue;
      }
      lastFetchedPage = Math.max(lastFetchedPage, batch[idx]);
      if (pageRes.entries.length < effectivePerPage) {
        reachedShortPage = true;
      }
      for (const e of pageRes.entries) {
        addEntry(e);
        addedAny = true;
      }
    }
    if (!addedAny || reachedShortPage) {
      reachedEnd = true;
      break;
    }
  }

  const entries = Array.from(byKey.values()).sort((a, b) => a.rank - b.rank);
  const nextPage =
    !reachedEnd && lastFetchedPage < firstPage.lastPage ? lastFetchedPage + 1 : null;

  return {
    discipline,
    rankingType: 'race',
    seasonYear: WORLD_TOUR_RACE_SEASON_YEAR,
    seasonStatus: detectRaceSeasonStatus({ entriesCount: entries.length }),
    latestPublishedDate: firstPage.asOfDate,
    totalCount: Math.max(firstPage.totalCount, entries.length),
    weekLabel:
      firstPage.weekLabel ||
      `Race to BWF World Tour Finals ${WORLD_TOUR_RACE_SEASON_YEAR}`,
    asOfDate: firstPage.asOfDate,
    fetchedAt: new Date().toISOString(),
    mode: startPage === 1 ? 'replace' : 'merge',
    pageKey: activePageKey,
    lastPage: firstPage.lastPage,
    nextPage,
    entries,
  };
}

// ============================================================================
// DIRECT BWF EXTRANET 52-WEEK RANKING BREAKDOWN (`/api/vue-rankingbreakdown`)
// ============================================================================

export interface ExtranetBreakdownTournament {
  tournament: string;
  date: string | null;
  round: string;
  points: number;
  counted: boolean | null;
  url?: string;
}

export interface ExtranetPlayerBreakdownResult {
  discipline: ExtranetDisciplineCode;
  name: string;
  officialPoints: number;
  tournamentsCount: number | null;
  tournaments: ExtranetBreakdownTournament[];
}

interface CachedExtranetPlayerRow {
  row: UnknownRecord;
  countryCode: string;
}

const extranetRawPlayerDataCache = new Map<string, CachedExtranetPlayerRow>();
const extranetRawPlayerDataByTokens = new Map<string, CachedExtranetPlayerRow>();

function normalizeExtranetCountryCode(countryCode?: string | null): string {
  const code = (countryCode ?? '').trim().toUpperCase();
  return code && code !== 'INT' ? code : '';
}

function normalizeExtranetNameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeExtranetTokenKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .sort()
    .join(' ');
}

function cacheExtranetPlayerData(
  discipline: ExtranetDisciplineCode,
  name: string,
  rawRow: UnknownRecord,
  countryCode?: string | null,
): void {
  const code = normalizeExtranetCountryCode(countryCode);
  const entry: CachedExtranetPlayerRow = { row: rawRow, countryCode: code };
  const exactBase = `${discipline}:${normalizeExtranetNameKey(name)}`;
  if (code) {
    extranetRawPlayerDataCache.set(`${exactBase}:${code}`, entry);
  }
  const existingExact = extranetRawPlayerDataCache.get(exactBase);
  if (!existingExact || !code || existingExact.countryCode === code) {
    extranetRawPlayerDataCache.set(exactBase, entry);
  }

  const tokenPart = normalizeExtranetTokenKey(name);
  if (tokenPart.length > 3) {
    const tokenBase = `${discipline}:${tokenPart}`;
    if (code) {
      extranetRawPlayerDataByTokens.set(`${tokenBase}:${code}`, entry);
    }
    const existingTok = extranetRawPlayerDataByTokens.get(tokenBase);
    if (!existingTok || !code || existingTok.countryCode === code) {
      extranetRawPlayerDataByTokens.set(tokenBase, entry);
    }
  }
}

export function getCachedExtranetPlayerData(
  discipline: ExtranetDisciplineCode,
  name: string,
  countryCode?: string | null,
): UnknownRecord | null {
  const code = normalizeExtranetCountryCode(countryCode);
  const exactBase = `${discipline}:${normalizeExtranetNameKey(name)}`;
  if (code) {
    const exactCountry = extranetRawPlayerDataCache.get(`${exactBase}:${code}`);
    if (exactCountry) return exactCountry.row;
  }
  const exact = extranetRawPlayerDataCache.get(exactBase);
  if (exact && (!code || !exact.countryCode || exact.countryCode === code)) {
    return exact.row;
  }

  const tokenPart = normalizeExtranetTokenKey(name);
  if (tokenPart.length > 3) {
    const tokenBase = `${discipline}:${tokenPart}`;
    if (code) {
      const tokCountry = extranetRawPlayerDataByTokens.get(`${tokenBase}:${code}`);
      if (tokCountry) return tokCountry.row;
    }
    const byTokens = extranetRawPlayerDataByTokens.get(tokenBase);
    if (byTokens && (!code || !byTokens.countryCode || byTokens.countryCode === code)) {
      return byTokens.row;
    }
  }
  return null;
}

export function clearExtranetPlayerDataCache(discipline?: ExtranetDisciplineCode): void {
  if (!discipline) {
    extranetRawPlayerDataCache.clear();
    extranetRawPlayerDataByTokens.clear();
    return;
  }
  const prefix = `${discipline}:`;
  for (const key of extranetRawPlayerDataCache.keys()) {
    if (key.startsWith(prefix)) extranetRawPlayerDataCache.delete(key);
  }
  for (const key of extranetRawPlayerDataByTokens.keys()) {
    if (key.startsWith(prefix)) extranetRawPlayerDataByTokens.delete(key);
  }
}

export function getCachedExtranetOfficialPoints(
  discipline: ExtranetDisciplineCode,
  name: string,
  countryCode?: string | null,
): number {
  const raw = getCachedExtranetPlayerData(discipline, name, countryCode);
  if (!raw) return 0;
  const cat = EXTRANET_RANKING_CATEGORIES[discipline];
  const parsed = parseExtranetRankingRow(raw, Boolean(cat?.doubles));
  return parsed && parsed.points > 0 ? parsed.points : 0;
}

function normalizeBreakdownRoundLabel(raw: unknown): string {
  const cleaned = cleanText(
    typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : raw,
  );
  if (!cleaned) return 'Main Draw';
  const lower = cleaned.toLowerCase();
  if (lower === '1' || lower === 'w' || lower === 'win' || lower === 'winner') return 'Winner';
  if (lower === '2' || lower === 'f' || lower === 'ru' || lower === 'runner-up' || lower === 'finalist') {
    return 'Runner-up';
  }
  if (lower === '3' || lower === '3/4' || lower === '3-4' || lower === 'sf' || lower === 'semi-final' || lower === 'semifinal') {
    return 'Semifinalist';
  }
  if (lower === '5' || lower === '5/8' || lower === '5-8' || lower === 'qf' || lower === 'quarter-final' || lower === 'quarterfinal') {
    return 'Quarterfinalist';
  }
  if (lower === '9' || lower === '9/16' || lower === '9-16' || lower === 'r16') return 'R16';
  if (lower === '17' || lower === '17/32' || lower === '17-32' || lower === 'r32') return 'R32';
  if (lower === '33' || lower === '33/64' || lower === '33-64' || lower === 'r64') return 'R64';
  if (lower === '65' || lower === '65/128' || lower === '65-128' || lower === 'r128') return 'R128';
  return cleaned;
}

function parseOptionalCountedFlag(row: UnknownRecord): boolean | null {
  const flagCandidates = [
    row.ranking_calc,
    row.rankingCalc,
    row.is_counted,
    row.isCounted,
    row.counted,
    row.used,
    row.is_used,
    row.isUsed,
    row.included,
    row.in_ranking,
    row.inRanking,
    row.best_ten,
    row.bestTen,
  ];
  for (const val of flagCandidates) {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number' && (val === 0 || val === 1)) return val === 1;
    if (typeof val === 'string') {
      const lower = val.trim().toLowerCase();
      if (lower === '1' || lower === 'true' || lower === 'yes' || lower === 'counted' || lower === 'used') {
        return true;
      }
      if (lower === '0' || lower === 'false' || lower === 'no' || lower === 'uncounted' || lower === 'unused') {
        return false;
      }
    }
  }
  return null;
}

function parseExtranetBreakdownRow(
  rawItem: unknown,
  forcedCounted: boolean | null = null,
): ExtranetBreakdownTournament | null {
  const row = asRecord(rawItem);
  if (!row) return null;

  const tmtObj =
    asRecord(row.tournament_model) ??
    asRecord(row.tournamentModel) ??
    asRecord(row.tournament) ??
    asRecord(row.tmt_model) ??
    asRecord(row.tmtModel) ??
    asRecord(row.tmt);

  const tournament =
    cleanText(
      row.tournament_name ??
        row.tournamentName ??
        row.tmt_name ??
        row.tmtName ??
        row.event_name ??
        row.eventName ??
        row.name ??
        row.title ??
        (typeof row.tournament === 'string' ? row.tournament : ''),
    ) ||
    cleanText(
      tmtObj?.name ?? tmtObj?.title ?? tmtObj?.tournament_name ?? tmtObj?.tmt_name,
    );

  if (!tournament) return null;

  const points =
    parseLooseInt(row.points) ??
    parseLooseInt(row.point) ??
    parseLooseInt(row.rank_points) ??
    parseLooseInt(row.ranking_points) ??
    parseLooseInt(row.total_points) ??
    parseLooseInt(row.score) ??
    parseLooseInt(row.pts);

  if (points === null || points < 0) return null;

  const round = normalizeBreakdownRoundLabel(
    row.result ??
      row.round ??
      row.round_name ??
      row.roundName ??
      row.finish ??
      row.position ??
      row.pos ??
      row.rank ??
      row.place ??
      row.stage,
  );

  const rawDate =
    row.date ??
    row.end_date ??
    row.endDate ??
    row.start_date ??
    row.startDate ??
    row.tournament_date ??
    row.tmt_date ??
    row.week_date ??
    tmtObj?.end_date ??
    tmtObj?.start_date ??
    tmtObj?.date;
  const isoDate = typeof rawDate === 'string' ? extractIsoDate(rawDate) : '';
  const date = isoDate || (typeof rawDate === 'string' && rawDate.trim() ? cleanText(rawDate) : null);

  let url: string | undefined;
  const rawUrl = row.url ?? row.tmt_url ?? row.link ?? tmtObj?.url ?? tmtObj?.tmtLink;
  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      url = trimmed;
    } else if (trimmed.startsWith('/')) {
      url = `https://bwfbadminton.com${trimmed}`;
    }
  } else if (tmtObj?.id && tmtObj?.slug) {
    url = `https://bwfbadminton.com/tournament/${encodeURIComponent(String(tmtObj.id))}/${encodeURIComponent(String(tmtObj.slug))}/`;
  }

  const counted = forcedCounted !== null ? forcedCounted : parseOptionalCountedFlag(row);

  return {
    tournament,
    date,
    round,
    points,
    counted,
    url,
  };
}

function findDeepBreakdownRows(
  node: unknown,
  depth = 0,
): ExtranetBreakdownTournament[] {
  if (depth > 4 || !node || typeof node !== 'object') return [];
  const direct = toRowCandidateArray(node);
  if (direct.length > 0) {
    const parsed: ExtranetBreakdownTournament[] = [];
    for (const item of direct) {
      const row = parseExtranetBreakdownRow(item);
      if (row) parsed.push(row);
    }
    if (parsed.length > 0) return parsed;
  }
  const rec = asRecord(node);
  if (!rec) return [];
  let best: ExtranetBreakdownTournament[] = [];
  for (const val of Object.values(rec)) {
    if (!val || typeof val !== 'object') continue;
    const child = findDeepBreakdownRows(val, depth + 1);
    if (child.length > best.length) best = child;
  }
  return best;
}

export function parseExtranetRankingBreakdownResponse(
  json: unknown,
  discipline: ExtranetDisciplineCode,
  name: string,
  fallbackOfficialPoints = 0,
  fallbackTournamentsCount: number | null = null,
): ExtranetPlayerBreakdownResult {
  const root = asRecord(json);
  const resultsObj = asRecord(root?.results);
  const dataObj = asRecord(root?.data);

  const tournaments: ExtranetBreakdownTournament[] = [];

  // Pattern A: split counted/used and uncounted/other arrays
  const countedBuckets = [
    resultsObj?.counted,
    resultsObj?.used,
    resultsObj?.counting,
    resultsObj?.included,
    root?.counted,
    root?.used,
  ];
  const uncountedBuckets = [
    resultsObj?.uncounted,
    resultsObj?.unused,
    resultsObj?.other,
    resultsObj?.excluded,
    resultsObj?.not_counted,
    root?.uncounted,
    root?.unused,
    root?.other,
  ];
  let foundSplit = false;
  for (const b of countedBuckets) {
    const arr = toRowCandidateArray(b);
    if (arr.length > 0) {
      for (const item of arr) {
        const parsed = parseExtranetBreakdownRow(item, true);
        if (parsed) {
          tournaments.push(parsed);
          foundSplit = true;
        }
      }
    }
  }
  if (foundSplit) {
    for (const b of uncountedBuckets) {
      const arr = toRowCandidateArray(b);
      for (const item of arr) {
        const parsed = parseExtranetBreakdownRow(item, false);
        if (parsed) tournaments.push(parsed);
      }
    }
  }

  // Pattern B: single list of 52-week tournaments (with optional ranking_calc/counted flag per row)
  if (tournaments.length === 0) {
    const listCandidates = [
      resultsObj?.data,
      resultsObj?.breakdown,
      resultsObj?.tournaments,
      resultsObj?.points,
      resultsObj?.items,
      resultsObj?.rows,
      root?.results,
      dataObj?.data,
      root?.data,
      root?.breakdown,
      root?.tournaments,
      json,
    ];
    for (const cand of listCandidates) {
      const arr = toRowCandidateArray(cand);
      if (arr.length === 0) continue;
      const parsed: ExtranetBreakdownTournament[] = [];
      for (const item of arr) {
        const row = parseExtranetBreakdownRow(item);
        if (row) parsed.push(row);
      }
      if (parsed.length > 0) {
        tournaments.push(...parsed);
        break;
      }
    }
  }

  // Pattern C: deep structural scan
  if (tournaments.length === 0) {
    tournaments.push(...findDeepBreakdownRows(json));
  }

  const countedRows = tournaments.filter((t) => t.counted === true);
  const countedSum = countedRows.reduce((sum, t) => sum + t.points, 0);
  const hasCompleteCountedSet =
    countedSum > 0 &&
    (countedRows.length === 10 ||
      (countedRows.length === tournaments.length && tournaments.length <= 10));
  const officialPoints =
    fallbackOfficialPoints > 0
      ? fallbackOfficialPoints
      : countedSum > 0
        ? countedSum
        : [...tournaments]
            .sort((a, b) => b.points - a.points)
            .slice(0, 10)
            .reduce((sum, t) => sum + t.points, 0);

  return {
    discipline,
    name,
    officialPoints: hasCompleteCountedSet && fallbackOfficialPoints <= 0 ? countedSum : officialPoints,
    tournamentsCount: fallbackTournamentsCount ?? (tournaments.length > 0 ? tournaments.length : null),
    tournaments,
  };
}

/**
 * Fetches the official 52-week ranking points breakdown for a specific player/pair directly from:
 * `GET https://extranet-lv.bwfbadminton.com/api/vue-rankingbreakdown?rankId=2&catId=...&playerData=...`
 */
export async function fetchExtranetRankingBreakdown(
  discipline: ExtranetDisciplineCode,
  rawPlayerData: UnknownRecord,
  options: {
    rankId?: number;
    name?: string;
    officialPoints?: number;
    tournamentsCount?: number | null;
    signal?: AbortSignal;
  } = {},
): Promise<ExtranetPlayerBreakdownResult | null> {
  const cat = EXTRANET_RANKING_CATEGORIES[discipline];
  if (!cat) return null;

  const rankId =
    typeof options.rankId === 'number' && Number.isFinite(options.rankId) && options.rankId > 0
      ? Math.floor(options.rankId)
      : EXTRANET_WORLD_RANK_ID;
  const effectiveCatId =
    rankId === EXTRANET_RACE_RANK_ID ? getResolvedRaceCatId(discipline) : cat.catId;

  const params = new URLSearchParams({
    rankId: String(rankId),
    catId: String(effectiveCatId),
    playerData: JSON.stringify(rawPlayerData),
  });

  const res = await bwfExtranetFetch(
    `${BWF_EXTRANET_BASE}/api/vue-rankingbreakdown?${params.toString()}`,
    { signal: options.signal },
  );
  if (!res.ok) return null;

  const json = (await res.json()) as unknown;
  const parsedRow = parseExtranetRankingRow(rawPlayerData, cat.doubles);
  const fallbackName = options.name || parsedRow?.name || 'Player';
  // Prefer official points directly from the Extranet row (any field alias); only fall back to
  // caller options.officialPoints AFTER checking the breakdown's own counted tournament sum.
  const rowOfficialPts = parsedRow && parsedRow.points > 0 ? parsedRow.points : 0;
  const fallbackCount =
    parsedRow?.tournamentsCount ??
    parseLooseInt(rawPlayerData.tournaments) ??
    options.tournamentsCount ??
    null;

  const parsed = parseExtranetRankingBreakdownResponse(
    json,
    discipline,
    fallbackName,
    rowOfficialPts,
    fallbackCount,
  );
  if (parsed.tournaments.length === 0) return null;

  const resolvedOfficialPoints =
    parsed.officialPoints > 0 ? parsed.officialPoints : (options.officialPoints ?? 0);
  return {
    ...parsed,
    officialPoints: resolvedOfficialPoints,
  };
}


