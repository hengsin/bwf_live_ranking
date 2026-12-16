import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CurrentWeekTournaments } from './components/CurrentWeekTournaments';
import { LeaderHero } from './components/LeaderHero';
import { MobileBottomNav } from './components/MobileBottomNav';
import { RankingsTable } from './components/RankingsTable';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { UpdateNotifierBanner } from './components/UpdateNotifierBanner';

const HeadToHeadView = lazy(() =>
  import('./components/HeadToHeadView').then((m) => ({ default: m.HeadToHeadView })),
);
const WatchlistView = lazy(() =>
  import('./components/WatchlistView').then((m) => ({ default: m.WatchlistView })),
);
const PlayerDossierDrawer = lazy(() =>
  import('./components/PlayerDossierDrawer').then((m) => ({ default: m.PlayerDossierDrawer })),
);
import { DISCIPLINES } from './types/rankings';
import type {
  CurrentWeekResponse,
  DisciplineCode,
  RankedEntry,
  RankingMode,
  RankingsResponse,
  SortDirection,
  SortField,
  WatchlistItem,
  WorkspaceView,
} from './types/rankings';
import {
  EXTRANET_RACE_RANK_ID,
  clearExtranetPlayerDataCache,
  fetchExtranetCurrentWeekDataset,
  fetchExtranetRaceRankingsForDiscipline,
  fetchExtranetRankingBreakdown,
  fetchExtranetRankingsForDiscipline,
  fetchExtranetRankingsPage,
  getCachedExtranetPlayerData,
  getLastExtranetFetchError,
} from '../bwfExtranet';
import {
  apiFetch,
  invalidateApiCache,
  isCapacitorNativeContext,
  isChromeExtensionContext,
} from './utils/apiFetch';
import { useMobileLayout } from './utils/platform';
import { useI18n } from './lib/i18n';

const WATCHLIST_STORAGE_KEY = 'shuttlerank_bwf_watchlist_v1';
const PAGE_SIZE_STORAGE_KEY = 'shuttlerank_bwf_pagesize_v1';

function loadInitialWatchlist(): WatchlistItem[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WatchlistItem[]) : [];
  } catch {
    return [];
  }
}

function loadInitialPageSize(): number {
  try {
    const raw = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if ([10, 20, 25, 50, 100].includes(raw)) return raw;
  } catch {
    // ignore
  }
  return 25;
}

