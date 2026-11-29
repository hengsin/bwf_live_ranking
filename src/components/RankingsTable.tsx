import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ExternalLink,
  Minus,
  Scale,
  Search,
  Star,
  X,
} from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from '../types/rankings';
import type {
  CountryFacet,
  DisciplineCode,
  GroundingSource,
  RankedEntry,
  RankingMode,
  SortDirection,
  SortField,
} from '../types/rankings';
import {
  exportRankingsToCsv,
  formatPoints,
  getCountryDisplayName,
  getCountryFlag,
} from '../utils/countries';

interface RankingsTableProps {
  discipline: DisciplineCode;
  mode: RankingMode;
  weekLabel: string;
  entries: RankedEntry[];
  leaderPoints: number;
  sources: GroundingSource[];
  availableCountries: CountryFacet[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  searchScopeCount: number | null;
  searchQuery: string;
  countryFilter: string;
  onlyActive: boolean;
  activePlayersCount?: number;
  sortField: SortField;
  sortDirection: SortDirection;
  loading: boolean;
  error: string | null;
  watchlistIds: Set<string>;
  compareIds: string[];
  onChangeMode: (mode: RankingMode) => void;
  onChangeSearch: (value: string) => void;
  onChangeCountry: (value: string) => void;
  onToggleOnlyActive: () => void;
  onChangeSort: (field: SortField) => void;
  onChangePage: (page: number) => void;
  onChangePageSize: (pageSize: number) => void;
  onClearFilters: () => void;
  onRetry: () => void;
  onSelectPlayer: (entry: RankedEntry) => void;
  onToggleWatchlist: (entry: RankedEntry) => void;
  onToggleCompare: (entry: RankedEntry) => void;
  onOpenCompareView: () => void;
}

function getVisiblePageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export function RankingsTable({
  discipline,
  mode,
  weekLabel,
  entries,
  leaderPoints,
  sources,
  availableCountries,
  page,
  pageSize,
  totalCount,
  totalPages,
  searchScopeCount,
  searchQuery,
  countryFilter,
  onlyActive,
  activePlayersCount = 0,
  sortField,
  sortDirection,
  loading,
  error,
  watchlistIds,
  compareIds,
  onChangeMode,
  onChangeSearch,
  onChangeCountry,
  onToggleOnlyActive,
  onChangeSort,
  onChangePage,
  onChangePageSize,
  onClearFilters,
  onRetry,
  onSelectPlayer,
  onToggleWatchlist,
  onToggleCompare,
  onOpenCompareView,
}: RankingsTableProps) {
  const [jumpInput, setJumpInput] = useState(String(page));
  const tableTopRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setJumpInput(String(page));
  }, [page]);

  const handlePageSelect = (nextPage: number) => {
    const clamped = Math.min(totalPages, Math.max(1, nextPage));
    if (clamped === page) return;
    onChangePage(clamped);
    tableTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput, 10);
    if (Number.isFinite(parsed)) {
      handlePageSelect(parsed);
    } else {
      setJumpInput(String(page));
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-slate-900 shrink-0" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-slate-900 shrink-0" />
    );
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || countryFilter !== 'ALL' || (mode === 'live' && onlyActive);
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, (page - 1) * pageSize + entries.length);
  const visiblePages = getVisiblePageNumbers(page, totalPages);
  const safeLeaderPoints = Math.max(1, leaderPoints);

  return (
    <section
      ref={tableTopRef}
      aria-label="Live Rankings Table"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-20"
    >
      {/* Workspace Filter & Action Toolbar */}
      <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        {/* Mode Segmented Control */}
        <div
          role="tablist"
          aria-label="Ranking classification"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            onClick={() => onChangeMode('live')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
              mode === 'live'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Live Calculated
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'world'}
            onClick={() => onChangeMode('world')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
              mode === 'world'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Official World
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'race'}
            onClick={() => onChangeMode('race')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
              mode === 'race'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            World Tour Race
          </button>
        </div>

        {/* Search, Active Filter, Nation Filter, Rows Per Page, Compare Shortcut, CSV Export */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial sm:w-56">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder={
                mode === 'live'
                  ? 'Search player, nation, event...'
                  : 'Search Top 250 player, nation...'
              }
              aria-label="Search player, pair, or nation"
              className="w-full h-10 pl-9 pr-8 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {mode === 'live' && (
            <button
              type="button"
              aria-pressed={onlyActive}
              onClick={onToggleOnlyActive}
              className={`inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                onlyActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>Active This Week</span>
              <span
                className={`font-mono tabular-nums ${
                  onlyActive ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                ({activePlayersCount})
              </span>
            </button>
          )}

          <select
            value={countryFilter}
            onChange={(e) => onChangeCountry(e.target.value)}
            aria-label="Filter by nation"
            className="h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
          >
            <option value="ALL">All Nations</option>
            {availableCountries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name} ({c.count})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap shrink-0">
            <span className="hidden sm:inline">Rows</span>
            <select
              value={pageSize}
              onChange={(e) => onChangePageSize(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} / page
                </option>
              ))}
            </select>
          </label>

          {compareIds.length === 2 && (
            <button
              type="button"
              onClick={onOpenCompareView}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Compare Selected (2)</span>
            </button>
          )}

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => exportRankingsToCsv(entries, discipline, mode, weekLabel)}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && !loading && (
        <div className="px-6 py-14 text-center max-w-lg mx-auto space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-[#C8102E]">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              Unable to load live BWF standings
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-[#C8102E] hover:bg-[#A60D26] rounded-lg transition-colors"
          >
            Retry Live Sync
          </button>
        </div>
      )}

      {/* Table Content */}
      {!error && (
        <div className="relative overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th scope="col" className="py-3 pl-6 pr-3 w-24">
                  <button
                    type="button"
                    onClick={() => onChangeSort('rank')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>{mode === 'live' ? 'Live Rank' : 'Rank'}</span>
                    {renderSortIcon('rank')}
                  </button>
                </th>
                <th scope="col" className="py-3 px-3 w-24">
                  {mode === 'live' || mode === 'world' ? (
                    <button
                      type="button"
                      onClick={() => onChangeSort('rankChange')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                    >
                      <span>{mode === 'live' ? 'Live Move' : 'Move'}</span>
                      {renderSortIcon('rankChange')}
                    </button>
                  ) : (
                    <span className="whitespace-nowrap">Finals Status</span>
                  )}
                </th>
                <th scope="col" className="py-3 px-3 min-w-[230px]">
                  <button
                    type="button"
                    onClick={() => onChangeSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Player / Pair</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th scope="col" className="py-3 px-3 min-w-[135px]">
                  <button
                    type="button"
                    onClick={() => onChangeSort('countryCode')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Nation</span>
                    {renderSortIcon('countryCode')}
                  </button>
                </th>

                {mode === 'live' ? (
                  <>
                    <th scope="col" className="py-3 px-3 text-right min-w-[140px]">
                      <button
                        type="button"
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 ml-auto whitespace-nowrap"
                      >
                        <span>Live Points</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-32 hidden md:table-cell">
                      <button
                        type="button"
                        onClick={() => onChangeSort('earnedThisWeek')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 ml-auto whitespace-nowrap"
                      >
                        <span>This Week</span>
                        {renderSortIcon('earnedThisWeek')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden lg:table-cell whitespace-nowrap">
                      Official Pts
                    </th>
                  </>
                ) : mode === 'world' ? (
                  <>
                    <th scope="col" className="py-3 px-3 text-right min-w-[145px]">
                      <button
                        type="button"
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 ml-auto whitespace-nowrap"
                      >
                        <span>Points</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden md:table-cell">
                      <button
                        type="button"
                        onClick={() => onChangeSort('pointsDelta')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 ml-auto whitespace-nowrap"
                      >
                        <span>Pts Change</span>
                        {renderSortIcon('pointsDelta')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden lg:table-cell whitespace-nowrap">
                      Gap to #1
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" className="py-3 px-3 text-right w-28">
                      <button
                        type="button"
                        onClick={() => onChangeSort('seasonTitles')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 ml-auto whitespace-nowrap"
                      >
                        <span>2026 Titles</span>
                        {renderSortIcon('seasonTitles')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-24 hidden md:table-cell whitespace-nowrap">
                      Finals
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-24 hidden lg:table-cell whitespace-nowrap">
                      Semis
                    </th>
                  </>
                )}

                <th scope="col" className="py-3 pl-3 pr-6 text-right w-24 whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody
              className={`divide-y divide-slate-100 text-sm transition-opacity duration-150 ${
                loading && entries.length > 0 ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {loading && entries.length === 0 ? (
                Array.from({ length: Math.min(pageSize, 15) }).map((_, idx) => (
                  <tr key={idx} className="h-[52px]">
                    <td className="py-3 pl-6 pr-3">
                      <div className="h-4 w-8 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-12 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-44 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-24 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="ml-auto h-4 w-20 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 px-3 hidden md:table-cell">
                      <div className="ml-auto h-4 w-14 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 px-3 hidden lg:table-cell">
                      <div className="ml-auto h-4 w-16 rounded bg-slate-100 animate-pulse" />
                    </td>
                    <td className="py-3 pl-3 pr-6">
                      <div className="ml-auto h-4 w-12 rounded bg-slate-100 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center">
                    <p className="text-sm font-semibold text-slate-900">
                      No ranked players match your current filters
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try clearing your search query or switching back to all nations.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="mt-4 px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const isWatched = watchlistIds.has(entry.id);
                  const isCompared = compareIds.includes(entry.id);
                  const gapToLeader = Math.max(0, safeLeaderPoints - entry.points);
                  const pointShare = Math.min(
                    100,
                    Math.max(4, Math.round((entry.points / safeLeaderPoints) * 100)),
                  );

                  return (
                    <tr
                      key={`${entry.rank}-${entry.id}`}
                      onClick={() => onSelectPlayer(entry)}
                      className="group cursor-pointer hover:bg-slate-50/90 transition-colors duration-100"
                    >
                      {/* Rank */}
                      <td className="py-3 pl-6 pr-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className={`font-semibold ${
                              entry.rank === 1
                                ? 'text-[#C8102E]'
                                : entry.rank <= 3
                                  ? 'text-slate-900'
                                  : 'text-slate-600'
                            }`}
                          >
                            {entry.rank}
                          </span>
                          {mode === 'live' &&
                            entry.officialRank !== undefined &&
                            entry.officialRank !== entry.rank && (
                              <span className="text-[11px] text-slate-400">
                                ({entry.officialRank})
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Move (Live / World) or Finals Status (Race) */}
                      <td className="py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        {mode === 'live' || mode === 'world' ? (
                          entry.rankChange > 0 ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>+{entry.rankChange}</span>
                            </span>
                          ) : entry.rankChange < 0 ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#C8102E]">
                              <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{entry.rankChange}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>0</span>
                            </span>
                          )
                        ) : entry.qualified ? (
                          <span className="font-sans text-xs font-medium text-emerald-700">
                            Qualified{entry.seed ? ` · Seed ${entry.seed}` : ''}
                          </span>
                        ) : (
                          <span className="font-sans text-xs text-slate-400">Contender</span>
                        )}
                      </td>

                      {/* Player / Pair */}
                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-semibold text-slate-900 group-hover:text-[#C8102E] transition-colors">
                              {entry.name}
                            </span>
                            {entry.atCareerHigh && (mode === 'world' || mode === 'live') && (
                              <span className="text-[11px] font-medium text-amber-700">
                                Career High
                              </span>
                            )}
                          </div>
                          {mode === 'live' && entry.liveActivity && (
                            <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                              <span className="truncate max-w-[200px]">
                                {entry.liveActivity.tournamentName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-medium ${
                                  entry.liveActivity.status === 'Champion' ||
                                  entry.liveActivity.status === 'Finalist' ||
                                  entry.liveActivity.status === 'In Contention'
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {entry.liveActivity.roundLabel}
                              </span>
                              {entry.liveActivity.expiringPoints > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-[#C8102E]">
                                    -{formatPoints(entry.liveActivity.expiringPoints)} defending
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Nation */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2 text-slate-600">
                          <span aria-hidden="true" className="text-base leading-none">
                            {getCountryFlag(entry.countryCode)}
                          </span>
                          <span className="font-mono text-xs font-medium text-slate-800">
                            {entry.countryCode}
                          </span>
                          <span className="text-xs text-slate-400 hidden sm:inline">
                            {getCountryDisplayName(entry.countryCode, entry.countryName)}
                          </span>
                        </div>
                      </td>

                      {mode === 'live' ? (
                        <>
                          {/* Live Projected Points + Relative Bar */}
                          <td className="py-3 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-mono font-semibold tabular-nums text-slate-900">
                                {formatPoints(entry.points)}
                              </span>
                              <div
                                aria-hidden="true"
                                className="w-24 h-1 rounded-full bg-slate-100 overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    entry.rank === 1
                                      ? 'bg-[#C8102E]'
                                      : (entry.projectedDelta ?? 0) > 0
                                        ? 'bg-emerald-600'
                                        : 'bg-slate-400'
                                  }`}
                                  style={{ width: `${pointShare}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Points Earned This Week + Net Projected Change */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums hidden md:table-cell whitespace-nowrap">
                            {(entry.earnedThisWeek ?? 0) > 0 || (entry.projectedDelta ?? 0) !== 0 ? (
                              <div className="flex flex-col items-end">
                                {(entry.earnedThisWeek ?? 0) > 0 && (
                                  <span className="font-semibold text-slate-900">
                                    +{formatPoints(entry.earnedThisWeek ?? 0)}
                                  </span>
                                )}
                                <span
                                  className={`text-[11px] ${
                                    (entry.projectedDelta ?? 0) > 0
                                      ? 'text-emerald-700'
                                      : (entry.projectedDelta ?? 0) < 0
                                        ? 'text-[#C8102E]'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {(entry.projectedDelta ?? 0) > 0
                                    ? `net +${formatPoints(entry.projectedDelta ?? 0)}`
                                    : (entry.projectedDelta ?? 0) < 0
                                      ? `net ${formatPoints(entry.projectedDelta ?? 0)}`
                                      : 'outside top 10'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          {/* Official Tuesday Baseline Points */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-500 hidden lg:table-cell whitespace-nowrap">
                            {formatPoints(entry.officialPoints ?? entry.points)}
                          </td>
                        </>
                      ) : mode === 'world' ? (
                        <>
                          {/* Points + Relative Bar */}
                          <td className="py-3 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-mono font-semibold tabular-nums text-slate-900">
                                {formatPoints(entry.points)}
                              </span>
                              <div
                                aria-hidden="true"
                                className="w-24 h-1 rounded-full bg-slate-100 overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    entry.rank === 1 ? 'bg-[#C8102E]' : 'bg-slate-400'
                                  }`}
                                  style={{ width: `${pointShare}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Weekly Points Delta */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums hidden md:table-cell whitespace-nowrap">
                            {entry.pointsDelta > 0 ? (
                              <span className="font-medium text-emerald-700">
                                +{formatPoints(entry.pointsDelta)}
                              </span>
                            ) : entry.pointsDelta < 0 ? (
                              <span className="font-medium text-[#C8102E]">
                                {formatPoints(entry.pointsDelta)}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>

                          {/* Gap to #1 */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-500 hidden lg:table-cell">
                            {gapToLeader === 0 ? '—' : `-${formatPoints(gapToLeader)}`}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {entry.seasonTitles}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-600 hidden md:table-cell">
                            {entry.seasonFinals}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-600 hidden lg:table-cell">
                            {entry.seasonSemis}
                          </td>
                        </>
                      )}

                      {/* Actions */}
                      <td
                        className="py-3 pl-3 pr-6 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleWatchlist(entry)}
                            aria-label={
                              isWatched
                                ? `Remove ${entry.name} from watchlist`
                                : `Add ${entry.name} to watchlist`
                            }
                            title={isWatched ? 'Remove from Watchlist' : 'Add to Watchlist'}
                            className={`p-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                              isWatched
                                ? 'text-amber-600 bg-amber-50 hover:bg-amber-100'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Star
                              className="h-4 w-4"
                              fill={isWatched ? 'currentColor' : 'none'}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleCompare(entry)}
                            aria-label={
                              isCompared
                                ? `Remove ${entry.name} from comparison`
                                : `Select ${entry.name} for head-to-head comparison`
                            }
                            title={
                              isCompared
                                ? 'Selected for comparison'
                                : 'Select to compare'
                            }
                            className={`p-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                              isCompared
                                ? 'text-[#C8102E] bg-[#C8102E]/10 hover:bg-[#C8102E]/15'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Scale className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination & Provenance Footer */}
      {!error && totalCount > 0 && (
        <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/50 space-y-3">
          {/* Row 1: Range summary + Pagination controls + Page jump */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="text-xs text-slate-600 font-mono tabular-nums">
              Showing <strong className="text-slate-900">{formatPoints(rangeStart)}–{formatPoints(rangeEnd)}</strong> of{' '}
              <strong className="text-slate-900">{formatPoints(totalCount)}</strong>
              {searchScopeCount ? ` matches (Top ${searchScopeCount} scope)` : ' ranked entries'}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Rankings pagination"
                className="flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => handlePageSelect(1)}
                  aria-label="First page"
                  className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => handlePageSelect(page - 1)}
                  aria-label="Previous page"
                  className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Prev</span>
                </button>

                <div className="flex items-center gap-1">
                  {visiblePages.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-xs text-slate-400 select-none"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        disabled={loading}
                        aria-current={item === page ? 'page' : undefined}
                        onClick={() => handlePageSelect(item)}
                        className={`h-9 min-w-[36px] px-2.5 rounded-lg font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                          item === page
                            ? 'bg-slate-900 text-white border border-slate-900'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                </div>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => handlePageSelect(page + 1)}
                  aria-label="Next page"
                  className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => handlePageSelect(totalPages)}
                  aria-label="Last page"
                  className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronsRight className="h-4 w-4" />
                </button>

                {/* Direct Page Jump */}
                <form
                  onSubmit={handleJumpSubmit}
                  className="flex items-center gap-1.5 ml-1 pl-2 border-l border-slate-200"
                >
                  <label htmlFor="page-jump-input" className="text-xs text-slate-500 whitespace-nowrap">
                    Page
                  </label>
                  <input
                    id="page-jump-input"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    className="w-14 h-9 px-2 text-center font-mono text-xs tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-slate-400"
                  />
                  <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    / {totalPages}
                  </span>
                </form>
              </nav>
            )}
          </div>

          {/* Row 2: Sources & Update Week */}
          <div className="pt-2.5 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
            <span className="font-mono tabular-nums">{weekLabel}</span>
            {sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-slate-400">Sources:</span>
                {sources.slice(0, 3).map((source) => (
                  <a
                    key={source.uri}
                    href={source.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#C8102E] transition-colors"
                  >
                    <span className="max-w-[200px] truncate">{source.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
