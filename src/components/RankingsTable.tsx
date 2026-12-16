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
import { PAGE_SIZE_OPTIONS } from '../types/rankings';
import type {
  CountryFacet,
  DisciplineCode,
  GroundingSource,
  PreviousWeekResult,
  RaceMeta,
  RankedEntry,
  RankingMode,
  SortDirection,
  SortField,
} from '../types/rankings';
import {
  formatPoints,
  safeExternalHref,
} from '../utils/countries';
import { useI18n } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';

interface RankingsTableProps {
  discipline: DisciplineCode;
  mode: RankingMode;
  weekLabel: string;
  entries: RankedEntry[];
  leaderPoints: number;
  sources: GroundingSource[];
  availableCountries: CountryFacet[];
  raceMeta?: RaceMeta;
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

const BWF_SPONSOR_PREFIX_RE =
  /^(?:(?:YONEX[- ]SUNRISE|YONEX|SUNRISE|HSBC|VICTOR|LI[- ]NING|DAIHATSU|PERODUA|PETRONAS|TOYOTA|KAPAL API(?: GROUP)?|SATHIO GROUP|KFF|CLASH ROYALE|PRINCESS SIRIVANNAVARI|TOTALENERGIES|ORLEN|FZ FORZA|FELET|BABOLAT|RSL|ASHAWAY|APACS|PROTECH|KAWASAKI|MIZUNO|BARFOOT\s*&\s*THOMPSON|CROWN GROUP|CELCOM AXIATA|DANISA|BLIBLI|BCA|BANK\s+NEGARA\s+INDONESIA|WONDR\s+BY\s+BNI|WONDR|BNI)\s+)+/i;

function compactTournamentLabel(rawName: string): string {
  const cleaned = rawName
    .replace(BWF_SPONSOR_PREFIX_RE, '')
    .replace(/\s+(?:presented|powered)\s+by\s+.+$/i, '')
    .replace(/^20\d{2}\s+/, '')
    .replace(/\s+20\d{2}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || rawName.trim();
}

export function RankingsTable({
  discipline,
  mode,
  weekLabel,
  entries,
  leaderPoints,
  sources,
  availableCountries,
  raceMeta,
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
  const {
    t,
    getDisciplineLabel,
    getCountryName,
    translateRoundLabel,
    translateWeekLabel,
  } = useI18n();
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

  const disciplineLabel = getDisciplineLabel(discipline);
  const modeDisplayName =
    mode === 'live'
      ? t('table.modeDisplay.live')
      : mode === 'world'
        ? t('table.modeDisplay.world')
        : t('table.modeDisplay.race');
  const localizedWeekLabel = translateWeekLabel(weekLabel);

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
    safeExternalHref(officialSource?.uri) ??
    (mode === 'race'
      ? 'https://bwfbadminton.com/rankings/?id=9'
      : 'https://bwfbadminton.com/rankings/?id=2');
  const isRaceAwaitingSeason =
    mode === 'race' &&
    raceMeta?.seasonStatus === 'awaiting_season' &&
    entries.length === 0 &&
    !hasActiveFilters;
  const raceSeasonYear = raceMeta?.seasonYear ?? 2027;

  const renderPreviousWeekCell = (pw: PreviousWeekResult | null | undefined) => {
    if (!pw) {
      return (
        <span className="text-[var(--text-muted)]" aria-label={t('table.notApplicableAria')}>
          —
        </span>
      );
    }

    const roundText = pw.roundLabel ? translateRoundLabel(pw.roundLabel) : null;
    const compactTournamentName = pw.tournamentName
      ? compactTournamentLabel(pw.tournamentName)
      : null;
    const rankSummary =
      pw.rankChange > 0 ? `+${pw.rankChange}` : pw.rankChange < 0 ? `${pw.rankChange}` : '0';
    const ptsSummary =
      pw.pointsDelta > 0
        ? `+${formatPoints(pw.pointsDelta)} ${t('table.ptsUnit')}`
        : pw.pointsDelta < 0
          ? `${formatPoints(pw.pointsDelta)} ${t('table.ptsUnit')}`
          : `0 ${t('table.ptsUnit')}`;
    const tooltipParts: string[] = [];
    if (pw.tournamentName) {
      const eventLine = roundText ? `${pw.tournamentName} · ${roundText}` : pw.tournamentName;
      tooltipParts.push(
        pw.earnedPoints > 0
          ? `${eventLine} (+${formatPoints(pw.earnedPoints)} ${t('table.ptsUnit')})`
          : eventLine,
      );
    }
    tooltipParts.push(`${rankSummary} · ${ptsSummary}`);

    return (
      <div
        className="w-full max-w-[124px] ml-auto overflow-hidden text-right leading-tight space-y-0.5"
        title={tooltipParts.join(' | ')}
      >
        <div className="flex items-center justify-end gap-1 text-compact tabular-nums whitespace-nowrap">
          {pw.rankChange > 0 ? (
            <span className="inline-flex items-center font-semibold text-[var(--status-up)]">
              <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>+{pw.rankChange}</span>
            </span>
          ) : pw.rankChange < 0 ? (
            <span className="inline-flex items-center font-semibold text-[var(--status-down)]">
              <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{pw.rankChange}</span>
            </span>
          ) : (
            <span className="inline-flex items-center text-[var(--text-muted)]">
              <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>0</span>
            </span>
          )}
          <span aria-hidden="true" className="text-[var(--text-muted)]">
            ·
          </span>
          {pw.pointsDelta > 0 ? (
            <span className="font-semibold text-[var(--status-up)]">
              +{formatPoints(pw.pointsDelta)}
            </span>
          ) : pw.pointsDelta < 0 ? (
            <span className="font-semibold text-[var(--status-down)]">
              {formatPoints(pw.pointsDelta)}
            </span>
          ) : (
            <span className="text-[var(--text-muted)]">0</span>
          )}
        </div>
        {compactTournamentName && (
          <div className="text-compact text-[var(--text-muted)] truncate">
            {compactTournamentName}
          </div>
        )}
        {roundText && (
          <div className="text-compact font-semibold text-[var(--text-secondary)] truncate">
            {roundText}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      ref={tableTopRef}
      aria-label={t('table.sectionAria')}
      className="court-panel rounded-xl overflow-hidden scroll-mt-20"
    >
      {/* Visually hidden polite status region for sort/filter result announcements */}
      <div role="status" aria-live="polite" className="sr-only">
        {!loading && !error
          ? t('table.statusAnnouncement', {
              start: rangeStart,
              end: rangeEnd,
              total: totalCount,
              discipline: disciplineLabel,
              mode: modeDisplayName,
              sortField,
              sortDir: sortDirection === 'asc' ? t('table.sortAsc') : t('table.sortDesc'),
            })
          : ''}
      </div>

      {/* Workspace Filter & Action Toolbar */}
      {isMobile ? (
        <div className="p-3.5 border-b border-[var(--border-subtle)] space-y-2.5">
          {/* Full-width Mode Segmented Control */}
          <div
            role="tablist"
            aria-label={t('table.classificationAria')}
            className="grid grid-cols-3 p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] rounded-lg"
          >
            {(
              [
                { id: 'live', label: t('table.tab.mobile.live') },
                { id: 'world', label: t('table.tab.mobile.world') },
                { id: 'race', label: t('table.tab.mobile.race') },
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
                  ? t('table.searchPlaceholder.live')
                  : t('table.searchPlaceholder.other')
              }
              aria-label={t('table.searchAria')}
              className="w-full h-11 pl-9 pr-10 text-base bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] transition-colors duration-150"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                aria-label={t('table.clearSearchAria')}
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
                <span>{t('table.activeShort')}</span>
                <span className="tabular-nums opacity-85">({activePlayersCount})</span>
              </button>
            )}

            <select
              value={countryFilter}
              onChange={(e) => onChangeCountry(e.target.value)}
              aria-label={t('table.filterNationAria')}
              className="flex-1 min-w-0 h-10 px-2.5 text-label bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
            >
              <option value="ALL">{t('table.allNations')}</option>
              {availableCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}: {getCountryName(c.code, c.name)} ({c.count})
                </option>
              ))}
            </select>

            <select
              value={sortField}
              onChange={(e) => onChangeSort(e.target.value as SortField)}
              aria-label={t('table.sortByAria')}
              className="w-[114px] shrink-0 h-10 px-2 text-label font-medium bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
            >
              <option value="rank">{t('table.sort.rank')}</option>
              <option value="rankChange">{t('table.sort.move')}</option>
              <option value="points">{t('table.sort.points')}</option>
              {mode === 'live' && <option value="earnedThisWeek">{t('table.sort.week')}</option>}
              {mode === 'world' && <option value="pointsDelta">{t('table.sort.delta')}</option>}
              <option value="name">{t('table.sort.name')}</option>
            </select>
          </div>

          {compareIds.length === 2 && (
            <button
              type="button"
              onClick={onOpenCompareView}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] active:bg-[var(--btn-primary-hover)] rounded-lg transition-colors duration-150 whitespace-nowrap"
            >
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>{t('table.compareSelected')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-4 sm:px-6 border-b border-[var(--border-subtle)] flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Mode Segmented Control */}
          <div
            role="tablist"
            aria-label={t('table.classificationAria')}
            className="inline-flex items-center p-1 bg-[var(--surface-subtle)] border border-[var(--border-subtle)] rounded-lg self-start shrink-0"
          >
            {(
              [
                { id: 'live', label: t('table.tab.desktop.live') },
                { id: 'world', label: t('table.tab.desktop.world') },
                { id: 'race', label: t('table.tab.desktop.race') },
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
                    ? t('table.searchPlaceholder.live')
                    : t('table.searchPlaceholder.other')
                }
                aria-label={t('table.searchAria')}
                className="w-full h-10 pl-9 pr-8 text-label bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] transition-colors duration-150"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onChangeSearch('')}
                  aria-label={t('table.clearSearchAria')}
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
                <span>{t('table.activeThisWeek')}</span>
                <span className="tabular-nums opacity-85">({activePlayersCount})</span>
              </button>
            )}

            <select
              value={countryFilter}
              onChange={(e) => onChangeCountry(e.target.value)}
              aria-label={t('table.filterNationAria')}
              className="h-10 px-3 text-label bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
            >
              <option value="ALL">{t('table.allNations')}</option>
              {availableCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}: {getCountryName(c.code, c.name)} ({c.count})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-label text-[var(--text-muted)] whitespace-nowrap shrink-0">
              <span className="hidden sm:inline">{t('table.rows')}</span>
              <select
                value={pageSize}
                onChange={(e) => onChangePageSize(Number(e.target.value))}
                aria-label={t('table.rowsPerPageAria')}
                className="h-10 px-2.5 text-label tabular-nums bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {t('table.perPage', { size })}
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
                <span>{t('table.compareSelected')}</span>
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
              {t('table.errorTitle')}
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
            {t('table.retrySync')}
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
            <div className="px-5 py-12 text-center max-w-md mx-auto">
              <p className="text-body font-semibold text-[var(--text-primary)]">
                {isRaceAwaitingSeason
                  ? t('table.raceAwaitingTitle', { year: raceSeasonYear })
                  : t('table.emptyTitle')}
              </p>
              <p className="mt-1.5 text-label text-[var(--text-muted)] leading-relaxed">
                {isRaceAwaitingSeason
                  ? t('table.raceAwaitingSubtitle', { year: raceSeasonYear })
                  : t('table.emptySubtitle')}
              </p>
              {isRaceAwaitingSeason ? (
                <a
                  href={officialHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-label font-semibold text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)] active:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150"
                >
                  <span>{t('table.bwfOfficialRaceLink')}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : hasActiveFilters ? (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="mt-4 min-h-[44px] px-4 py-2 text-label font-semibold text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)] active:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150"
                >
                  {t('table.clearFilters')}
                </button>
              ) : null}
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
                            <span className="sr-only">{t('table.placesUpSr')}</span>
                          </span>
                        ) : entry.rankChange < 0 ? (
                          <span className="inline-flex items-center font-semibold text-[var(--status-down)]">
                            <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{entry.rankChange}</span>
                            <span className="sr-only">{t('table.placesDownSr')}</span>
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
                          {t('table.peakShort')}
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
                            {translateRoundLabel(entry.liveActivity.roundLabel)}
                          </span>
                          {entry.liveActivity.expiringPoints > 0 && (
                            <span className="tabular-nums text-[var(--status-down)] shrink-0">
                              -{formatPoints(entry.liveActivity.expiringPoints)}
                            </span>
                          )}
                        </>
                      )}

                      {mode === 'race' && typeof entry.tournamentsCount === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {t('table.raceEventsPlayed', { count: entry.tournamentsCount })}
                          </span>
                        </>
                      )}
                    </div>

                    {mode === 'live' &&
                      entry.nextPoints !== null &&
                      entry.nextPoints !== undefined &&
                      entry.maxPoints !== null &&
                      entry.maxPoints !== undefined && (
                        <div className="flex flex-wrap items-center gap-x-2 text-compact tabular-nums text-[var(--text-muted)]">
                          <span>
                            {t('table.col.next')}:{' '}
                            <span className="font-semibold text-[var(--text-secondary)]">
                              {formatPoints(entry.nextPoints)}
                            </span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t('table.col.max')}:{' '}
                            <span className="font-semibold text-[var(--accent-court-ink)]">
                              {formatPoints(entry.maxPoints)}
                            </span>
                          </span>
                        </div>
                      )}

                    {(mode === 'live' || mode === 'world') && entry.previousWeekResult && (
                      <div className="flex flex-wrap items-center gap-x-1.5 text-compact tabular-nums text-[var(--text-muted)]">
                        <span>{t('table.lastWeekShort')}:</span>
                        <span
                          className={`font-semibold ${
                            entry.previousWeekResult.rankChange > 0
                              ? 'text-[var(--status-up)]'
                              : entry.previousWeekResult.rankChange < 0
                                ? 'text-[var(--status-down)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {entry.previousWeekResult.rankChange > 0
                            ? `+${entry.previousWeekResult.rankChange}`
                            : entry.previousWeekResult.rankChange}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            entry.previousWeekResult.pointsDelta > 0
                              ? 'font-semibold text-[var(--status-up)]'
                              : entry.previousWeekResult.pointsDelta < 0
                                ? 'font-semibold text-[var(--status-down)]'
                                : ''
                          }
                        >
                          {entry.previousWeekResult.pointsDelta > 0
                            ? `+${formatPoints(entry.previousWeekResult.pointsDelta)}`
                            : entry.previousWeekResult.pointsDelta < 0
                              ? formatPoints(entry.previousWeekResult.pointsDelta)
                              : `0 ${t('table.ptsUnit')}`}
                        </span>
                        {entry.previousWeekResult.tournamentName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="truncate max-w-[140px]"
                              title={entry.previousWeekResult.tournamentName}
                            >
                              {compactTournamentLabel(entry.previousWeekResult.tournamentName)}
                            </span>
                            {entry.previousWeekResult.roundLabel && (
                              <span className="font-semibold text-[var(--text-secondary)] shrink-0">
                                ({translateRoundLabel(entry.previousWeekResult.roundLabel)})
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Points & Quick Watchlist Star */}
                  <div className="shrink-0 flex items-center gap-1">
                    <div className="text-right tabular-nums">
                      {mode === 'race' ? (
                        <>
                          <div className="text-body font-bold text-[var(--text-primary)] leading-tight">
                            {formatPoints(entry.points)}
                          </div>
                          {entry.rankChange !== 0 && (
                            <div
                              className={`text-compact font-semibold leading-tight ${
                                entry.rankChange > 0
                                  ? 'text-[var(--status-up)]'
                                  : 'text-[var(--status-down)]'
                              }`}
                            >
                              {entry.rankChange > 0 ? `+${entry.rankChange}` : entry.rankChange}
                            </div>
                          )}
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
                          ? t('table.removeWatchlistAria', { name: entry.name })
                          : t('table.addWatchlistAria', { name: entry.name })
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
              {t('table.caption', {
                discipline: disciplineLabel,
                mode: modeDisplayName,
                start: rangeStart,
                end: rangeEnd,
                total: totalCount,
              })}
            </caption>
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-label font-semibold text-[var(--text-muted)]">
                <th scope="col" aria-sort={getAriaSort('rank')} className="py-3 pl-6 pr-3 w-24">
                  <button
                    type="button"
                    aria-description={t('table.sortableAria')}
                    onClick={() => onChangeSort('rank')}
                    className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                  >
                    <span>{mode === 'live' ? t('table.col.liveRank') : t('table.col.rank')}</span>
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
                      aria-description={t('table.sortableAria')}
                      onClick={() => onChangeSort('rankChange')}
                      className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                    >
                      <span>{mode === 'live' ? t('table.col.liveMove') : t('table.col.move')}</span>
                      {renderSortIcon('rankChange')}
                    </button>
                  ) : (
                    <span className="whitespace-nowrap">{t('table.col.finalsStatus')}</span>
                  )}
                </th>
                <th scope="col" aria-sort={getAriaSort('name')} className="py-3 px-3 min-w-[230px]">
                  <button
                    type="button"
                    aria-description={t('table.sortableAria')}
                    onClick={() => onChangeSort('name')}
                    className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                  >
                    <span>{t('table.col.playerOrPair')}</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th scope="col" aria-sort={getAriaSort('countryCode')} className="py-3 px-2.5 w-20">
                  <button
                    type="button"
                    aria-description={t('table.sortableAria')}
                    onClick={() => onChangeSort('countryCode')}
                    className="inline-flex items-center gap-1 min-h-[24px] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                  >
                    <span>{t('table.col.nation')}</span>
                    {renderSortIcon('countryCode')}
                  </button>
                </th>

                {mode === 'live' ? (
                  <>
                    <th scope="col" aria-sort={getAriaSort('points')} className="py-3 px-3 text-right min-w-[124px]">
                      <button
                        type="button"
                        aria-description={t('table.sortableAria')}
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>{t('table.col.livePoints')}</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      title={t('table.col.nextTitle')}
                      className="py-3 px-3 text-right w-28 whitespace-nowrap"
                    >
                      {t('table.col.next')}
                    </th>
                    <th
                      scope="col"
                      title={t('table.col.maxTitle')}
                      className="py-3 px-3 text-right w-28 whitespace-nowrap"
                    >
                      {t('table.col.max')}
                    </th>
                    <th
                      scope="col"
                      aria-sort={getAriaSort('earnedThisWeek')}
                      className="py-3 px-3 text-right w-28 hidden lg:table-cell"
                    >
                      <button
                        type="button"
                        aria-description={t('table.sortableAria')}
                        onClick={() => onChangeSort('earnedThisWeek')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>{t('table.col.thisWeek')}</span>
                        {renderSortIcon('earnedThisWeek')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      title={t('table.col.lastWeekTitle')}
                      className="py-3 px-2.5 text-right w-32 max-w-[136px] whitespace-nowrap"
                    >
                      {t('table.col.lastWeek')}
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-24 hidden xl:table-cell whitespace-nowrap">
                      {t('table.col.officialPts')}
                    </th>
                  </>
                ) : mode === 'world' ? (
                  <>
                    <th scope="col" aria-sort={getAriaSort('points')} className="py-3 px-3 text-right min-w-[145px]">
                      <button
                        type="button"
                        aria-description={t('table.sortableAria')}
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>{t('table.col.points')}</span>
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
                        aria-description={t('table.sortableAria')}
                        onClick={() => onChangeSort('pointsDelta')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>{t('table.col.ptsChange')}</span>
                        {renderSortIcon('pointsDelta')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      title={t('table.col.lastWeekTitle')}
                      className="py-3 px-2.5 text-right w-32 max-w-[136px] whitespace-nowrap"
                    >
                      {t('table.col.lastWeek')}
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden lg:table-cell whitespace-nowrap">
                      {t('table.col.gapToLeader')}
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" aria-sort={getAriaSort('points')} className="py-3 px-3 text-right min-w-[145px]">
                      <button
                        type="button"
                        aria-description={t('table.sortableAria')}
                        onClick={() => onChangeSort('points')}
                        className="inline-flex items-center justify-end gap-1 min-h-[24px] hover:text-[var(--text-primary)] ml-auto whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                      >
                        <span>{t('table.col.racePoints')}</span>
                        {renderSortIcon('points')}
                      </button>
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-24 hidden md:table-cell whitespace-nowrap">
                      {t('table.col.tournaments')}
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-28 hidden lg:table-cell whitespace-nowrap">
                      {t('table.col.gapToLeader')}
                    </th>
                  </>
                )}

                <th scope="col" className="py-3 pl-3 pr-6 text-right w-24 whitespace-nowrap">
                  {t('table.col.actions')}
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
                    <td className="py-3 px-2.5">
                      <div className="h-4 w-12 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="ml-auto h-4 w-20 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                    {mode === 'live' ? (
                      <>
                        <td className="py-3 px-3">
                          <div className="ml-auto h-4 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-3">
                          <div className="ml-auto h-4 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-3 hidden lg:table-cell">
                          <div className="ml-auto h-4 w-14 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-2.5 w-32">
                          <div className="ml-auto h-4 w-20 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-3 hidden xl:table-cell">
                          <div className="ml-auto h-4 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                      </>
                    ) : mode === 'world' ? (
                      <>
                        <td className="py-3 px-3 hidden md:table-cell">
                          <div className="ml-auto h-4 w-14 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-2.5 w-32">
                          <div className="ml-auto h-4 w-20 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-3 hidden lg:table-cell">
                          <div className="ml-auto h-4 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-3 px-3 hidden md:table-cell">
                          <div className="ml-auto h-4 w-14 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                        <td className="py-3 px-3 hidden lg:table-cell">
                          <div className="ml-auto h-4 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
                        </td>
                      </>
                    )}
                    <td className="py-3 pl-3 pr-6">
                      <div className="ml-auto h-4 w-12 rounded bg-[var(--surface-subtle)] animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={mode === 'live' ? 11 : mode === 'world' ? 9 : 8}
                    className="px-6 py-14 text-center"
                  >
                    <div className="max-w-lg mx-auto">
                      <p className="text-body font-semibold text-[var(--text-primary)]">
                        {isRaceAwaitingSeason
                          ? t('table.raceAwaitingTitle', { year: raceSeasonYear })
                          : t('table.emptyTitle')}
                      </p>
                      <p className="mt-1.5 text-label text-[var(--text-muted)] leading-relaxed">
                        {isRaceAwaitingSeason
                          ? t('table.raceAwaitingSubtitle', { year: raceSeasonYear })
                          : t('table.emptySubtitle')}
                      </p>
                      {isRaceAwaitingSeason ? (
                        <a
                          href={officialHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-label font-semibold text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)] hover:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150"
                        >
                          <span>{t('table.bwfOfficialRaceLink')}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      ) : hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={onClearFilters}
                          className="mt-4 px-4 py-2 text-label font-semibold text-[var(--accent-court-ink)] bg-[var(--accent-court-soft)] hover:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150"
                        >
                          {t('table.clearFilters')}
                        </button>
                      ) : null}
                    </div>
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
                              <span className="sr-only">{t('table.placesUpSr')}</span>
                            </span>
                          ) : entry.rankChange < 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-down)]">
                              <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{entry.rankChange}</span>
                              <span className="sr-only">{t('table.placesDownSr')}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                              <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>0</span>
                              <span className="sr-only">{t('table.unchangedSr')}</span>
                            </span>
                          )
                        ) : entry.qualified ? (
                          <span className="font-semibold text-[var(--status-up)]">
                            {entry.seed
                              ? t('table.qualifiedSeed', { seed: entry.seed })
                              : t('table.qualified')}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">{t('table.contender')}</span>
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
                                {t('table.careerHigh')}
                              </span>
                            )}
                          </div>
                          {mode === 'live' && entry.liveActivity && (
                            <div className="flex flex-wrap items-center gap-x-1.5 text-compact text-[var(--text-muted)]">
                              <span
                                className="truncate max-w-[210px]"
                                title={entry.liveActivity.tournamentName}
                              >
                                {compactTournamentLabel(entry.liveActivity.tournamentName)}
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
                                {translateRoundLabel(entry.liveActivity.roundLabel)}
                              </span>
                              {entry.liveActivity.expiringPoints > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums text-[var(--status-down)]">
                                    {t('table.defendingPts', {
                                      points: formatPoints(entry.liveActivity.expiringPoints),
                                    })}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </th>

                      {/* Nation */}
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <div
                          className="flex items-center gap-1.5 text-[var(--text-secondary)]"
                          title={getCountryName(entry.countryCode, entry.countryName)}
                        >
                          <CountryFlag
                            code={entry.countryCode}
                            name={entry.countryName}
                            size="md"
                          />
                          <span className="text-label font-semibold text-[var(--text-primary)]">
                            {entry.countryCode}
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

                          {/* Next: Live ranking points if player wins next match */}
                          <td className="py-3 px-3 text-right text-label tabular-nums whitespace-nowrap">
                            {entry.nextPoints !== null && entry.nextPoints !== undefined ? (
                              (() => {
                                const nextGain = entry.nextPoints - entry.points;
                                const nextRoundText = entry.liveActivity?.nextRoundLabel
                                  ? translateRoundLabel(entry.liveActivity.nextRoundLabel)
                                  : null;
                                return (
                                  <div
                                    className="flex flex-col items-end"
                                    title={
                                      nextRoundText
                                        ? t('table.nextRoundTooltip', { round: nextRoundText })
                                        : t('table.col.nextTitle')
                                    }
                                  >
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {formatPoints(entry.nextPoints)}
                                    </span>
                                    <span
                                      className={`text-compact ${
                                        nextGain > 0
                                          ? 'text-[var(--status-up)] font-medium'
                                          : 'text-[var(--text-muted)]'
                                      }`}
                                    >
                                      {nextGain > 0
                                        ? `+${formatPoints(nextGain)}`
                                        : nextRoundText ?? '+0'}
                                    </span>
                                  </div>
                                );
                              })()
                            ) : (
                              <span
                                className="text-[var(--text-muted)]"
                                aria-label={t('table.notApplicableAria')}
                              >
                                —
                              </span>
                            )}
                          </td>

                          {/* Max: Live ranking points if player wins the ongoing tournament */}
                          <td className="py-3 px-3 text-right text-label tabular-nums whitespace-nowrap">
                            {entry.maxPoints !== null && entry.maxPoints !== undefined ? (
                              (() => {
                                const maxGain = entry.maxPoints - entry.points;
                                return (
                                  <div
                                    className="flex flex-col items-end"
                                    title={t('table.winTitleTooltip')}
                                  >
                                    <span className="font-semibold text-[var(--accent-court-ink)]">
                                      {formatPoints(entry.maxPoints)}
                                    </span>
                                    <span
                                      className={`text-compact ${
                                        maxGain > 0
                                          ? 'text-[var(--status-up)] font-medium'
                                          : 'text-[var(--text-muted)]'
                                      }`}
                                    >
                                      {maxGain > 0 ? `+${formatPoints(maxGain)}` : '+0'}
                                    </span>
                                  </div>
                                );
                              })()
                            ) : (
                              <span
                                className="text-[var(--text-muted)]"
                                aria-label={t('table.notApplicableAria')}
                              >
                                —
                              </span>
                            )}
                          </td>

                          {/* Points Earned This Week + Net Projected Change */}
                          <td className="py-3 px-3 text-right text-label tabular-nums hidden lg:table-cell whitespace-nowrap">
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
                                    ? t('table.netPlus', { points: formatPoints(entry.projectedDelta ?? 0) })
                                    : (entry.projectedDelta ?? 0) < 0
                                      ? t('table.netMinus', { points: formatPoints(entry.projectedDelta ?? 0) })
                                      : t('table.outsideTop10')}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[var(--text-muted)]">-</span>
                            )}
                          </td>

                          {/* Previous Week Completed Tournament & Official Rank/Points Changes */}
                          <td className="py-2.5 px-2.5 text-right w-32 max-w-[136px] overflow-hidden">
                            {renderPreviousWeekCell(entry.previousWeekResult)}
                          </td>

                          {/* Official Tuesday Baseline Points */}
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-muted)] hidden xl:table-cell whitespace-nowrap">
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

                          {/* Previous Week Completed Tournament & Official Rank/Points Changes */}
                          <td className="py-2.5 px-2.5 text-right w-32 max-w-[136px] overflow-hidden">
                            {renderPreviousWeekCell(entry.previousWeekResult)}
                          </td>

                          {/* Gap to #1 */}
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-muted)] hidden lg:table-cell">
                            {gapToLeader === 0 ? '-' : `-${formatPoints(gapToLeader)}`}
                          </td>
                        </>
                      ) : (
                        <>
                          {/* Official Race Points + Relative Bar */}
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
                                      : entry.qualified
                                        ? 'bg-[var(--accent-court)]'
                                        : 'bg-[var(--border-strong)]'
                                  }`}
                                  style={{ width: `${pointShare}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          {/* Tournaments Played in 2027 Race */}
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-secondary)] hidden md:table-cell">
                            {typeof entry.tournamentsCount === 'number' ? entry.tournamentsCount : '-'}
                          </td>
                          {/* Gap to #1 */}
                          <td className="py-3 px-3 text-right text-label tabular-nums text-[var(--text-muted)] hidden lg:table-cell">
                            {gapToLeader === 0 ? '-' : `-${formatPoints(gapToLeader)}`}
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
                                ? t('table.removeWatchlistAria', { name: entry.name })
                                : t('table.addWatchlistAria', { name: entry.name })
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
                                ? t('table.removeCompareAria', { name: entry.name })
                                : t('table.addCompareAria', { name: entry.name })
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
                  aria-label={t('table.paginationAria')}
                  className="flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => handlePageSelect(page - 1)}
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-primary)] active:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>{t('table.prev')}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-label text-[var(--text-muted)]">
                      {t('table.page')} <strong className="text-[var(--text-primary)]">{page}</strong> / {totalPages}
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => onChangePageSize(Number(e.target.value))}
                      aria-label={t('table.rowsPerPageAria')}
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
                    <span>{t('table.next')}</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </nav>
              )}

              <div className="flex items-center justify-between gap-2 text-compact text-[var(--text-muted)] tabular-nums">
                <span>
                  {t('table.mobileRange', {
                    start: formatPoints(rangeStart),
                    end: formatPoints(rangeEnd),
                    total: formatPoints(totalCount),
                  })}
                </span>
                <span className="truncate">{localizedWeekLabel}</span>
              </div>
            </div>
          ) : (
            <>
              {/* Row 1: Range summary + Pagination controls + Page jump */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-label text-[var(--text-muted)] tabular-nums">
                  {t('table.showingPrefix')}{' '}
                  <strong className="text-[var(--text-primary)]">
                    {t('table.showingRange', {
                      start: formatPoints(rangeStart),
                      end: formatPoints(rangeEnd),
                    })}
                  </strong>{' '}
                  {t('table.showingOf')}{' '}
                  <strong className="text-[var(--text-primary)]">{formatPoints(totalCount)}</strong>
                  {searchScopeCount
                    ? t('table.matchesScope', { scope: searchScopeCount })
                    : t('table.rankedEntries')}
                </div>

                {totalPages > 1 && (
                  <nav
                    aria-label={t('table.paginationAria')}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => handlePageSelect(1)}
                      aria-label={t('table.firstPageAria')}
                      className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => handlePageSelect(page - 1)}
                      aria-label={t('table.prevPageAria')}
                      className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{t('table.prev')}</span>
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
                      aria-label={t('table.nextPageAria')}
                      className="inline-flex items-center justify-center h-9 px-2.5 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-label font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <span className="hidden sm:inline">{t('table.next')}</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages || loading}
                      onClick={() => handlePageSelect(totalPages)}
                      aria-label={t('table.lastPageAria')}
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
                        {t('table.page')}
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
                <span className="tabular-nums">{localizedWeekLabel}</span>
                <a
                  href={officialHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent-court)] transition-colors duration-150"
                >
                  <span>
                    {mode === 'race' ? t('table.bwfOfficialRaceLink') : t('table.bwfOfficialLink')}
                  </span>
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
