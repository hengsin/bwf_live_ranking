import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  Minus,
  Scale,
  Search,
  Star,
  X,
} from 'lucide-react';
import { DISCIPLINES, PAGE_SIZE_OPTIONS } from '../types/rankings';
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
  formatPoints,
  getCountryDisplayName,
  safeExternalHref,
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
  const tableCaptionId = useId();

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

  const getAriaSort = (field: SortField): 'ascending' | 'descending' | undefined => {
    if (sortField !== field) return undefined;
    return sortDirection === 'asc' ? 'ascending' : 'descending';
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return (
        <ArrowUpDown
          aria-hidden="true"
          className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0 opacity-75"
        />
      );
    }
    return sortDirection === 'asc' ? (
      <ArrowUp aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-court)] shrink-0" />
    ) : (
      <ArrowDown aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-court)] shrink-0" />
    );
  };

  const disciplineLabel =
    DISCIPLINES.find((d) => d.code === discipline)?.label ?? discipline;
  const modeDisplayName =
    mode === 'live'
      ? 'live calculated rankings'
      : mode === 'world'
        ? 'official world rankings'
        : 'World Tour Finals race';

  const hasActiveFilters =
    searchQuery.trim().length > 0 || countryFilter !== 'ALL' || (mode === 'live' && onlyActive);
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, (page - 1) * pageSize + entries.length);
  const visiblePages = getVisiblePageNumbers(page, totalPages);
  const safeLeaderPoints = Math.max(1, leaderPoints);

  const officialSource = sources.find((s) =>
    s.uri.includes('bwfbadminton.com/rankings'),
  );
  const officialHref =
    safeExternalHref(officialSource?.uri) ?? 'https://bwfbadminton.com/rankings/?id=2';

  return (
    <section
      ref={tableTopRef}
      aria-label="Live rankings table"
      className="court-panel rounded-xl overflow-hidden scroll-mt-20"
    >
      {/* Visually hidden polite status region for sort/filter result announcements */}
      <div role="status" aria-live="polite" className="sr-only">
        {!loading && !error
          ? `Showing ${rangeStart} to ${rangeEnd} of ${totalCount} ${disciplineLabel} ${modeDisplayName}, sorted by ${sortField} ${sortDirection === 'asc' ? 'ascending' : 'descending'}.`
          : ''}
      </div>

      {/* Workspace Filter & Action Toolbar */}
      {isMobile ? (
        <div className="p-3.5 border-b border-[var(--border-subtle)] space-y-2.5">
          {/* Full-width Mode Segmented Control */}
          <div
            role="tablist"
            aria-label="Ranking classification"
            className="grid grid-cols-3 p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] rounded-lg"
          >
            {(
              [
                { id: 'live', label: 'Live' },
                { id: 'world', label: 'Official' },
                { id: 'race', label: 'Tour race' },
              ] as const
            ).map((tab) => {
              const isSelected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onChangeMode(tab.id)}
                  className={`min-h-[38px] px-2 py-1.5 text-label font-semibold rounded-md transition-[background-color,color,border-color] duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                    isSelected
                      ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-muted)] border border-transparent active:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search Input (16px font prevents iOS/Android WebView auto-zoom) */}
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]"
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
              className="w-full h-11 pl-9 pr-10 text-base bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] transition-colors duration-150"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                aria-label="Clear search query"
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[40px] inline-flex items-center justify-center text-[var(--text-muted)] active:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
                className={`inline-flex items-center gap-1 h-10 px-2.5 text-label font-semibold rounded-lg border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                  onlyActive
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]'
                    : 'bg-[var(--surface-panel)] text-[var(--text-secondary)] border-[var(--border-strong)] active:bg-[var(--surface-hover)]'
                }`}
              >
                <span>Active</span>
                <span className="tabular-nums opacity-85">({activePlayersCount})</span>
              </button>
            )}

            <select
              value={countryFilter}
              onChange={(e) => onChangeCountry(e.target.value)}
              aria-label="Filter by nation"
              className="flex-1 min-w-0 h-10 px-2.5 text-label bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
            >
              <option value="ALL">All nations</option>
              {availableCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}: {c.name} ({c.count})
                </option>
              ))}
            </select>

            <select
              value={sortField}
              onChange={(e) => onChangeSort(e.target.value as SortField)}
              aria-label="Sort rankings by"
              className="w-[114px] shrink-0 h-10 px-2 text-label font-medium bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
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
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] active:bg-[var(--btn-primary-hover)] rounded-lg transition-colors duration-150 whitespace-nowrap"
            >
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>Compare selected (2)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-4 sm:px-6 border-b border-[var(--border-subtle)] flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Mode Segmented Control */}
          <div
            role="tablist"
            aria-label="Ranking classification"
            className="inline-flex items-center p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] rounded-lg self-start shrink-0"
          >
            {(
              [
                { id: 'live', label: 'Live calculated' },
                { id: 'world', label: 'Official world' },
                { id: 'race', label: 'World Tour race' },
              ] as const
            ).map((tab) => {
              const isSelected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onChangeMode(tab.id)}
                  className={`px-3.5 py-1.5 text-label font-semibold rounded-md transition-[background-color,color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                    isSelected
                      ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-muted)] border border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search, Active Filter, Nation Filter, Rows Per Page, Compare Shortcut, CSV Export */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onChangeSearch(e.target.value)}
                placeholder={
                  mode === 'live'
                    ? 'Search player, nation, event...'
                    : 'Search player or nation...'
                }
                aria-label="Search player, pair, or nation"
                className="w-full h-10 pl-9 pr-8 text-label bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] transition-colors duration-150"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onChangeSearch('')}
                  aria-label="Clear search query"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {mode === 'live' && (
              <button
                type="button"
                aria-pressed={onlyActive}
                onClick={onToggleOnlyActive}
                className={`inline-flex items-center gap-1.5 h-10 px-3 text-label font-semibold rounded-lg border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                  onlyActive
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]'
                    : 'bg-[var(--surface-panel)] text-[var(--text-secondary)] border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Active this week</span>
                <span className="tabular-nums opacity-85">({activePlayersCount})</span>
              </button>
            )}

            <select
              value={countryFilter}
              onChange={(e) => onChangeCountry(e.target.value)}
              aria-label="Filter by nation"
              className="h-10 px-3 text-label bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
            >
              <option value="ALL">All nations</option>
              {availableCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}: {c.name} ({c.count})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-label text-[var(--text-muted)] whitespace-nowrap shrink-0">
              <span className="hidden sm:inline">Rows</span>
              <select
                value={pageSize}
                onChange={(e) => onChangePageSize(Number(e.target.value))}
                aria-label="Rows per page"
                className="h-10 px-2.5 text-label tabular-nums bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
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
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Compare selected (2)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="px-6 py-14 text-center max-w-lg mx-auto space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-down-soft)] text-[var(--status-down)]">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-heading font-semibold text-[var(--text-primary)]">
              Unable to load live BWF standings
            </h2>
            <p className="text-body text-[var(--text-muted)] leading-relaxed">
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center px-4 py-2 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            Retry live sync
          </button>
        </div>
      )}

      {/* Mobile Touch List View */}
      {!error && isMobile && (
        <div
          className={`divide-y divide-[var(--border-subtle)] transition-opacity duration-150 ${
            loading && entries.length > 0 ? 'opacity-50' : 'opacity-100'
          }`}
        >
          {loading && entries.length === 0 ? (
            Array.from({ length: Math.min(pageSize, 10) }).map((_, idx) => (
              <div key={idx} className="px-3.5 py-3.5 flex items-center gap-3">
                <div className="w-10 space-y-1.5 shrink-0">
                  <div className="h-4 w-7 mx-auto rounded bg-[var(--surface-subtle)] animate-pulse" />
                  <div className="h-3 w-6 mx-auto rounded bg-[var(--surface-subtle)] animate-pulse" />
                </div>
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="h-4 w-40 rounded bg-[var(--surface-subtle)] animate-pulse" />
                  <div className="h-3 w-28 rounded bg-[var(--surface-subtle)] animate-pulse" />
                </div>
                <div className="w-16 space-y-1.5 shrink-0">
                  <div className="h-4 w-14 ml-auto rounded bg-[var(--surface-subtle)] animate-pulse" />
                  <div className="h-3 w-10 ml-auto rounded bg-[var(--surface-subtle)] animate-pulse" />
                </div>
              </div>
            ))
          ) : entries.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-body font-semibold text-[var(--text-primary)]">
                No ranked players match your filters
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)]">
                Try clearing your search or switching back to all nations.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="mt-4 min-h-[44px] px-4 py-2 text-label font-semibold text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)] active:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150"
                >
                  Clear filters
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
                  className={`px-3.5 py-3 min-h-[72px] flex items-center gap-2.5 active:bg-[var(--surface-row-hover)] transition-colors duration-150 cursor-pointer ${
                    entry.rank === 1 ? 'shadow-[inset_3px_0_0_var(--accent-gold)]' : ''
                  }`}
                >
                  {/* Rank & Move */}
                  <div className="w-11 shrink-0 text-center tabular-nums">
                    <div
                      className={`text-body font-bold leading-tight ${
                        entry.rank === 1
                          ? 'text-[var(--accent-gold)]'
                          : entry.rank <= 3
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {entry.rank}
                    </div>
                    <div className="mt-0.5 text-compact leading-none">
                      {mode === 'live' || mode === 'world' ? (
                        entry.rankChange > 0 ? (
                          <span className="inline-flex items-center font-semibold text-[var(--status-up)]">
                            <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>+{entry.rankChange}</span>
                            <span className="sr-only">places up</span>
                          </span>
                        ) : entry.rankChange < 0 ? (
                          <span className="inline-flex items-center font-semibold text-[var(--status-down)]">
                            <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{entry.rankChange}</span>
                            <span className="sr-only">places down</span>
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">-</span>
                        )
                      ) : entry.qualified ? (
                        <span className="font-semibold text-[var(--status-up)]">Q</span>
                      ) : (
                        <span className="text-[var(--text-muted)]">-</span>
                      )}
                    </div>
                  </div>

                  {/* Identity & Live Context */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPlayer(entry);
                        }}
                        className="text-left text-body font-semibold text-[var(--text-primary)] leading-snug truncate focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        {entry.name}
                      </button>
                      {entry.atCareerHigh && (mode === 'world' || mode === 'live') && (
                        <span className="text-compact font-semibold text-[var(--accent-gold)] shrink-0">
                          Peak
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-compact text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <CountryFlag
                          code={entry.countryCode}
                          name={entry.countryName}
                          size="xs"
                        />
                        <span className="font-semibold text-[var(--text-secondary)]">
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
                                ? 'text-[var(--status-up)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {entry.liveActivity.roundLabel}
                          </span>
                          {entry.liveActivity.expiringPoints > 0 && (
                            <span className="tabular-nums text-[var(--status-down)] shrink-0">
                              -{formatPoints(entry.liveActivity.expiringPoints)}
                            </span>
                          )}
                        </>
                      )}

                      {mode === 'race' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {entry.seasonFinals}F · {entry.seasonSemis}SF
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Points & Quick Watchlist Star */}
                  <div className="shrink-0 flex items-center gap-1">
                    <div className="text-right tabular-nums">
                      {mode === 'race' ? (
                        <>
                          <div className="text-body font-bold text-[var(--text-primary)] leading-tight">
                            {entry.seasonTitles}
                          </div>
                          <div className="text-compact text-[var(--text-muted)] leading-tight">
                            {entry.seasonTitles === 1 ? 'title' : 'titles'}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-body font-bold text-[var(--text-primary)] leading-tight">
                            {formatPoints(entry.points)}
                          </div>
                          {mode === 'live' ? (
                            projectedDelta !== 0 ? (
                              <div
                                className={`text-compact font-semibold leading-tight ${
                                  projectedDelta > 0
                                    ? 'text-[var(--status-up)]'
                                    : 'text-[var(--status-down)]'
                                }`}
                              >
                                {projectedDelta > 0
                                  ? `+${formatPoints(projectedDelta)}`
                                  : formatPoints(projectedDelta)}
                              </div>
                            ) : (entry.earnedThisWeek ?? 0) > 0 ? (
                              <div className="text-compact text-[var(--text-muted)] leading-tight">
                                +{formatPoints(entry.earnedThisWeek ?? 0)}
                              </div>
                            ) : null
                          ) : entry.pointsDelta !== 0 ? (
                            <div
                              className={`text-compact font-semibold leading-tight ${
                                entry.pointsDelta > 0
                                  ? 'text-[var(--status-up)]'
                                  : 'text-[var(--status-down)]'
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
                      className={`min-h-[44px] min-w-[40px] -mr-1.5 inline-flex items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                        isWatched
                          ? 'text-[var(--accent-gold)]'
                          : 'text-[var(--border-strong)] active:text-[var(--text-secondary)]'
                      }`}
                    >
                      <Star
                        aria-hidden="true"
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

      {/* Desktop Semantic Table Content */}
      {!error && !isMobile && (
        <div
          role="region"
          aria-labelledby={tableCaptionId}
          tabIndex={0}
          className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
        >
          <table className="w-full text-left border-collapse">
            <caption id={tableCaptionId} className="sr-only">
              {disciplineLabel} {modeDisplayName}, showing {rangeStart} to {rangeEnd} of {totalCount} entries
            </caption>
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-label font-semibold text-[var(--text-muted)]">
                <th scope="col" aria-sort={getAriaSort('rank')} className="py-3 pl-6 pr-3 w-24">
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => onChangeSort('rank')}
                    className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                  >
                    <span>{mode === 'live' ? 'Live rank' : 'Rank'}</span>
                    {renderSortIcon('rank')}
                  </button>
                </th>
                <th
                  scope="col"
                  aria-sort={mode === 'live' || mode === 'world' ? getAriaSort('rankChange') : undefined}
                  className="py-3 px-3 w-24"
                >
                  {mode === 'live' || mode === 'world' ? (
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => onChangeSort('rankChange')}
                      className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                    >
                      <span>{mode === 'live' ? 'Live move' : 'Move'}</span>
                      {renderSortIcon('rankChange')}
                    </button>
                  ) : (
                    <span className="whitespace-nowrap">Finals status</span>
                  )}
                </th>
                <th scope="col" aria-sort={getAriaSort('name')} className="py-3 px-3 min-w-[230px]">
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => onChangeSort('name')}
                    className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                  >
                    <span>Player or pair</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('countryCode')} className="py-3 px-3 min-w-[140px]">
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => onChangeSort('countryCode')}
                    className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                  >
                    <span>Nation</span>
                    {renderSortIcon('countryCode')}
                  </button>
                </th>

                {mode === 'live' ? (
                  <>
                    <th scope="col" aria-sort={getAriaSort('points')} className="py-3 px-3 text-right min-w-[140px]">
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>Live points</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={getAriaSort('earnedThisWeek')}
                      className="py-3 px-3 text-right w-32 hidden md:table-cell"
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => onChangeSort('earnedThisWeek')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>This week</span>
                        {renderSortIcon('earnedThisWeek')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden lg:table-cell whitespace-nowrap">
                      Official pts
                    </th>
                  </>
                ) : mode === 'world' ? (
                  <>
                    <th scope="col" aria-sort={getAriaSort('points')} className="py-3 px-3 text-right min-w-[145px]">
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>Points</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={getAriaSort('pointsDelta')}
                      className="py-3 px-3 text-right w-28 hidden md:table-cell"
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => onChangeSort('pointsDelta')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>Pts change</span>
                        {renderSortIcon('pointsDelta')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden lg:table-cell whitespace-nowrap">
                      Gap to #1
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" aria-sort={getAriaSort('seasonTitles')} className="py-3 px-3 text-right w-28">
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => onChangeSort('seasonTitles')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>2026 titles</span>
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
              className={`divide-y divide-[var(--border-subtle)] text-body transition-opacity duration-150 ${
                loading && entries.length > 0 ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {loading && entries.length === 0 ? (
                Array.from({ length: Math.min(pageSize, 15) }).map((_, idx) => (
                  <tr key={idx} className="h-[54px]">
                    <td className="py-3 pl-6 pr-3">
                      <div className="h-4 w-8 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-12 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-44 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-4 w-24 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="ml-auto h-4 w-20 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3 hidden md:table-cell">
                      <div className="ml-auto h-4 w-14 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3 hidden lg:table-cell">
                      <div className="ml-auto h-4 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 pl-3 pr-6">
                      <div className="ml-auto h-4 w-12 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center">
                    <p className="text-body font-semibold text-[var(--text-primary)]">
                      No ranked players match your current filters
                    </p>
                    <p className="mt-1 text-label text-[var(--text-muted)]">
                      Try clearing your search query or switching back to all nations.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="mt-4 px-4 py-2 text-label font-semibold text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)] hover:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150"
                      >
                        Clear filters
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
                      className={`group cursor-pointer hover:bg-[var(--surface-row-hover)] transition-colors duration-100 ${
                        entry.rank === 1 ? 'shadow-[inset_3px_0_0_var(--accent-gold)]' : ''
                      }`}
                    >
                      {/* Rank */}
                      <td className="py-3 pl-6 pr-3 tabular-nums whitespace-nowrap">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className={`font-bold ${
                              entry.rank === 1
                                ? 'text-[var(--accent-gold)]'
                                : entry.rank <= 3
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {entry.rank}
                          </span>
                          {mode === 'live' &&
                            entry.officialRank !== undefined &&
                            entry.officialRank !== entry.rank && (
                              <span className="text-compact text-[var(--text-muted)]">
                                ({entry.officialRank})
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Move (Live / World) or Finals Status (Race) */}
                      <td className="py-3 px-3 text-label tabular-nums whitespace-nowrap">
                        {mode === 'live' || mode === 'world' ? (
                          entry.rankChange > 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-up)]">
                              <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>+{entry.rankChange}</span>
                              <span className="sr-only">places up</span>
                            </span>
                          ) : entry.rankChange < 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-down)]">
                              <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{entry.rankChange}</span>
                              <span className="sr-only">places down</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                              <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>0</span>
                              <span className="sr-only">unchanged</span>
                            </span>
                          )
                        ) : entry.qualified ? (
                          <span className="font-semibold text-[var(--status-up)]">
                            Qualified{entry.seed ? ` · Seed ${entry.seed}` : ''}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">Contender</span>
                        )}
                      </td>

                      {/* Player / Pair (semantic row header with keyboard-focusable trigger) */}
                      <th scope="row" className="py-3 px-3 font-normal text-left">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectPlayer(entry);
                              }}
                              className="text-left font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-court)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                            >
                              {entry.name}
                            </button>
                            {entry.atCareerHigh && (mode === 'world' || mode === 'live') && (
                              <span className="text-compact font-semibold text-[var(--accent-gold)]">
                                Career high
                              </span>
                            )}
                          </div>
                          {mode === 'live' && entry.liveActivity && (
                            <div className="flex flex-wrap items-center gap-x-1.5 text-compact text-[var(--text-muted)]">
                              <span className="truncate max-w-[210px]">
                                {entry.liveActivity.tournamentName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${
                                  entry.liveActivity.status === 'Champion' ||
                                  entry.liveActivity.status === 'Finalist' ||
                                  entry.liveActivity.status === 'In Contention'
                                    ? 'text-[var(--status-up)]'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {entry.liveActivity.roundLabel}
                              </span>
                              {entry.liveActivity.expiringPoints > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums text-[var(--status-down)]">
                                    -{formatPoints(entry.liveActivity.expiringPoints)} defending
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </th>

                      {/* Nation */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                          <CountryFlag
                            code={entry.countryCode}
                            name={entry.countryName}
                            size="md"
                          />
                          <span className="text-label font-semibold text-[var(--text-primary)]">
                            {entry.countryCode}
                          </span>
                          <span className="text-label text-[var(--text-muted)] hidden sm:inline">
                            {getCountryDisplayName(entry.countryCode, entry.countryName)}
                          </span>
                        </div>
                      </td>

                      {mode === 'live' ? (
                        <>
                          {/* Live Projected Points + Relative Bar */}
                          <td className="py-3 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-bold tabular-nums text-[var(--text-primary)]">
                                {formatPoints(entry.points)}
                              </span>
                              <div
                                aria-hidden="true"
                                className="w-24 h-1 rounded-full bg-[var(--surface-subtle)] overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full transition-[width] duration-200 ${
                                    entry.rank === 1
                                      ? 'bg-[var(--accent-gold)]'
                                      : (entry.projectedDelta ?? 0) > 0
                                        ? 'bg-[var(--accent-court)]'
                                        : 'bg-[var(--border-strong)]'
                                  }`}
                                  style={{ width: `${pointShare}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Points Earned This Week + Net Projected Change */}
                          <td className="py-3 px-3 text-right text-label tabular-nums hidden md:table-cell whitespace-nowrap">
                            {(entry.earnedThisWeek ?? 0) > 0 || (entry.projectedDelta ?? 0) !== 0 ? (
                              <div className="flex flex-col items-end">
                                {(entry.earnedThisWeek ?? 0) > 0 && (
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    +{formatPoints(entry.earnedThisWeek ?? 0)}
                                  </span>
                                )}
                                <span
                                  className={`text-compact ${
                                    (entry.projectedDelta ?? 0) > 0
                                      ? 'text-[var(--status-up)] font-semibold'
                                      : (entry.projectedDelta ?? 0) < 0
                                        ? 'text-[var(--status-down)] font-semibold'
                                        : 'text-[var(--text-muted)]'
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
                              <span className="text-[var(--text-muted)]">-</span>
                            )}
                          </td>

                          {/* Official Tuesday Baseline Points */}
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-muted)] hidden lg:table-cell whitespace-nowrap">
                            {formatPoints(entry.officialPoints ?? entry.points)}
                          </td>
                        </>
                      ) : mode === 'world' ? (
                        <>
                          {/* Points + Relative Bar */}
                          <td className="py-3 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-bold tabular-nums text-[var(--text-primary)]">
                                {formatPoints(entry.points)}
                              </span>
                              <div
                                aria-hidden="true"
                                className="w-24 h-1 rounded-full bg-[var(--surface-subtle)] overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full transition-[width] duration-200 ${
                                    entry.rank === 1
                                      ? 'bg-[var(--accent-gold)]'
                                      : 'bg-[var(--border-strong)]'
                                  }`}
                                  style={{ width: `${pointShare}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Weekly Points Delta */}
                          <td className="py-3 px-3 text-right text-label tabular-nums hidden md:table-cell whitespace-nowrap">
                            {entry.pointsDelta > 0 ? (
                              <span className="font-semibold text-[var(--status-up)]">
                                +{formatPoints(entry.pointsDelta)}
                              </span>
                            ) : entry.pointsDelta < 0 ? (
                              <span className="font-semibold text-[var(--status-down)]">
                                {formatPoints(entry.pointsDelta)}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">0</span>
                            )}
                          </td>

                          {/* Gap to #1 */}
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-muted)] hidden lg:table-cell">
                            {gapToLeader === 0 ? '-' : `-${formatPoints(gapToLeader)}`}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-3 text-right font-bold tabular-nums text-[var(--text-primary)]">
                            {entry.seasonTitles}
                          </td>
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-secondary)] hidden md:table-cell">
                            {entry.seasonFinals}
                          </td>
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-secondary)] hidden lg:table-cell">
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
                            className={`p-1.5 rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                              isWatched
                                ? 'text-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            <Star
                              aria-hidden="true"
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
                            className={`p-1.5 rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                              isCompared
                                ? 'text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            <Scale aria-hidden="true" className="h-4 w-4" />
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
        <div className="px-3.5 sm:px-6 py-3.5 sm:py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] space-y-3">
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
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-primary)] active:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Prev</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-label text-[var(--text-muted)]">
                      Page <strong className="text-[var(--text-primary)]">{page}</strong> / {totalPages}
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => onChangePageSize(Number(e.target.value))}
                      aria-label="Rows per page"
                      className="h-9 px-2 text-label tabular-nums bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)]"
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
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-primary)] active:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </nav>
              )}

              <div className="flex items-center justify-between gap-2 text-compact text-[var(--text-muted)] tabular-nums">
                <span>
                  {formatPoints(rangeStart)} to {formatPoints(rangeEnd)} of {formatPoints(totalCount)}
                </span>
                <span className="truncate">{weekLabel}</span>
              </div>
            </div>
          ) : (
            <>
              {/* Row 1: Range summary + Pagination controls + Page jump */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-label text-[var(--text-muted)] tabular-nums">
                  Showing{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatPoints(rangeStart)} to {formatPoints(rangeEnd)}
                  </strong>{' '}
                  of <strong className="text-[var(--text-primary)]">{formatPoints(totalCount)}</strong>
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
                      className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => handlePageSelect(page - 1)}
                      aria-label="Previous page"
                      className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Prev</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {visiblePages.map((item, idx) =>
                        item === 'ellipsis' ? (
                          <span
                            key={`ellipsis-${idx}`}
                            className="px-1.5 text-label text-[var(--text-muted)] select-none"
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
                            className={`h-9 min-w-[36px] px-2.5 rounded-lg text-label font-semibold tabular-nums transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                              item === page
                                ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)]'
                                : 'bg-[var(--surface-panel)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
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
                      className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages || loading}
                      onClick={() => handlePageSelect(totalPages)}
                      aria-label="Last page"
                      className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <ChevronsRight className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {/* Direct Page Jump */}
                    <form
                      onSubmit={handleJumpSubmit}
                      className="flex items-center gap-1.5 ml-1 pl-2 border-l border-[var(--border-subtle)]"
                    >
                      <label
                        htmlFor="page-jump-input"
                        className="text-label text-[var(--text-muted)] whitespace-nowrap"
                      >
                        Page
                      </label>
                      <input
                        id="page-jump-input"
                        type="number"
                        min={1}
                        max={totalPages}
                        value={jumpInput}
                        onChange={(e) => setJumpInput(e.target.value)}
                        className="w-14 h-9 px-2 text-center text-label tabular-nums bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                      />
                      <span className="text-label tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                        / {totalPages}
                      </span>
                    </form>
                  </nav>
                )}
              </div>

              {/* Row 2: Official Rankings Link & Update Week */}
              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-compact text-[var(--text-muted)]">
                <span className="tabular-nums">{weekLabel}</span>
                <a
                  href={officialHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent-court)] transition-colors duration-150"
                >
                  <span>BWF official world rankings</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
