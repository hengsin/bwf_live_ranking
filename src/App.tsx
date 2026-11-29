import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CurrentWeekTournaments } from './components/CurrentWeekTournaments';
import { HeadToHeadView } from './components/HeadToHeadView';
import { LeaderHero } from './components/LeaderHero';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PlayerDossierDrawer } from './components/PlayerDossierDrawer';
import { RankingsTable } from './components/RankingsTable';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { UpdateNotifierBanner } from './components/UpdateNotifierBanner';
import { WatchlistView } from './components/WatchlistView';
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
import { apiFetch } from './utils/apiFetch';
import { useMobileLayout } from './utils/platform';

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
  const { isMobile, isNativeMobile } = useMobileLayout();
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
  const [currentError, setCurrentError] = useState<string | null>(null);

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

  const fetchCurrentWeekTournaments = useCallback(async (forceRefresh = false) => {
    setWeekLoading(true);
    try {
      const res = await apiFetch(
        `/api/tournaments/current-week${forceRefresh ? '?refresh=true' : ''}`,
      );
      if (res.ok) {
        const data = (await res.json()) as CurrentWeekResponse;
        setCurrentWeekData(data);
      }
    } catch {
      // Non-fatal; rankings table still renders cleanly
    } finally {
      setWeekLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCurrentWeekTournaments(false);
  }, [fetchCurrentWeekTournaments]);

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

        const response = await apiFetch(`/api/rankings?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.error || 'Failed to load live BWF rankings.');
        }

        const typedPayload = payload as RankingsResponse;
        setCurrentData(typedPayload);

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
        setCurrentError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve live BWF rankings.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [],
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

  const handleRefresh = useCallback(() => {
    fetchCurrentWeekTournaments(true);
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
    fetchCurrentWeekTournaments,
    fetchRankings,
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

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
      <Sidebar
        activeDiscipline={activeDiscipline}
        activeView={activeView}
        watchlistCount={watchlist.length}
        compareCount={currentCompareIds.length}
        lastUpdatedAt={currentData?.fetchedAt ?? null}
        sources={currentData?.sources ?? []}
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
          isRefreshing={isLoading}
          isMobile={isMobile}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={handleRefresh}
        />

        <UpdateNotifierBanner />

        <main
          className={`flex-1 w-full max-w-[1280px] mx-auto px-safe ${
            isMobile
              ? 'px-3 pt-3 pb-mobile-nav space-y-3.5'
              : 'px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6'
          }`}
        >
          {/* One-Tap Mobile Discipline Strip (non-sticky so sticky chrome stays <= 15%) */}
          {isMobile && activeView === 'rankings' && (
            <nav
              aria-label="Quick BWF discipline switcher"
              className="grid grid-cols-5 gap-1 p-1 bg-white border border-slate-200 rounded-xl"
            >
              {DISCIPLINES.map((disc) => {
                const isSelected = activeDiscipline === disc.code;
                return (
                  <button
                    key={disc.code}
                    type="button"
                    onClick={() => handleSelectDiscipline(disc.code)}
                    aria-pressed={isSelected}
                    className={`min-h-[40px] rounded-lg font-mono text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 active:bg-slate-100'
                    }`}
                  >
                    {disc.shortLabel}
                  </button>
                );
              })}
            </nav>
          )}

          {activeView === 'rankings' && (
            <>
              <LeaderHero
                discipline={activeDiscipline}
                mode={rankingMode}
                weekLabel={currentData?.weekLabel ?? 'Calculating Live Standings'}
                summary={currentData?.summary ?? null}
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
                weekLabel={currentData?.weekLabel ?? 'Latest BWF Update'}
                entries={currentData?.entries ?? []}
                leaderPoints={currentData?.summary?.leader?.points ?? 1}
                sources={currentData?.sources ?? []}
                availableCountries={currentData?.availableCountries ?? []}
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
                isNativeMobile={isNativeMobile}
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
          )}

          {activeView === 'watchlist' && (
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
          )}
        </main>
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

      <PlayerDossierDrawer
        entry={selectedPlayer}
        discipline={activeDiscipline}
        allEntries={combinedEntries}
        isWatched={selectedPlayer ? watchlistIds.has(selectedPlayer.id) : false}
        isMobile={isMobile}
        onClose={() => setSelectedPlayer(null)}
        onToggleWatchlist={handleToggleWatchlist}
        onCompareWithPlayer={handleCompareFromDossier}
        onSelectRival={(rivalEntry) => setSelectedPlayer(rivalEntry)}
      />
    </div>
  );
}
