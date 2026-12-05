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
} from '../utils/countries';
import { CountryFlag } from './CountryFlag';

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
  isMobile?: boolean;
  isNativeMobile?: boolean;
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
  isMobile = false,
  isNativeMobile = false,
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
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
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
      className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl overflow-hidden scroll-mt-20 broadcast-panel"
    >
      {/* Workspace Filter & Action Toolbar */}
      {isMobile ? (
        <div className="p-3.5 border-b border-slate-200 dark:border-[#222a3f] space-y-2.5">
          {/* Full-width Mode Segmented Control */}
          <div
            role="tablist"
            aria-label="Ranking classification"
            className="grid grid-cols-3 p-1 bg-[#f8fafc] dark:bg-[#0c101b] border border-slate-200/80 dark:border-[#222a3f] rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              onClick={() => onChangeMode('live')}
              className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                mode === 'live'
                  ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-400/35 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 active:text-slate-900 dark:active:text-slate-100'
              }`}
            >
              Live
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'world'}
              onClick={() => onChangeMode('world')}
              className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                mode === 'world'
                  ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-400/35 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 active:text-slate-900 dark:active:text-slate-100'
              }`}
            >
              Official World
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'race'}
              onClick={() => onChangeMode('race')}
              className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                mode === 'race'
                  ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-400/35 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 active:text-slate-900 dark:active:text-slate-100'
              }`}
            >
              Tour Race
            </button>
          </div>

          {/* Search Input (16px font prevents iOS/Android WebView auto-zoom) */}
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder={
                mode === 'live'
                  ? 'Search player, nation, or event...'
                  : 'Search player or nation...'
              }
              aria-label="Search player, pair, or nation"
              className="w-full h-11 pl-9 pr-10 text-base bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-indigo-400/20 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                aria-label="Clear search query"
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[40px] inline-flex items-center justify-center text-slate-400 dark:text-slate-500 active:text-slate-700 dark:active:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Compact Filter & Sort Row */}
          <div className="flex items-center gap-2">
            {mode === 'live' && (
              <button
                type="button"
                aria-pressed={onlyActive}
                onClick={onToggleOnlyActive}
                className={`inline-flex items-center gap-1 h-10 px-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                  onlyActive
                    ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-200 dark:border-indigo-400/40'
                    : 'bg-white dark:bg-[#0c101b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#222a3f] active:bg-[#eef2ff] dark:active:bg-[#1a2236]'
                }`}
              >
                <span>Active</span>
                <span
                  className={`font-mono tabular-nums ${
                    onlyActive ? 'text-indigo-100 dark:text-cyan-300' : 'text-slate-400 dark:text-slate-500'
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
              className="flex-1 min-w-0 h-10 px-2.5 text-sm bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400"
            >
              <option value="ALL">All Nations</option>
              {availableCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.count})
                </option>
              ))}
            </select>

            <select
              value={sortField}
              onChange={(e) => onChangeSort(e.target.value as SortField)}
              aria-label="Sort rankings by"
              className="w-[108px] shrink-0 h-10 px-2 text-xs font-medium bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400"
            >
              <option value="rank">Sort: Rank</option>
              {(mode === 'live' || mode === 'world') && (
                <option value="rankChange">Sort: Move</option>
              )}
              {(mode === 'live' || mode === 'world') && (
                <option value="points">Sort: Points</option>
              )}
              {mode === 'live' && <option value="earnedThisWeek">Sort: Week</option>}
              {mode === 'world' && <option value="pointsDelta">Sort: Delta</option>}
              {mode === 'race' && <option value="seasonTitles">Sort: Titles</option>}
              <option value="name">Sort: Name</option>
            </select>
          </div>

          {compareIds.length === 2 && (
            <button
              type="button"
              onClick={onOpenCompareView}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 text-xs font-semibold text-white bg-indigo-600 active:bg-indigo-700 dark:bg-indigo-600 dark:active:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
            >
              <Scale className="h-4 w-4" />
              <span>Compare Selected (2)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-4 sm:px-6 border-b border-slate-200 dark:border-[#222a3f] flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Mode Segmented Control */}
          <div
            role="tablist"
            aria-label="Ranking classification"
            className="inline-flex items-center p-1 bg-[#f8fafc] dark:bg-[#0c101b] border border-slate-200/80 dark:border-[#222a3f] rounded-lg self-start shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              onClick={() => onChangeMode('live')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                mode === 'live'
                  ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-400/35 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Live Calculated
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'world'}
              onClick={() => onChangeMode('world')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                mode === 'world'
                  ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-400/35 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Official World
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'race'}
              onClick={() => onChangeMode('race')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                mode === 'race'
                  ? 'bg-white dark:bg-[#1e263b] text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-400/35 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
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
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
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
                className="w-full h-10 pl-9 pr-8 text-sm bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-indigo-400/20 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onChangeSearch('')}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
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
                className={`inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                  onlyActive
                    ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-200 dark:border-indigo-400/40'
                    : 'bg-white dark:bg-[#0c101b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#222a3f] hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                <span>Active This Week</span>
                <span
                  className={`font-mono tabular-nums ${
                    onlyActive ? 'text-indigo-100 dark:text-cyan-300' : 'text-slate-400 dark:text-slate-500'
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
              className="h-10 px-3 text-sm bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-indigo-400/20"
            >
              <option value="ALL">All Nations</option>
              {availableCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.count})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
              <span className="hidden sm:inline">Rows</span>
              <select
                value={pageSize}
                onChange={(e) => onChangePageSize(Number(e.target.value))}
                aria-label="Rows per page"
                className="h-10 px-2.5 text-sm font-mono tabular-nums bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-indigo-400/20"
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
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Compare Selected (2)</span>
              </button>
            )}

            {!isNativeMobile && (
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={() => exportRankingsToCsv(entries, discipline, mode, weekLabel)}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="px-6 py-14 text-center max-w-lg mx-auto space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-red-50 dark:bg-rose-500/15 text-red-600 dark:text-rose-400">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Unable to load live BWF standings
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors"
          >
            Retry Live Sync
          </button>
        </div>
      )}

      {/* Mobile Touch List View */}
      {!error && isMobile && (
        <div
          className={`divide-y divide-slate-100 dark:divide-[#222a3f]/80 transition-opacity duration-150 ${
            loading && entries.length > 0 ? 'opacity-50' : 'opacity-100'
          }`}
        >
          {loading && entries.length === 0 ? (
            Array.from({ length: Math.min(pageSize, 10) }).map((_, idx) => (
              <div key={idx} className="px-3.5 py-3.5 flex items-center gap-3">
                <div className="w-10 space-y-1.5 shrink-0">
                  <div className="h-4 w-7 mx-auto rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-3 w-6 mx-auto rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                </div>
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="h-4 w-40 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-3 w-28 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                </div>
                <div className="w-16 space-y-1.5 shrink-0">
                  <div className="h-4 w-14 ml-auto rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-3 w-10 ml-auto rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                </div>
              </div>
            ))
          ) : entries.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                No ranked players match your filters
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Try clearing your search or switching back to all nations.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="mt-4 min-h-[44px] px-4 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-[#eef2ff] dark:bg-[#1a2236] active:bg-indigo-100 dark:active:bg-[#222a3f] rounded-lg transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            entries.map((entry) => {
              const isWatched = watchlistIds.has(entry.id);
              const projectedDelta = entry.projectedDelta ?? 0;

              return (
                <div
                  key={`mobile-${entry.rank}-${entry.id}`}
                  onClick={() => onSelectPlayer(entry)}
                  className="px-3.5 py-3 min-h-[72px] flex items-center gap-2.5 active:bg-[#f8faff] dark:active:bg-[#161d2f] transition-colors cursor-pointer"
                >
                  {/* Rank & Move */}
                  <div className="w-11 shrink-0 text-center font-mono tabular-nums">
                    <div
                      className={`text-base font-bold leading-tight ${
                        entry.rank === 1
                          ? 'text-indigo-600 dark:text-cyan-400'
                          : entry.rank <= 3
                            ? 'text-slate-900 dark:text-slate-50'
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {entry.rank}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-none">
                      {mode === 'live' || mode === 'world' ? (
                        entry.rankChange > 0 ? (
                          <span className="inline-flex items-center font-medium text-emerald-700 dark:text-emerald-400">
                            <ArrowUp className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            +{entry.rankChange}
                          </span>
                        ) : entry.rankChange < 0 ? (
                          <span className="inline-flex items-center font-medium text-red-600 dark:text-rose-400">
                            <ArrowDown className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            {entry.rankChange}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )
                      ) : entry.qualified ? (
                        <span className="font-sans font-semibold text-emerald-700 dark:text-emerald-400">Q</span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </div>
                  </div>

                  {/* Identity & Live Context */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 leading-snug truncate">
                        {entry.name}
                      </span>
                      {entry.atCareerHigh && (mode === 'world' || mode === 'live') && (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                          Peak
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <CountryFlag
                          code={entry.countryCode}
                          name={entry.countryName}
                          size="xs"
                        />
                        <span className="font-mono text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          {entry.countryCode}
                        </span>
                      </span>

                      {mode === 'live' && entry.liveActivity && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-medium truncate max-w-[140px] ${
                              entry.liveActivity.status === 'Champion' ||
                              entry.liveActivity.status === 'Finalist' ||
                              entry.liveActivity.status === 'In Contention'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {entry.liveActivity.roundLabel}
                          </span>
                          {entry.liveActivity.expiringPoints > 0 && (
                            <span className="font-mono text-[11px] tabular-nums text-red-600 dark:text-rose-400 shrink-0">
                              -{formatPoints(entry.liveActivity.expiringPoints)}
                            </span>
                          )}
                        </>
                      )}

                      {mode === 'race' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] tabular-nums">
                            {entry.seasonFinals}F · {entry.seasonSemis}SF
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Points & Quick Watchlist Star */}
                  <div className="shrink-0 flex items-center gap-1">
                    <div className="text-right font-mono tabular-nums">
                      {mode === 'race' ? (
                        <>
                          <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 leading-tight">
                            {entry.seasonTitles}
                          </div>
                          <div className="text-[10px] font-sans text-slate-400 dark:text-slate-500 leading-tight">
                            {entry.seasonTitles === 1 ? 'title' : 'titles'}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 leading-tight">
                            {formatPoints(entry.points)}
                          </div>
                          {mode === 'live' ? (
                            projectedDelta !== 0 ? (
                              <div
                                className={`text-[11px] font-medium leading-tight ${
                                  projectedDelta > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-rose-400'
                                }`}
                              >
                                {projectedDelta > 0
                                  ? `+${formatPoints(projectedDelta)}`
                                  : formatPoints(projectedDelta)}
                              </div>
                            ) : (entry.earnedThisWeek ?? 0) > 0 ? (
                              <div className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight">
                                +{formatPoints(entry.earnedThisWeek ?? 0)}
                              </div>
                            ) : null
                          ) : entry.pointsDelta !== 0 ? (
                            <div
                              className={`text-[11px] font-medium leading-tight ${
                                entry.pointsDelta > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-rose-400'
                              }`}
                            >
                              {entry.pointsDelta > 0
                                ? `+${formatPoints(entry.pointsDelta)}`
                                : formatPoints(entry.pointsDelta)}
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatchlist(entry);
                      }}
                      aria-label={
                        isWatched
                          ? `Remove ${entry.name} from watchlist`
                          : `Add ${entry.name} to watchlist`
                      }
                      className={`min-h-[44px] min-w-[38px] -mr-1.5 inline-flex items-center justify-center rounded-lg transition-colors ${
                        isWatched
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-300 dark:text-slate-600 active:text-slate-600 dark:active:text-slate-300'
                      }`}
                    >
                      <Star
                        className="h-4 w-4"
                        fill={isWatched ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Desktop Table Content */}
      {!error && !isMobile && (
        <div className="relative overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#222a3f] bg-[#f8fafd] dark:bg-[#151b2c] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-3 pl-6 pr-3 w-24">
                  <button
                    type="button"
                    onClick={() => onChangeSort('rank')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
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
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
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
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    <span>Player / Pair</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th scope="col" className="py-3 px-3 min-w-[135px]">
                  <button
                    type="button"
                    onClick={() => onChangeSort('countryCode')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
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
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto whitespace-nowrap"
                      >
                        <span>Live Points</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-32 hidden md:table-cell">
                      <button
                        type="button"
                        onClick={() => onChangeSort('earnedThisWeek')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto whitespace-nowrap"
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
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto whitespace-nowrap"
                      >
                        <span>Points</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden md:table-cell">
                      <button
                        type="button"
                        onClick={() => onChangeSort('pointsDelta')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto whitespace-nowrap"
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
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto whitespace-nowrap"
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
              className={`divide-y divide-slate-100 dark:divide-[#222a3f]/80 text-sm transition-opacity duration-150 ${
                loading && entries.length > 0 ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {loading && entries.length === 0 ? (
                Array.from({ length: Math.min(pageSize, 15) }).map((_, idx) => (
                  <tr key={idx} className="h-[52px]">
                    <td className="py-3 pl-6 pr-3">
                      <div className="h-4 w-8 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-12 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-44 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-24 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="ml-auto h-4 w-20 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 px-3 hidden md:table-cell">
                      <div className="ml-auto h-4 w-14 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 px-3 hidden lg:table-cell">
                      <div className="ml-auto h-4 w-16 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                    <td className="py-3 pl-3 pr-6">
                      <div className="ml-auto h-4 w-12 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                      No ranked players match your current filters
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Try clearing your search query or switching back to all nations.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="mt-4 px-4 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-[#eef2ff] dark:bg-[#1a2236] hover:bg-indigo-100 dark:hover:bg-[#222a3f] rounded-lg transition-colors"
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
                      className="group cursor-pointer hover:bg-[#f8faff] dark:hover:bg-[#161d2f] transition-colors duration-100"
                    >
                      {/* Rank */}
                      <td className="py-3 pl-6 pr-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className={`font-semibold ${
                              entry.rank === 1
                                ? 'text-indigo-600 dark:text-cyan-400'
                                : entry.rank <= 3
                                  ? 'text-slate-900 dark:text-slate-50'
                                  : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {entry.rank}
                          </span>
                          {mode === 'live' &&
                            entry.officialRank !== undefined &&
                            entry.officialRank !== entry.rank && (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                ({entry.officialRank})
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Move (Live / World) or Finals Status (Race) */}
                      <td className="py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        {mode === 'live' || mode === 'world' ? (
                          entry.rankChange > 0 ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                              <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>+{entry.rankChange}</span>
                            </span>
                          ) : entry.rankChange < 0 ? (
                            <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-rose-400">
                              <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{entry.rankChange}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                              <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>0</span>
                            </span>
                          )
                        ) : entry.qualified ? (
                          <span className="font-sans text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Qualified{entry.seed ? ` · Seed ${entry.seed}` : ''}
                          </span>
                        ) : (
                          <span className="font-sans text-xs text-slate-400 dark:text-slate-500">Contender</span>
                        )}
                      </td>

                      {/* Player / Pair */}
                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-50 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {entry.name}
                            </span>
                            {entry.atCareerHigh && (mode === 'world' || mode === 'live') && (
                              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                Career High
                              </span>
                            )}
                          </div>
                          {mode === 'live' && entry.liveActivity && (
                            <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="truncate max-w-[200px]">
                                {entry.liveActivity.tournamentName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-medium ${
                                  entry.liveActivity.status === 'Champion' ||
                                  entry.liveActivity.status === 'Finalist' ||
                                  entry.liveActivity.status === 'In Contention'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {entry.liveActivity.roundLabel}
                              </span>
                              {entry.liveActivity.expiringPoints > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-red-600 dark:text-rose-400">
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
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                          <CountryFlag
                            code={entry.countryCode}
                            name={entry.countryName}
                            size="md"
                          />
                          <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                            {entry.countryCode}
                          </span>
                          <span className="text-xs text-slate-400 dark:text-slate-500 hidden sm:inline">
                            {getCountryDisplayName(entry.countryCode, entry.countryName)}
                          </span>
                        </div>
                      </td>

                      {mode === 'live' ? (
                        <>
                          {/* Live Projected Points + Relative Bar */}
                          <td className="py-3 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                {formatPoints(entry.points)}
                              </span>
                              <div
                                aria-hidden="true"
                                className="w-24 h-1 rounded-full bg-slate-100 dark:bg-[#1e263b] overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    entry.rank === 1
                                      ? 'bg-gradient-to-r from-indigo-600 to-cyan-500 dark:from-indigo-400 dark:to-cyan-400'
                                      : (entry.projectedDelta ?? 0) > 0
                                        ? 'bg-emerald-600 dark:bg-emerald-400'
                                        : 'bg-slate-400 dark:bg-slate-500'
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
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    +{formatPoints(entry.earnedThisWeek ?? 0)}
                                  </span>
                                )}
                                <span
                                  className={`text-[11px] ${
                                    (entry.projectedDelta ?? 0) > 0
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : (entry.projectedDelta ?? 0) < 0
                                        ? 'text-red-600 dark:text-rose-400'
                                        : 'text-slate-400 dark:text-slate-500'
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
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>

                          {/* Official Tuesday Baseline Points */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 hidden lg:table-cell whitespace-nowrap">
                            {formatPoints(entry.officialPoints ?? entry.points)}
                          </td>
                        </>
                      ) : mode === 'world' ? (
                        <>
                          {/* Points + Relative Bar */}
                          <td className="py-3 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                {formatPoints(entry.points)}
                              </span>
                              <div
                                aria-hidden="true"
                                className="w-24 h-1 rounded-full bg-slate-100 dark:bg-[#1e263b] overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    entry.rank === 1
                                      ? 'bg-gradient-to-r from-indigo-600 to-cyan-500 dark:from-indigo-400 dark:to-cyan-400'
                                      : 'bg-slate-400 dark:bg-slate-500'
                                  }`}
                                  style={{ width: `${pointShare}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Weekly Points Delta */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums hidden md:table-cell whitespace-nowrap">
                            {entry.pointsDelta > 0 ? (
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                +{formatPoints(entry.pointsDelta)}
                              </span>
                            ) : entry.pointsDelta < 0 ? (
                              <span className="font-medium text-red-600 dark:text-rose-400">
                                {formatPoints(entry.pointsDelta)}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">0</span>
                            )}
                          </td>

                          {/* Gap to #1 */}
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 hidden lg:table-cell">
                            {gapToLeader === 0 ? '—' : `-${formatPoints(gapToLeader)}`}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {entry.seasonTitles}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                            {entry.seasonFinals}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 hidden lg:table-cell">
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
                            className={`p-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                              isWatched
                                ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                                : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236]'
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
                            className={`p-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                              isCompared
                                ? 'text-indigo-700 dark:text-cyan-300 bg-indigo-600/10 dark:bg-cyan-400/15 hover:bg-indigo-600/15 dark:hover:bg-cyan-400/25'
                                : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236]'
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
        <div className="px-3.5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 dark:border-[#222a3f] bg-[#f8fafc] dark:bg-[#0c101b] space-y-3">
          {isMobile ? (
            <div className="space-y-2.5">
              {totalPages > 1 && (
                <nav
                  aria-label="Rankings pagination"
                  className="flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => handlePageSelect(page - 1)}
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#111522] text-xs font-semibold text-slate-700 dark:text-slate-200 active:bg-[#eef2ff] dark:active:bg-[#1a2236] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Prev</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      Page <strong className="text-slate-900 dark:text-slate-100">{page}</strong> / {totalPages}
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => onChangePageSize(Number(e.target.value))}
                      aria-label="Rows per page"
                      className="h-9 px-2 text-xs font-mono tabular-nums bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-700 dark:text-slate-200"
                    >
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={page >= totalPages || loading}
                    onClick={() => handlePageSelect(page + 1)}
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#111522] text-xs font-semibold text-slate-700 dark:text-slate-200 active:bg-[#eef2ff] dark:active:bg-[#1a2236] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </nav>
              )}

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span>
                  {formatPoints(rangeStart)}–{formatPoints(rangeEnd)} of {formatPoints(totalCount)}
                </span>
                <span className="truncate">{weekLabel}</span>
              </div>
            </div>
          ) : (
            <>
              {/* Row 1: Range summary + Pagination controls + Page jump */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  Showing <strong className="text-slate-900 dark:text-slate-100">{formatPoints(rangeStart)}–{formatPoints(rangeEnd)}</strong> of{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{formatPoints(totalCount)}</strong>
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
                      className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#111522] text-slate-600 dark:text-slate-300 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => handlePageSelect(page - 1)}
                      aria-label="Previous page"
                      className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#111522] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span className="hidden sm:inline">Prev</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {visiblePages.map((item, idx) =>
                        item === 'ellipsis' ? (
                          <span
                            key={`ellipsis-${idx}`}
                            className="px-1.5 text-xs text-slate-400 dark:text-slate-500 select-none"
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
                                ? 'bg-indigo-600 text-white border border-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-200 dark:border-indigo-400/40'
                                : 'bg-white dark:bg-[#111522] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#222a3f] hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300'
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
                      className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#111522] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages || loading}
                      onClick={() => handlePageSelect(totalPages)}
                      aria-label="Last page"
                      className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#111522] text-slate-600 dark:text-slate-300 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsRight className="h-4 w-4" />
                    </button>

                    {/* Direct Page Jump */}
                    <form
                      onSubmit={handleJumpSubmit}
                      className="flex items-center gap-1.5 ml-1 pl-2 border-l border-slate-200 dark:border-[#222a3f]"
                    >
                      <label htmlFor="page-jump-input" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        Page
                      </label>
                      <input
                        id="page-jump-input"
                        type="number"
                        min={1}
                        max={totalPages}
                        value={jumpInput}
                        onChange={(e) => setJumpInput(e.target.value)}
                        className="w-14 h-9 px-2 text-center font-mono text-xs tabular-nums bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400"
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        / {totalPages}
                      </span>
                    </form>
                  </nav>
                )}
              </div>

              {/* Row 2: Official Rankings Link & Update Week */}
              <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#222a3f] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">{weekLabel}</span>
                {(() => {
                  const officialSource = sources.find((s) =>
                    s.uri.includes('bwfbadminton.com/rankings'),
                  );
                  const href = officialSource?.uri ?? 'https://bwfbadminton.com/rankings/?id=2';
                  return (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                    >
                      <span>BWF Official World Rankings</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  );
                })()}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