export default function App() {
  const { isMobile } = useMobileLayout();
  const { t, getDisciplineLabel } = useI18n();
  const [activeDiscipline, setActiveDiscipline] = useState<DisciplineCode>('MS');
  const [rankingMode, setRankingMode] = useState<RankingMode>('live');
  const [activeView, setActiveView] = useState<WorkspaceView>('rankings');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Server-backed pagination, search, country filter, active-week filter, and sorting
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => loadInitialPageSize());
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [onlyActive, setOnlyActive] = useState(false);
  const [sortField, setSortField] = useState<SortField>('rank');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [currentData, setCurrentData] = useState<RankingsResponse | null>(null);
  const [currentWeekData, setCurrentWeekData] = useState<CurrentWeekResponse | null>(null);
  const [weekLoading, setWeekLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [currentError, setCurrentError] = useState<string | null>(null);
  const manualRefreshingRef = useRef(false);

  const [selectedPlayer, setSelectedPlayer] = useState<RankedEntry | null>(null);
  const [compareIdsByDiscipline, setCompareIdsByDiscipline] = useState<
    Partial<Record<DisciplineCode, string[]>>
  >({});

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    loadInitialWatchlist(),
  );

  const abortControllerRef = useRef<AbortController | null>(null);

  // Debounce search input cleanly so typing stays responsive
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(pageSize));
    } catch {
      // Ignore storage quota errors
    }
  }, [pageSize]);

  const [extranetSyncVersion, setExtranetSyncVersion] = useState(0);
  const syncRefreshTimerRef = useRef<number | null>(null);
  const scheduleSyncRefresh = useCallback((immediate = false) => {
    invalidateApiCache('/api/rankings');
    if (immediate) {
      if (syncRefreshTimerRef.current !== null) {
        window.clearTimeout(syncRefreshTimerRef.current);
        syncRefreshTimerRef.current = null;
      }
      setExtranetSyncVersion((v) => v + 1);
      return;
    }
    if (syncRefreshTimerRef.current !== null) return;
    syncRefreshTimerRef.current = window.setTimeout(() => {
      syncRefreshTimerRef.current = null;
      invalidateApiCache('/api/rankings');
      setExtranetSyncVersion((v) => v + 1);
    }, 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (syncRefreshTimerRef.current !== null) {
        window.clearTimeout(syncRefreshTimerRef.current);
      }
    };
  }, []);

  const extranetSyncInFlightRef = useRef<Promise<boolean> | null>(null);
  const extranetRankingsSyncInFlightRef = useRef<Map<DisciplineCode, Promise<boolean>>>(new Map());
  const syncedRankingDisciplinesRef = useRef<Map<DisciplineCode, number>>(new Map());
  const failedRankingSyncAttemptRef = useRef<Map<DisciplineCode, number>>(new Map());
  const extranetRaceSyncInFlightRef = useRef<Map<DisciplineCode, Promise<boolean>>>(new Map());
  const syncedRaceDisciplinesRef = useRef<Map<DisciplineCode, number>>(new Map());
  const failedRaceSyncAttemptRef = useRef<Map<DisciplineCode, number>>(new Map());
  const activeDisciplineRef = useRef<DisciplineCode>(activeDiscipline);
  activeDisciplineRef.current = activeDiscipline;
  const searchedExtranetKeysRef = useRef<Set<string>>(new Set());
  const syncedBreakdownKeysRef = useRef<Set<string>>(new Set());
  const inFlightBreakdownKeysRef = useRef<Set<string>>(new Set());
  const breakdownSyncInFlightRef = useRef<Map<DisciplineCode, Promise<boolean>>>(new Map());
  const breakdownSyncPendingRef = useRef<Set<DisciplineCode>>(new Set());

  const syncClientExtranet = useCallback(async (): Promise<boolean> => {
    // Native Android & Chrome Extension run bwfLiveEngine directly inside Chromium/WebView,
    // so they already query BWF Extranet directly without needing a browser->server POST hop.
    if (isCapacitorNativeContext() || isChromeExtensionContext()) {
      return false;
    }
    if (extranetSyncInFlightRef.current) {
      return extranetSyncInFlightRef.current;
    }
    const task = (async () => {
      try {
        const payload = await fetchExtranetCurrentWeekDataset();
        if (!payload || payload.tournaments.length === 0) return false;
        const res = await apiFetch('/api/tournaments/extranet-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        return res.ok;
      } catch {
        return false;
      }
    })().finally(() => {
      extranetSyncInFlightRef.current = null;
    });
    extranetSyncInFlightRef.current = task;
    return task;
  }, []);

  const syncExtranetBreakdownsForEntries = useCallback(
    async (
      discipline: DisciplineCode,
      entries: RankedEntry[],
      options: { force?: boolean; allowSearchLookup?: boolean; notifyOnChunk?: boolean } = {},
    ): Promise<boolean> => {
      if (isCapacitorNativeContext() || isChromeExtensionContext() || entries.length === 0) {
        return false;
      }

      const toFetch: Array<{
        entry: RankedEntry;
        key: string;
        rawRow: Record<string, unknown> | null;
      }> = [];
      const seenKeys = new Set<string>();

      for (const entry of entries) {
        const code = (entry.countryCode || '').trim().toUpperCase();
        const key = `${discipline}:${entry.name.toLowerCase()}:${code}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        if (!options.force && entry.hasExactBreakdown) {
          syncedBreakdownKeysRef.current.add(key);
          continue;
        }
        if (!options.force && syncedBreakdownKeysRef.current.has(key)) continue;
        if (inFlightBreakdownKeysRef.current.has(key)) continue;
        const rawRow = getCachedExtranetPlayerData(discipline, entry.name, entry.countryCode);
        if (!rawRow && !options.allowSearchLookup) continue;
        inFlightBreakdownKeysRef.current.add(key);
        toFetch.push({ entry, key, rawRow });
      }
      if (toFetch.length === 0) return false;

      let anySynced = false;
      const pendingItems: Array<{
        name: string;
        countryCode?: string;
        officialPoints: number;
        tournamentsCount: number | null;
        tournaments: Array<{
          tournament: string;
          date: string | null;
          round: string;
          points: number;
          counted: boolean | null;
          url?: string;
        }>;
      }> = [];

      const flushChunk = async () => {
        if (pendingItems.length === 0) return;
        const chunk = pendingItems.splice(0, pendingItems.length);
        try {
          const syncRes = await apiFetch('/api/rankings/extranet-breakdowns-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ discipline, items: chunk }),
          });
          if (syncRes.ok) {
            anySynced = true;
            if (options.notifyOnChunk !== false) {
              scheduleSyncRefresh(false);
            }
          }
        } catch {
          // Non-fatal chunk sync failure
        }
      };

      // Fetch official 52-week breakdowns (including players with <10 tournaments who can still have
      // Clause 2.2 52-week expiries) in batches of 6 and stream-sync every 24 players.
      for (let i = 0; i < toFetch.length; i += 6) {
        const batch = toFetch.slice(i, i + 6);
        const results = await Promise.all(
          batch.map(async ({ entry, key, rawRow }) => {
            try {
              let resolvedRawRow =
                rawRow ?? getCachedExtranetPlayerData(discipline, entry.name, entry.countryCode);
              if (!resolvedRawRow && options.allowSearchLookup) {
                await fetchExtranetRankingsPage(discipline, {
                  page: 1,
                  pageKey: 10,
                  searchKey: entry.name,
                });
                resolvedRawRow = getCachedExtranetPlayerData(
                  discipline,
                  entry.name,
                  entry.countryCode,
                );
              }
              if (!resolvedRawRow) return null;
              const bd = await fetchExtranetRankingBreakdown(discipline, resolvedRawRow, {
                name: entry.name,
                officialPoints: entry.officialPoints ?? entry.points,
                tournamentsCount: entry.tournamentsCount ?? null,
              });
              if (bd && bd.tournaments.length > 0) {
                return { key, countryCode: entry.countryCode, bd };
              }
            } catch {
              // Individual breakdown failure is non-fatal
            } finally {
              inFlightBreakdownKeysRef.current.delete(key);
            }
            return null;
          }),
        );
        for (const item of results) {
          if (!item) continue;
          syncedBreakdownKeysRef.current.add(item.key);
          pendingItems.push({
            name: item.bd.name,
            countryCode: item.countryCode,
            officialPoints: item.bd.officialPoints,
            tournamentsCount: item.bd.tournamentsCount,
            tournaments: item.bd.tournaments,
          });
        }
        if (pendingItems.length >= 24) {
          await flushChunk();
        }
      }

      await flushChunk();
      if (anySynced && options.notifyOnChunk !== false) {
        scheduleSyncRefresh(true);
      }
      return anySynced;
    },
    [scheduleSyncRefresh],
  );

  const syncActiveExtranetBreakdowns = useCallback(
    async (
      discipline: DisciplineCode,
      options: { force?: boolean } = {},
    ): Promise<boolean> => {
      if (isCapacitorNativeContext() || isChromeExtensionContext()) {
        return false;
      }
      const existingInFlight = breakdownSyncInFlightRef.current.get(discipline);
      if (existingInFlight) {
        // Queue a follow-up pass once the current pass finishes so newly merged Stage 2
        // or newly synced live-tournament players are never missed.
        breakdownSyncPendingRef.current.add(discipline);
        return existingInFlight;
      }
      const task = (async () => {
        try {
          const firstRes = await apiFetch(
            `/api/rankings?discipline=${encodeURIComponent(discipline)}&mode=live&onlyActive=true&includeCompleted=true&includeTop=false&page=1&pageSize=100`,
            { cache: 'no-store' },
          );
          if (!firstRes.ok) return false;
          const firstData = (await firstRes.json()) as RankingsResponse;
          const activeEntries: RankedEntry[] = Array.isArray(firstData.entries)
            ? [...firstData.entries]
            : [];
          const totalPages = Math.min(firstData.totalPages ?? 1, 6);
          if (totalPages > 1) {
            const extraPages = await Promise.all(
              Array.from({ length: totalPages - 1 }, (_, idx) => idx + 2).map(async (p) => {
                try {
                  const res = await apiFetch(
                    `/api/rankings?discipline=${encodeURIComponent(discipline)}&mode=live&onlyActive=true&includeCompleted=true&includeTop=false&page=${p}&pageSize=100`,
                    { cache: 'no-store' },
                  );
                  if (!res.ok) return [];
                  const data = (await res.json()) as RankingsResponse;
                  return Array.isArray(data.entries) ? data.entries : [];
                } catch {
                  return [];
                }
              }),
            );
            for (const pageItems of extraPages) {
              activeEntries.push(...pageItems);
            }
          }
          if (activeEntries.length === 0) return false;

          return await syncExtranetBreakdownsForEntries(discipline, activeEntries, {
            force: options.force,
            notifyOnChunk: true,
          });
        } catch {
          return false;
        }
      })().finally(() => {
        breakdownSyncInFlightRef.current.delete(discipline);
        if (breakdownSyncPendingRef.current.has(discipline)) {
          breakdownSyncPendingRef.current.delete(discipline);
          void syncActiveExtranetBreakdowns(discipline);
        }
      });
      breakdownSyncInFlightRef.current.set(discipline, task);
      return task;
    },
    [syncExtranetBreakdownsForEntries],
  );

  const syncClientExtranetRankings = useCallback(
    async (
      discipline: DisciplineCode,
      options: { force?: boolean; skipStage2?: boolean; notifyOnStage1?: boolean } = {},
    ): Promise<boolean> => {
      if (isCapacitorNativeContext() || isChromeExtensionContext()) {
        return false;
      }
      const lastSyncedAt = syncedRankingDisciplinesRef.current.get(discipline) ?? 0;
      if (!options.force && Date.now() - lastSyncedAt < 3 * 60 * 1000) {
        return false;
      }
      const existingInFlight = extranetRankingsSyncInFlightRef.current.get(discipline);
      if (existingInFlight) {
        return existingInFlight;
      }
      const task = (async () => {
        try {
          // Stage 1a: Sync Page 1 (Top 100) FIRST for sub-second official BWF Extranet updates
          // (so Tuesday official updates for Top-100 players appear immediately without waiting for 500+ rows).
          const payload = await fetchExtranetRankingsForDiscipline(discipline, {
            targetCount: 100,
            startPage: 1,
          });
          if (!payload || payload.entries.length === 0) {
            failedRankingSyncAttemptRef.current.set(discipline, Date.now());
            return false;
          }
          const res = await apiFetch('/api/rankings/extranet-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            failedRankingSyncAttemptRef.current.set(discipline, Date.now());
            return false;
          }

          failedRankingSyncAttemptRef.current.delete(discipline);
          syncedRankingDisciplinesRef.current.set(discipline, Date.now());
          invalidateApiCache('/api/rankings');
          if (options.notifyOnStage1 !== false) {
            scheduleSyncRefresh(true);
          }

          // If vue-rankingtable omitted publication_date, probe Rank #1's official 52-week breakdown
          // in 1 lightweight call so Tuesday's official publication date is detected immediately.
          if (!payload.asOfDate && payload.entries.length > 0) {
            const leader = payload.entries[0];
            const leaderRaw = getCachedExtranetPlayerData(
              discipline,
              leader.name,
              leader.countryCode,
            );
            if (leaderRaw) {
              void fetchExtranetRankingBreakdown(discipline, leaderRaw, {
                name: leader.name,
                officialPoints: leader.points,
                tournamentsCount: leader.tournamentsCount ?? null,
              })
                .then(async (bd) => {
                  if (!bd || bd.tournaments.length === 0) return;
                  const bdRes = await apiFetch('/api/rankings/extranet-breakdowns-sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      discipline,
                      items: [
                        {
                          name: bd.name,
                          countryCode: leader.countryCode,
                          officialPoints: bd.officialPoints || leader.points,
                          tournamentsCount: bd.tournamentsCount ?? leader.tournamentsCount ?? null,
                          tournaments: bd.tournaments,
                        },
                      ],
                    }),
                  });
                  if (bdRes.ok && activeDisciplineRef.current === discipline) {
                    scheduleSyncRefresh(true);
                  }
                })
                .catch(() => {});
            }
          }

          // Stage 1b + Stage 2: Progressively merge ranks 101–500 (and 501–2500+ when !skipStage2)
          // in the background so Refresh & initial paint stay snappy while full rankings still complete.
          if (
            payload.nextPage &&
            payload.lastPage &&
            payload.nextPage <= payload.lastPage
          ) {
            const initialNextPage = payload.nextPage;
            const knownPageKey = payload.pageKey;
            const maxChunks = options.skipStage2 ? 1 : 5;
            void (async () => {
              let cursorPage: number | null = initialNextPage;
              let chunkIndex = 0;
              let mergedAny = false;
              while (cursorPage !== null && chunkIndex < maxChunks) {
                const targetCount = chunkIndex === 0 ? 400 : 1000;
                chunkIndex += 1;
                try {
                  const chunk = await fetchExtranetRankingsForDiscipline(discipline, {
                    targetCount,
                    startPage: cursorPage,
                    pageKey: knownPageKey,
                  });
                  if (!chunk || chunk.entries.length === 0) break;
                  const mergeRes = await apiFetch('/api/rankings/extranet-sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...chunk, mode: 'merge' }),
                  });
                  if (mergeRes.ok) {
                    mergedAny = true;
                    scheduleSyncRefresh(false);
                  }
                  cursorPage = chunk.nextPage ?? null;
                } catch {
                  break;
                }
              }
              if (mergedAny) {
                scheduleSyncRefresh(true);
                void syncActiveExtranetBreakdowns(discipline);
              }
            })();
          }

          return true;
        } catch (err) {
          failedRankingSyncAttemptRef.current.set(discipline, Date.now());
          console.warn('[ShuttleRank] BWF Extranet sync failed:', err);
          return false;
        }
      })().finally(() => {
        extranetRankingsSyncInFlightRef.current.delete(discipline);
      });
      extranetRankingsSyncInFlightRef.current.set(discipline, task);
      return task;
    },
    [scheduleSyncRefresh, syncActiveExtranetBreakdowns],
  );

  const syncClientExtranetRaceRankings = useCallback(
    async (
      discipline: DisciplineCode,
      options: { force?: boolean; notifyOnStage1?: boolean } = {},
    ): Promise<boolean> => {
      if (isCapacitorNativeContext() || isChromeExtensionContext()) {
        return false;
      }
      const lastSyncedAt = syncedRaceDisciplinesRef.current.get(discipline) ?? 0;
      if (!options.force && Date.now() - lastSyncedAt < 3 * 60 * 1000) {
        return false;
      }
      const existingInFlight = extranetRaceSyncInFlightRef.current.get(discipline);
      if (existingInFlight) {
        return existingInFlight;
      }
      const task = (async () => {
        try {
          const payload = await fetchExtranetRaceRankingsForDiscipline(discipline, {
            targetCount: 300,
            startPage: 1,
          });
          if (!payload) {
            failedRaceSyncAttemptRef.current.set(discipline, Date.now());
            return false;
          }
          const res = await apiFetch('/api/rankings/extranet-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, rankingType: 'race' }),
          });
          if (!res.ok) {
            failedRaceSyncAttemptRef.current.set(discipline, Date.now());
            return false;
          }
          failedRaceSyncAttemptRef.current.delete(discipline);
          syncedRaceDisciplinesRef.current.set(discipline, Date.now());
          invalidateApiCache('/api/rankings');
          if (options.notifyOnStage1 !== false) {
            scheduleSyncRefresh(true);
          }
          return true;
        } catch (err) {
          failedRaceSyncAttemptRef.current.set(discipline, Date.now());
          console.warn('[ShuttleRank] BWF Extranet Race sync failed:', err);
          return false;
        }
      })().finally(() => {
        extranetRaceSyncInFlightRef.current.delete(discipline);
      });
      extranetRaceSyncInFlightRef.current.set(discipline, task);
      return task;
    },
    [scheduleSyncRefresh],
  );

  const fetchCurrentWeekTournaments = useCallback(
    async (forceRefresh = false): Promise<CurrentWeekResponse | null> => {
      setWeekLoading(true);
      try {
        const res = await apiFetch(
          `/api/tournaments/current-week${forceRefresh ? '?refresh=true' : ''}`,
          forceRefresh ? { cache: 'no-store' } : undefined,
        );
        if (res.ok) {
          const data = (await res.json()) as CurrentWeekResponse;
          setCurrentWeekData(data);
          return data;
        }
      } catch {
        // Non-fatal; rankings table still renders cleanly
      } finally {
        setWeekLoading(false);
      }
      return null;
    },
    [],
  );

  // Fetch current-week tournaments once on mount; only push browser->server Extranet live
  // results when the Cloud Run instance does not already hold fresh Extranet tournament data.
  useEffect(() => {
    let cancelled = false;
    void fetchCurrentWeekTournaments(false).then(async (weekData) => {
      if (cancelled) return;
      if (weekData?.extranetSyncStatus?.fresh) {
        return;
      }
      const synced = await syncClientExtranet();
      if (synced && !cancelled) {
        invalidateApiCache('/api/tournaments/current-week');
        await fetchCurrentWeekTournaments(false);
        scheduleSyncRefresh(true);
        const bdSynced = await syncActiveExtranetBreakdowns(activeDisciplineRef.current);
        if (bdSynced && !cancelled) {
          scheduleSyncRefresh(true);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    fetchCurrentWeekTournaments,
    scheduleSyncRefresh,
    syncClientExtranet,
    syncActiveExtranetBreakdowns,
  ]);

  const fetchRankings = useCallback(
    async (
      paramsObj: {
        discipline: DisciplineCode;
        mode: RankingMode;
        page: number;
        pageSize: number;
        search: string;
        country: string;
        onlyActive: boolean;
        sortBy: SortField;
        sortDir: SortDirection;
        forceRefresh?: boolean;
      },
    ) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsLoading(true);
      setCurrentError(null);

      try {
        // On Web, ensure official BWF Extranet rankings (World or Race to Finals 2027) are synced
        // before requesting /api/rankings so all tabs display strictly authoritative BWF data.
        let attemptedSyncThisCall = false;
        const isRaceMode = paramsObj.mode === 'race';
        const lastDisciplineSyncAt = isRaceMode
          ? (syncedRaceDisciplinesRef.current.get(paramsObj.discipline) ?? 0)
          : (syncedRankingDisciplinesRef.current.get(paramsObj.discipline) ?? 0);
        const disciplineNeedsSync =
          lastDisciplineSyncAt === 0 || Date.now() - lastDisciplineSyncAt >= 3 * 60 * 1000;
        if (
          !isCapacitorNativeContext() &&
          !isChromeExtensionContext() &&
          disciplineNeedsSync
        ) {
          const lastFailedAt = isRaceMode
            ? (failedRaceSyncAttemptRef.current.get(paramsObj.discipline) ?? 0)
            : (failedRankingSyncAttemptRef.current.get(paramsObj.discipline) ?? 0);
          if (paramsObj.forceRefresh || Date.now() - lastFailedAt > 12_000) {
            attemptedSyncThisCall = true;
            let syncCompletedBeforeTimeout = false;
            const syncPromise = isRaceMode
              ? syncClientExtranetRaceRankings(paramsObj.discipline, {
                  force: Boolean(paramsObj.forceRefresh),
                  notifyOnStage1: false,
                })
              : syncClientExtranetRankings(paramsObj.discipline, {
                  force: Boolean(paramsObj.forceRefresh),
                  notifyOnStage1: false,
                });
            await Promise.race([
              syncPromise.then(() => {
                syncCompletedBeforeTimeout = true;
              }),
              new Promise<void>((resolve) => {
                window.setTimeout(resolve, 8000);
              }),
            ]);
            if (!syncCompletedBeforeTimeout) {
              void syncPromise.then((ok) => {
                if (ok && activeDisciplineRef.current === paramsObj.discipline) {
                  scheduleSyncRefresh(true);
                }
              });
            }
            if (controller.signal.aborted) return;
          }
        }

        const params = new URLSearchParams({
          discipline: paramsObj.discipline,
          mode: paramsObj.mode,
          page: String(paramsObj.page),
          pageSize: String(paramsObj.pageSize),
          sortBy: paramsObj.sortBy,
          sortDir: paramsObj.sortDir,
          ...(paramsObj.search ? { search: paramsObj.search } : {}),
          ...(paramsObj.country !== 'ALL' ? { country: paramsObj.country } : {}),
          ...(paramsObj.mode === 'live' && paramsObj.onlyActive ? { onlyActive: 'true' } : {}),
          ...(paramsObj.forceRefresh ? { refresh: 'true' } : {}),
        });

        const loadRankingsOnce = async () => {
          const res = await apiFetch(`/api/rankings?${params.toString()}`, {
            signal: controller.signal,
            ...(paramsObj.forceRefresh ? { cache: 'no-store' } : {}),
          });
          const text = await res.text();
          let parsed: Record<string, unknown> | null = null;
          try {
            parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
          } catch {
            parsed = null;
          }
          return { res, parsed };
        };

        let { res: response, parsed: payload } = await loadRankingsOnce();

        // If the server restarted or lost its in-memory Extranet cache (503 BWF_EXTRANET_UNAVAILABLE),
        // force one fresh client->server Extranet sync and immediately re-query /api/rankings.
        if (
          response.status === 503 &&
          payload?.code === 'BWF_EXTRANET_UNAVAILABLE' &&
          !attemptedSyncThisCall &&
          !isCapacitorNativeContext() &&
          !isChromeExtensionContext()
        ) {
          if (isRaceMode) {
            syncedRaceDisciplinesRef.current.delete(paramsObj.discipline);
          } else {
            syncedRankingDisciplinesRef.current.delete(paramsObj.discipline);
          }
          const reSynced = isRaceMode
            ? await syncClientExtranetRaceRankings(paramsObj.discipline, {
                force: true,
                notifyOnStage1: false,
              })
            : await syncClientExtranetRankings(paramsObj.discipline, {
                force: true,
                notifyOnStage1: false,
              });
          if (controller.signal.aborted) return;
          if (reSynced) {
            invalidateApiCache('/api/rankings');
            ({ res: response, parsed: payload } = await loadRankingsOnce());
          }
        }

        if (!response.ok || !payload) {
          const extranetDetail = getLastExtranetFetchError();
          const baseMsg =
            typeof payload?.error === 'string' && payload.error.trim()
              ? payload.error
              : `Rankings service returned HTTP ${response.status}. Please retry in a moment.`;
          const msg =
            payload?.code === 'BWF_EXTRANET_UNAVAILABLE' && extranetDetail
              ? `${baseMsg} (${extranetDetail}). If BWF Cloudflare is blocking requests inside an embedded preview, try opening the app in a full browser tab.`
              : baseMsg;
          throw new Error(msg);
        }

        const typedPayload = payload as unknown as RankingsResponse;
        setCurrentData(typedPayload);

        // Server-freshness gated Extranet rankings & breakdowns sync:
        if (!isCapacitorNativeContext() && !isChromeExtensionContext()) {
          const syncStatus = typedPayload.extranetSyncStatus;
          if (isRaceMode) {
            if (syncStatus && !syncStatus.rankingsFresh) {
              syncedRaceDisciplinesRef.current.delete(paramsObj.discipline);
              const lastFailedAt = failedRaceSyncAttemptRef.current.get(paramsObj.discipline) ?? 0;
              if (Date.now() - lastFailedAt > 12_000) {
                void syncClientExtranetRaceRankings(paramsObj.discipline, { force: true }).then(
                  (synced) => {
                    if (synced && activeDisciplineRef.current === paramsObj.discipline) {
                      scheduleSyncRefresh(true);
                    }
                  },
                );
              }
            } else if (syncStatus?.rankingsFresh) {
              syncedRaceDisciplinesRef.current.set(paramsObj.discipline, Date.now());
            }
          } else if (syncStatus && !syncStatus.rankingsFresh) {
            syncedRankingDisciplinesRef.current.delete(paramsObj.discipline);
            const lastFailedAt = failedRankingSyncAttemptRef.current.get(paramsObj.discipline) ?? 0;
            if (Date.now() - lastFailedAt > 12_000) {
              void syncClientExtranetRankings(paramsObj.discipline, {
                force: true,
                skipStage2: syncStatus.rankingsComplete,
              }).then(async (synced) => {
                if (synced && activeDisciplineRef.current === paramsObj.discipline) {
                  scheduleSyncRefresh(true);
                }
                if (paramsObj.mode === 'live' && activeDisciplineRef.current === paramsObj.discipline) {
                  const bdSynced = await syncActiveExtranetBreakdowns(paramsObj.discipline);
                  if (bdSynced && activeDisciplineRef.current === paramsObj.discipline) {
                    scheduleSyncRefresh(true);
                  }
                }
              });
            }
          } else if (syncStatus?.rankingsFresh) {
            syncedRankingDisciplinesRef.current.set(paramsObj.discipline, Date.now());
          }
        }

        // If a player search returned 0 local matches, query BWF Extranet directly using searchKey
        // and merge those official entries into the server cache (skipped for pre-season empty Race).
        if (
          paramsObj.search.length >= 3 &&
          typedPayload.entries.length === 0 &&
          (!isRaceMode || typedPayload.raceMeta?.seasonStatus === 'active') &&
          !isCapacitorNativeContext() &&
          !isChromeExtensionContext()
        ) {
          const searchCacheKey = `${isRaceMode ? 'race' : 'world'}:${paramsObj.discipline}:${paramsObj.search.toLowerCase()}`;
          if (!searchedExtranetKeysRef.current.has(searchCacheKey)) {
            searchedExtranetKeysRef.current.add(searchCacheKey);
            void fetchExtranetRankingsPage(paramsObj.discipline, {
              ...(isRaceMode ? { rankId: EXTRANET_RACE_RANK_ID } : {}),
              page: 1,
              pageKey: 50,
              searchKey: paramsObj.search,
              signal: controller.signal,
            })
              .then(async (pageRes) => {
                if (!pageRes || pageRes.entries.length === 0 || controller.signal.aborted) return;
                const syncRes = await apiFetch('/api/rankings/extranet-sync', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    discipline: paramsObj.discipline,
                    rankingType: isRaceMode ? 'race' : 'world',
                    totalCount: pageRes.totalCount,
                    weekLabel: pageRes.weekLabel,
                    asOfDate: pageRes.asOfDate,
                    fetchedAt: new Date().toISOString(),
                    mode: 'merge',
                    entries: pageRes.entries,
                  }),
                  signal: controller.signal,
                });
                if (syncRes.ok && !controller.signal.aborted) {
                  scheduleSyncRefresh(true);
                }
              })
              .catch(() => {
                // Non-fatal fallback
              });
          }
        }

        // In Live & World modes on Web, immediately resolve exact BWF Extranet 52-week breakdowns for
        // visible search matches, ongoing-week active players, and pending completed-week players so their
        // totals are exact right in the ranking table without needing to open the player dossier first.
        if (
          (paramsObj.mode === 'live' || paramsObj.mode === 'world') &&
          typedPayload.entries.length > 0 &&
          !isCapacitorNativeContext() &&
          !isChromeExtensionContext()
        ) {
          const isTargetedSearch =
            paramsObj.search.length >= 2 && typedPayload.entries.length <= 25;
          const visibleCandidates = (
            isTargetedSearch
              ? typedPayload.entries.slice(0, 15)
              : typedPayload.entries.filter(
                  (entry) =>
                    (entry.earnedThisWeek ?? 0) > 0 ||
                    (entry.expiringPoints ?? 0) > 0 ||
                    Boolean(entry.liveActivity) ||
                    Boolean(entry.previousWeekResult?.tournamentName),
                )
          ).filter((entry) => !entry.hasExactBreakdown);
          if (visibleCandidates.length > 0) {
            void syncExtranetBreakdownsForEntries(paramsObj.discipline, visibleCandidates, {
              allowSearchLookup: isTargetedSearch,
              notifyOnChunk: true,
            });
          }
        }

        // Sync saved watchlist entries against returned entries
        if (paramsObj.mode === 'world' || paramsObj.mode === 'live') {
          const allKnown = [...typedPayload.topEntries, ...typedPayload.entries];
          setWatchlist((prev) =>
            prev.map((item) => {
              if (item.discipline !== paramsObj.discipline) return item;
              const updated = allKnown.find((e) => e.id === item.id);
              if (!updated) return item;
              return {
                ...item,
                rank: updated.rank,
                points: updated.points,
                rankChange: updated.rankChange,
                peakRank: updated.peakRank,
                updatedAt: typedPayload.fetchedAt,
              };
            }),
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setCurrentData(null);
        setCurrentError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve official BWF rankings.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [
      scheduleSyncRefresh,
      syncActiveExtranetBreakdowns,
      syncClientExtranetRaceRankings,
      syncClientExtranetRankings,
      syncExtranetBreakdownsForEntries,
    ],
  );

  useEffect(() => {
    fetchRankings({
      discipline: activeDiscipline,
      mode: rankingMode,
      page,
      pageSize,
      search: debouncedSearch,
      country: countryFilter,
      onlyActive,
      sortBy: sortField,
      sortDir: sortDirection,
      forceRefresh: false,
    });
  }, [
    activeDiscipline,
    rankingMode,
    page,
    pageSize,
    debouncedSearch,
    countryFilter,
    onlyActive,
    sortField,
    sortDirection,
    extranetSyncVersion,
    fetchRankings,
  ]);

  const handleSelectDiscipline = useCallback((disc: DisciplineCode) => {
    setActiveDiscipline(disc);
    setPage(1);
    setCountryFilter('ALL');
    setSearchInput('');
    setDebouncedSearch('');
    setOnlyActive(false);
    setSortField('rank');
    setSortDirection('asc');
    setSelectedPlayer(null);
    setCurrentData(null);
  }, []);

  const handleChangeMode = useCallback((nextMode: RankingMode) => {
    setRankingMode(nextMode);
    setPage(1);
    setCountryFilter('ALL');
    setOnlyActive(false);
    setSortField('rank');
    setSortDirection('asc');
  }, []);

  const handleChangeSearch = useCallback((value: string) => {
    setSearchInput(value);
    setPage(1);
  }, []);

  const handleChangeCountry = useCallback((value: string) => {
    setCountryFilter(value);
    setPage(1);
  }, []);

  const handleToggleOnlyActive = useCallback(() => {
    setOnlyActive((prev) => !prev);
    setPage(1);
  }, []);

  const handleChangePageSize = useCallback((nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  }, []);

  const handleChangeSort = useCallback((field: SortField) => {
    setPage(1);
    setSortField((prevField) => {
      if (prevField === field) {
        setSortDirection((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }
      setSortDirection(
        field === 'points' ||
          field === 'pointsDelta' ||
          field === 'earnedThisWeek' ||
          field === 'rankChange' ||
          field === 'seasonTitles'
          ? 'desc'
          : 'asc',
      );
      return field;
    });
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setCountryFilter('ALL');
    setOnlyActive(false);
    setPage(1);
  }, []);

  const watchlistIds = useMemo(
    () => new Set(watchlist.map((w) => w.id)),
    [watchlist],
  );

  const currentCompareIds = compareIdsByDiscipline[activeDiscipline] ?? [];

  const handleToggleWatchlist = useCallback(
    (entry: RankedEntry) => {
      setWatchlist((prev) => {
        if (prev.some((item) => item.id === entry.id)) {
          return prev.filter((item) => item.id !== entry.id);
        }
        const nextItem: WatchlistItem = {
          id: entry.id,
          discipline: activeDiscipline,
          name: entry.name,
          countryCode: entry.countryCode,
          countryName: entry.countryName,
          rank: entry.rank,
          points: entry.points,
          rankChange: entry.rankChange,
          peakRank: entry.peakRank,
          updatedAt: currentData?.fetchedAt ?? new Date().toISOString(),
        };
        return [nextItem, ...prev];
      });
    },
    [activeDiscipline, currentData?.fetchedAt],
  );

  const handleToggleCompare = useCallback(
    (entry: RankedEntry) => {
      setCompareIdsByDiscipline((prev) => {
        const list = prev[activeDiscipline] ?? [];
        if (list.includes(entry.id)) {
          return {
            ...prev,
            [activeDiscipline]: list.filter((id) => id !== entry.id),
          };
        }
        const next = list.length >= 2 ? [list[1], entry.id] : [...list, entry.id];
        return {
          ...prev,
          [activeDiscipline]: next,
        };
      });
    },
    [activeDiscipline],
  );

  const handleCompareFromDossier = useCallback(
    (entry: RankedEntry) => {
      const pool = currentData?.topEntries?.length
        ? currentData.topEntries
        : currentData?.entries ?? [];
      const opponent = pool.find((e) => e.id !== entry.id);
      setCompareIdsByDiscipline((prev) => ({
        ...prev,
        [activeDiscipline]: opponent ? [entry.id, opponent.id] : [entry.id],
      }));
      setSelectedPlayer(null);
      setActiveView('compare');
    },
    [activeDiscipline, currentData],
  );

  const handleCloseDossier = useCallback(() => {
    setSelectedPlayer(null);
  }, []);

  const handleSelectRivalFromDossier = useCallback((rivalEntry: RankedEntry) => {
    setSelectedPlayer(rivalEntry);
  }, []);

  const handleBreakdownSynced = useCallback(() => {
    scheduleSyncRefresh(true);
  }, [scheduleSyncRefresh]);

  const handleRefresh = useCallback(() => {
    if (manualRefreshingRef.current) return;
    manualRefreshingRef.current = true;
    setIsManualRefreshing(true);
    invalidateApiCache();

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    void (async () => {
      try {
        failedRankingSyncAttemptRef.current.delete(activeDiscipline);
        syncedRankingDisciplinesRef.current.delete(activeDiscipline);
        failedRaceSyncAttemptRef.current.delete(activeDiscipline);
        syncedRaceDisciplinesRef.current.delete(activeDiscipline);
        clearExtranetPlayerDataCache(activeDiscipline);
        const bdPrefix = `${activeDiscipline}:`;
        for (const key of syncedBreakdownKeysRef.current) {
          if (key.startsWith(bdPrefix)) syncedBreakdownKeysRef.current.delete(key);
        }
        // Bound the client->server Extranet sync so Refresh responds within seconds rather than
        // blocking on dozens of individual breakdown requests; breakdowns stream in right after.
        let rankingsSyncDone = false;
        const rankingsSyncPromise =
          rankingMode === 'race'
            ? syncClientExtranetRaceRankings(activeDiscipline, {
                force: true,
                notifyOnStage1: false,
              })
            : syncClientExtranetRankings(activeDiscipline, {
                force: true,
                notifyOnStage1: false,
              });
        await Promise.all([
          Promise.race([
            rankingsSyncPromise.then(() => {
              rankingsSyncDone = true;
            }),
            sleep(6000),
          ]),
          rankingMode === 'race'
            ? Promise.resolve()
            : Promise.race([syncClientExtranet(), sleep(6000)]),
        ]);
        if (!rankingsSyncDone) {
          void rankingsSyncPromise.then((ok) => {
            if (ok && activeDisciplineRef.current === activeDiscipline) {
              scheduleSyncRefresh(true);
            }
          });
        }
        invalidateApiCache();
        await Promise.all([
          fetchCurrentWeekTournaments(true),
          fetchRankings({
            discipline: activeDiscipline,
            mode: rankingMode,
            page,
            pageSize,
            search: debouncedSearch,
            country: countryFilter,
            onlyActive,
            sortBy: sortField,
            sortDir: sortDirection,
            forceRefresh: true,
          }),
        ]);
      } finally {
        manualRefreshingRef.current = false;
        setIsManualRefreshing(false);
      }
      if (rankingMode !== 'race') {
        // Refresh exact 52-week breakdowns non-blocking in the background (updates UI via scheduleSyncRefresh)
        void syncActiveExtranetBreakdowns(activeDiscipline, { force: true });
      }
    })();
  }, [
    activeDiscipline,
    rankingMode,
    page,
    pageSize,
    debouncedSearch,
    countryFilter,
    onlyActive,
    sortField,
    sortDirection,
    syncClientExtranet,
    syncClientExtranetRaceRankings,
    syncClientExtranetRankings,
    syncActiveExtranetBreakdowns,
    fetchCurrentWeekTournaments,
    fetchRankings,
    scheduleSyncRefresh,
  ]);

  // Combine topEntries + current page entries (deduplicated) for H2H & Dossier lookups
  const combinedEntries = useMemo(() => {
    const map = new Map<string, RankedEntry>();
    for (const e of currentData?.topEntries ?? []) {
      map.set(e.id, e);
    }
    for (const e of currentData?.entries ?? []) {
      if (!map.has(e.id)) map.set(e.id, e);
    }
    return Array.from(map.values()).sort((a, b) => a.rank - b.rank);
  }, [currentData]);

  // Close mobile overlays (Player Dossier / Nav Drawer) on Android hardware/gesture Back
  const hasMobileOverlay = Boolean(selectedPlayer) || mobileMenuOpen;
  const pushedHistoryRef = useRef(false);

  useEffect(() => {
    if (!isMobile) return;
    if (hasMobileOverlay && !pushedHistoryRef.current) {
      window.history.pushState({ shuttleOverlay: true }, '');
      pushedHistoryRef.current = true;
    } else if (!hasMobileOverlay && pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      if (window.history.state?.shuttleOverlay) {
        window.history.back();
      }
    }
  }, [hasMobileOverlay, isMobile]);

  useEffect(() => {
    if (!isMobile) return;
    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        setSelectedPlayer(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isMobile]);

  // Update SPA document title on view, discipline, or ranking mode transitions
  useEffect(() => {
    const discLabel = getDisciplineLabel(activeDiscipline);
    if (activeView === 'watchlist') {
      document.title = t('app.docTitle.watchlist');
    } else if (activeView === 'compare') {
      document.title = t('app.docTitle.compare', { discipline: discLabel });
    } else {
      const modeSuffix =
        rankingMode === 'live'
          ? t('app.modeSuffix.live')
          : rankingMode === 'world'
            ? t('app.modeSuffix.world')
            : t('app.modeSuffix.race');
      document.title = t('app.docTitle.rankings', {
        discipline: discLabel,
        mode: modeSuffix,
      });
    }
  }, [activeDiscipline, activeView, rankingMode, t, getDisciplineLabel]);

  return (
    <div className="min-h-screen text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        {t('app.skipToMain')}
      </a>
      <Sidebar
        activeDiscipline={activeDiscipline}
        activeView={activeView}
        watchlistCount={watchlist.length}
        compareCount={currentCompareIds.length}
        lastUpdatedAt={currentData?.fetchedAt ?? null}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectDiscipline={handleSelectDiscipline}
        onSelectView={(view) => {
          setActiveView(view);
          setSelectedPlayer(null);
        }}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <TopBar
          activeDiscipline={activeDiscipline}
          rankingMode={rankingMode}
          activeView={activeView}
          isRefreshing={isLoading || isManualRefreshing}
          isMobile={isMobile}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={handleRefresh}
        />

        <UpdateNotifierBanner />

        <main
          id="main-content"
          tabIndex={-1}
          className={`flex-1 w-full max-w-[1280px] mx-auto px-safe focus:outline-none ${
            isMobile
              ? 'px-3 pt-3 pb-4 space-y-3.5'
              : 'px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6'
          }`}
        >
          {/* One-Tap Mobile Discipline Strip (non-sticky so sticky chrome stays compact) */}
          {isMobile && activeView === 'rankings' && (
            <div
              role="tablist"
              aria-label={t('app.quickDisciplineSwitcher')}
              className="grid grid-cols-5 gap-1 p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] rounded-xl"
            >
              {DISCIPLINES.map((disc) => {
                const isSelected = activeDiscipline === disc.code;
                return (
                  <button
                    key={disc.code}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSelectDiscipline(disc.code)}
                    className={`min-h-[40px] rounded-lg tabular-nums text-label font-semibold transition-[background-color,color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                      isSelected
                        ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] border border-transparent active:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {disc.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {activeView === 'rankings' && (
            <>
              <LeaderHero
                discipline={activeDiscipline}
                mode={rankingMode}
                weekLabel={currentData?.weekLabel ?? t('app.calculatingLiveStandings')}
                summary={currentData?.summary ?? null}
                raceMeta={currentData?.raceMeta}
                activePlayersCount={currentData?.liveMeta?.activePlayersCount ?? 0}
                activeTournamentsCount={
                  currentData?.liveMeta?.activeTournamentsCount ??
                  currentWeekData?.tournaments.length ??
                  0
                }
                loading={isLoading}
                onInspectPlayer={(entry) => setSelectedPlayer(entry)}
              />

              {rankingMode === 'live' && (
                <CurrentWeekTournaments
                  data={currentWeekData}
                  loading={weekLoading}
                  isMobile={isMobile}
                />
              )}

              <RankingsTable
                discipline={activeDiscipline}
                mode={rankingMode}
                weekLabel={currentData?.weekLabel ?? t('app.latestBwfUpdate')}
                entries={currentData?.entries ?? []}
                leaderPoints={currentData?.summary?.leader?.points ?? 1}
                sources={currentData?.sources ?? []}
                availableCountries={currentData?.availableCountries ?? []}
                raceMeta={currentData?.raceMeta}
                page={currentData?.page ?? page}
                pageSize={pageSize}
                totalCount={currentData?.totalCount ?? 0}
                totalPages={currentData?.totalPages ?? 1}
                searchScopeCount={currentData?.searchScopeCount ?? null}
                searchQuery={searchInput}
                countryFilter={countryFilter}
                onlyActive={onlyActive}
                activePlayersCount={currentData?.liveMeta?.activePlayersCount ?? 0}
                sortField={sortField}
                sortDirection={sortDirection}
                loading={isLoading}
                error={currentError}
                watchlistIds={watchlistIds}
                compareIds={currentCompareIds}
                isMobile={isMobile}
                onChangeMode={handleChangeMode}
                onChangeSearch={handleChangeSearch}
                onChangeCountry={handleChangeCountry}
                onToggleOnlyActive={handleToggleOnlyActive}
                onChangeSort={handleChangeSort}
                onChangePage={(nextPage) => setPage(nextPage)}
                onChangePageSize={handleChangePageSize}
                onClearFilters={handleClearFilters}
                onRetry={handleRefresh}
                onSelectPlayer={(entry) => setSelectedPlayer(entry)}
                onToggleWatchlist={handleToggleWatchlist}
                onToggleCompare={handleToggleCompare}
                onOpenCompareView={() => setActiveView('compare')}
              />
            </>
          )}

          {activeView === 'compare' && (
            <Suspense
              fallback={
                <div className="court-panel rounded-xl p-8 text-center text-body text-[var(--text-muted)]">
                  Loading comparison...
                </div>
              }
            >
              <HeadToHeadView
                discipline={activeDiscipline}
                entries={combinedEntries}
                selectedIds={currentCompareIds}
                onChangeSelectedIds={(ids) =>
                  setCompareIdsByDiscipline((prev) => ({
                    ...prev,
                    [activeDiscipline]: ids,
                  }))
                }
                onChangeDiscipline={handleSelectDiscipline}
              />
            </Suspense>
          )}

          {activeView === 'watchlist' && (
            <Suspense
              fallback={
                <div className="court-panel rounded-xl p-8 text-center text-body text-[var(--text-muted)]">
                  Loading watchlist...
                </div>
              }
            >
              <WatchlistView
                items={watchlist}
                isMobile={isMobile}
                onRemoveItem={(id) =>
                  setWatchlist((prev) => prev.filter((item) => item.id !== id))
                }
                onJumpToDiscipline={(disc) => {
                  handleSelectDiscipline(disc);
                  setActiveView('rankings');
                }}
                onBrowseRankings={() => setActiveView('rankings')}
              />
            </Suspense>
          )}
        </main>

        <footer
          className={`w-full max-w-[1280px] mx-auto px-safe ${
            isMobile
              ? 'px-3 pb-mobile-nav pt-2'
              : 'px-4 sm:px-6 lg:px-8 pb-6 pt-2'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-compact text-[var(--text-muted)]">
            <p className="leading-relaxed">
              This is an independent, unofficial fan project and is not affiliated with, endorsed, or
              sponsored by the Badminton World Federation (BWF).
            </p>
            <span className="tabular-nums shrink-0 self-end sm:self-auto select-none">
              v{__APP_VERSION__}
            </span>
          </div>
        </footer>
      </div>

      {isMobile && (
        <MobileBottomNav
          activeView={activeView}
          watchlistCount={watchlist.length}
          compareCount={currentCompareIds.length}
          onSelectView={(view) => {
            setActiveView(view);
            setSelectedPlayer(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {selectedPlayer && (() => {
        const liveSelectedEntry =
          combinedEntries.find((e) => e.id === selectedPlayer.id) ?? selectedPlayer;
        return (
          <Suspense fallback={null}>
            <PlayerDossierDrawer
              entry={liveSelectedEntry}
              discipline={activeDiscipline}
              allEntries={combinedEntries}
              isWatched={watchlistIds.has(liveSelectedEntry.id)}
              isMobile={isMobile}
              onClose={handleCloseDossier}
              onToggleWatchlist={handleToggleWatchlist}
              onCompareWithPlayer={handleCompareFromDossier}
              onSelectRival={handleSelectRivalFromDossier}
              onBreakdownSynced={handleBreakdownSynced}
            />
          </Suspense>
        );
      })()}
    </div>
  );
}
