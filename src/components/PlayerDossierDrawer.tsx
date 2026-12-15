import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Minus,
  Scale,
  Star,
  X,
} from 'lucide-react';
import type {
  DisciplineCode,
  PlayerProfileResponse,
  RankedEntry,
} from '../types/rankings';
import {
  formatPoints,
  safeExternalHref,
} from '../utils/countries';
import { useI18n } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';
import {
  apiFetch,
  isCapacitorNativeContext,
  isChromeExtensionContext,
} from '../utils/apiFetch';
import {
  fetchExtranetRankingBreakdown,
  fetchExtranetRankingsPage,
  getCachedExtranetOfficialPoints,
  getCachedExtranetPlayerData,
} from '../../bwfExtranet';

interface PlayerDossierDrawerProps {
  entry: RankedEntry | null;
  discipline: DisciplineCode;
  allEntries: RankedEntry[];
  isWatched: boolean;
  isMobile?: boolean;
  onClose: () => void;
  onToggleWatchlist: (entry: RankedEntry) => void;
  onCompareWithPlayer: (entry: RankedEntry) => void;
  onSelectRival: (entry: RankedEntry) => void;
  onBreakdownSynced?: () => void;
}

export function PlayerDossierDrawer({
  entry,
  discipline,
  allEntries,
  isWatched,
  isMobile = false,
  onClose,
  onToggleWatchlist,
  onCompareWithPlayer,
  onSelectRival,
  onBreakdownSynced,
}: PlayerDossierDrawerProps) {
  const {
    t,
    getDisciplineLabel,
    getCountryName,
    formatPeakDate,
    translateRoundLabel,
    translateBreakdownNote,
  } = useI18n();
  const [profile, setProfile] = useState<PlayerProfileResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOutsideTop10, setShowOutsideTop10] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const onBreakdownSyncedRef = useRef(onBreakdownSynced);
  onBreakdownSyncedRef.current = onBreakdownSynced;

  const entryRef = useRef(entry);
  entryRef.current = entry;

  const entryId = entry?.id ?? null;
  const entryName = entry?.name ?? null;
  const isOpen = Boolean(entry);

  // Sync native <dialog> top-layer modal open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback light-dismiss for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const panel = panelRef.current;
      if (!panel) return false;
      const r = panel.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isOpen]);

  useEffect(() => {
    const currentEntry = entryRef.current;
    if (!entryId || !entryName || !currentEntry) {
      setProfile(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setProfile(null);
    setShowOutsideTop10(false);

    void (async () => {
      try {
        let extranetBreakdown: {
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
        } | null = null;

        let extranetRowOfficialPoints = 0;

        if (!isCapacitorNativeContext() && !isChromeExtensionContext()) {
          const bdController = new AbortController();
          const onOuterAbort = () => bdController.abort();
          controller.signal.addEventListener('abort', onOuterAbort, { once: true });
          const bdTimeout = window.setTimeout(() => bdController.abort(), 12000);
          try {
            let rawPlayerData = getCachedExtranetPlayerData(
              discipline,
              entryName,
              currentEntry.countryCode,
            );
            if (!rawPlayerData) {
              await fetchExtranetRankingsPage(discipline, {
                page: 1,
                pageKey: 10,
                searchKey: entryName,
                signal: bdController.signal,
              });
              rawPlayerData = getCachedExtranetPlayerData(
                discipline,
                entryName,
                currentEntry.countryCode,
              );
            }
            extranetRowOfficialPoints = getCachedExtranetOfficialPoints(
              discipline,
              entryName,
              currentEntry.countryCode,
            );
            if (rawPlayerData && !bdController.signal.aborted) {
              const bd = await fetchExtranetRankingBreakdown(discipline, rawPlayerData, {
                name: entryName,
                officialPoints:
                  extranetRowOfficialPoints > 0
                    ? extranetRowOfficialPoints
                    : (currentEntry.officialPoints ?? currentEntry.points),
                tournamentsCount: currentEntry.tournamentsCount ?? null,
                signal: bdController.signal,
              });
              if (bd && bd.tournaments.length > 0) {
                extranetBreakdown = {
                  officialPoints: bd.officialPoints,
                  tournamentsCount: bd.tournamentsCount,
                  tournaments: bd.tournaments,
                };
              }
            }
          } catch {
            // Fall back cleanly to server profile resolution
          } finally {
            window.clearTimeout(bdTimeout);
            controller.signal.removeEventListener('abort', onOuterAbort);
          }
        }

        if (controller.signal.aborted) return;

        const resolvedOfficialPoints =
          extranetBreakdown && extranetBreakdown.officialPoints > 0
            ? extranetBreakdown.officialPoints
            : extranetRowOfficialPoints > 0
              ? extranetRowOfficialPoints
              : (currentEntry.officialPoints ?? currentEntry.points);

        const res = await apiFetch('/api/player-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            name: entryName,
            discipline,
            countryCode: currentEntry.countryCode,
            countryName: currentEntry.countryName,
            officialPoints: resolvedOfficialPoints,
            points:
              extranetBreakdown && extranetBreakdown.officialPoints > 0
                ? extranetBreakdown.officialPoints
                : extranetRowOfficialPoints > 0
                  ? extranetRowOfficialPoints
                  : currentEntry.points,
            ...(extranetBreakdown ? { extranetBreakdown } : {}),
          }),
        });
        const rawText = await res.text();
        let data: (PlayerProfileResponse & { error?: string }) | null = null;
        try {
          data = rawText
            ? (JSON.parse(rawText) as PlayerProfileResponse & { error?: string })
            : null;
        } catch {
          data = null;
        }
        if (!res.ok || !data) {
          throw new Error(
            data?.error || t('dossier.loadHttpError', { status: res.status }),
          );
        }
        if (controller.signal.aborted) return;
        setProfile(data);
        if (
          extranetBreakdown &&
          data.liveBreakdown &&
          (data.liveBreakdown.livePoints !== currentEntry.points ||
            data.liveBreakdown.officialPoints !==
              (currentEntry.officialPoints ?? currentEntry.points))
        ) {
          onBreakdownSyncedRef.current?.();
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : t('dossier.loadError'),
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [entryId, entryName, discipline, retryNonce]);

  const disciplineLabel = getDisciplineLabel(discipline);

  const leader = allEntries[0] ?? null;
  const rankAbove = entry ? allEntries.find((e) => e.rank === entry.rank - 1) ?? null : null;
  const displayPoints =
    profile?.liveBreakdown && profile.liveBreakdown.livePoints > 0
      ? profile.liveBreakdown.livePoints
      : (entry?.points ?? 0);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dossier-player-name"
      onClose={() => {
        if (entryRef.current) onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={`court-dialog fixed inset-0 h-dvh w-full m-0 ${
        isMobile ? 'items-end justify-center pt-safe' : 'items-stretch justify-end'
      }`}
    >
      {entry && (
        <div
          ref={panelRef}
          className={`relative w-full bg-[var(--surface-panel)] text-[var(--text-primary)] overflow-y-auto flex flex-col pb-safe ${
            isMobile
              ? 'max-h-[92dvh] rounded-t-2xl border-t border-[var(--border-subtle)] shadow-2xl'
              : 'max-w-xl h-full border-l border-[var(--border-subtle)] pt-safe'
          }`}
        >
          {/* Drawer Header */}
          <div
            className={`sticky top-0 z-10 bg-[var(--surface-panel)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] ${
              isMobile ? 'px-4 pt-2 pb-3.5' : 'px-6 py-5'
            }`}
          >
            {isMobile && (
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-2.5"
              />
            )}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1
                  id="dossier-player-name"
                  className={`font-display font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight ${
                    isMobile ? 'text-2xl' : 'text-3xl'
                  }`}
                >
                  {entry.name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label text-[var(--text-muted)]">
                  <span className="tabular-nums text-[var(--accent-court-ink)] font-semibold">
                    {t('dossier.rank', { rank: entry.rank })}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{disciplineLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 min-w-0 text-[var(--text-secondary)]">
                    <CountryFlag
                      code={entry.countryCode}
                      name={entry.countryName}
                      size="sm"
                    />
                    <span className="truncate">
                      {getCountryName(entry.countryCode, entry.countryName)}
                    </span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={t('dossier.closeAria')}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body (clean hairline-divided sections — zero nested card cages) */}
          <div className="flex-1 divide-y divide-[var(--border-subtle)]">
            {/* Action Row & Key Metrics Band */}
            <div className={`${isMobile ? 'p-4' : 'px-6 py-5'} space-y-5`}>
              <div className={`${isMobile ? 'grid grid-cols-2 gap-2.5' : 'flex flex-wrap items-center gap-2.5'}`}>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(entry)}
                  className={`inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 text-label font-semibold rounded-lg border transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
                    isWatched
                      ? 'bg-[var(--accent-gold-soft)] border-[var(--accent-gold)]/40 text-[var(--accent-gold)]'
                      : 'bg-[var(--surface-panel)] border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Star
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                    fill={isWatched ? 'currentColor' : 'none'}
                  />
                  <span>{isWatched ? t('dossier.inWatchlist') : t('dossier.addWatchlist')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onCompareWithPlayer(entry)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] rounded-lg transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{isMobile ? t('dossier.headToHead') : t('dossier.compareHeadToHead')}</span>
                </button>
              </div>

              {/* Flat 3-Column Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 border-y border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 divide-y sm:divide-y-0 divide-x divide-[var(--border-subtle)] -mx-4 sm:-mx-6">
                <div className="px-4 sm:px-6 py-3.5">
                  <p className="text-label text-[var(--text-muted)]">{t('dossier.rankingPoints')}</p>
                  <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)]">
                    {displayPoints > 0 ? formatPoints(displayPoints) : '-'}
                  </p>
                </div>
                <div className="px-4 sm:px-6 py-3.5">
                  <p className="text-label text-[var(--text-muted)]">{t('dossier.weeklyMove')}</p>
                  <p className="mt-1 text-heading font-bold tabular-nums">
                    {entry.rankChange > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[var(--status-up)]">
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />+{entry.rankChange}
                      </span>
                    ) : entry.rankChange < 0 ? (
                      <span className="inline-flex items-center gap-1 text-[var(--status-down)]">
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        {entry.rankChange}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        <Minus className="h-4 w-4" aria-hidden="true" />0
                      </span>
                    )}
                  </p>
                </div>
                <div className="px-4 sm:px-6 py-3.5 col-span-2 sm:col-span-1 border-t sm:border-t-0">
                  <p className="text-label text-[var(--text-muted)]">{t('dossier.careerPeak')}</p>
                  <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)]">
                    {entry.peakRank ? `#${entry.peakRank}` : '-'}
                  </p>
                  {entry.peakDate && (
                    <p className="text-compact text-[var(--text-muted)] tabular-nums">
                      {formatPeakDate(entry.peakDate)}
                    </p>
                  )}
                </div>
              </div>

              {/* Ranking Gap Context */}
              {displayPoints > 0 && (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-label text-[var(--text-secondary)]">
                  <div>
                    <span className="text-[var(--text-muted)]">{t('dossier.gapTo1')}</span>
                    <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                      {leader && leader.rank !== entry.rank && leader.points > 0
                        ? t('dossier.gapPts', {
                            points: formatPoints(Math.max(0, leader.points - displayPoints)),
                          })
                        : t('dossier.currentLeader')}
                    </span>
                  </div>
                  {rankAbove && rankAbove.points > 0 && (
                    <div>
                      <span className="text-[var(--text-muted)]">
                        {t('dossier.nextSpot', { rank: rankAbove.rank })}
                      </span>
                      <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                        {t('dossier.ptsBehind', {
                          points: formatPoints(Math.max(0, rankAbove.points - displayPoints)),
                          name: rankAbove.name,
                        })}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Live Points Breakdown (Best 10 of 52 Weeks) */}
            {(loading || (profile?.liveBreakdown && profile.liveBreakdown.items.length > 0)) && (
              <section aria-label={t('dossier.liveBreakdownAria')} className={`${isMobile ? 'p-4' : 'px-6 py-5'} space-y-3`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-body font-bold text-[var(--text-primary)]">
                    {t('dossier.liveBreakdownTitle')}
                  </h2>
                  {profile?.liveBreakdown && (
                    <span className="text-label text-[var(--text-muted)] tabular-nums shrink-0">
                      {t('dossier.bestOf52', { slots: profile.liveBreakdown.countedSlots })}
                      {profile.liveBreakdown.tournamentsCount
                        ? t('dossier.playedCount', { count: profile.liveBreakdown.tournamentsCount })
                        : ''}
                    </span>
                  )}
                </div>

                {loading && (
                  <div className="space-y-2.5">
                    <div className="h-10 w-full rounded bg-[var(--surface-subtle)] animate-pulse" />
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-10 w-full rounded bg-[var(--surface-subtle)] animate-pulse" />
                    ))}
                  </div>
                )}

                {profile?.liveBreakdown && profile.liveBreakdown.items.length > 0 && !loading && (() => {
                  const bd = profile.liveBreakdown;
                  const countedItems = bd.items.filter(
                    (i) => i.status === 'counted' || i.status === 'live-in',
                  );
                  const droppedItems = bd.items.filter(
                    (i) => i.status === 'expiring' || i.status === 'replaced',
                  );
                  const outsideItems = bd.items.filter((i) => i.status === 'outside-top10');

                  return (
                    <div className="-mx-4 sm:-mx-6 border-t border-[var(--border-subtle)]">
                      {/* Official -> Live Delta -> Live Total formula strip */}
                      <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                        <div className="px-4 sm:px-6 py-2.5">
                          <p className="text-compact text-[var(--text-muted)]">{t('dossier.official')}</p>
                          <p className="text-body font-semibold tabular-nums text-[var(--text-secondary)]">
                            {formatPoints(bd.officialPoints)}
                          </p>
                        </div>
                        <div className="px-4 sm:px-6 py-2.5">
                          <p className="text-compact text-[var(--text-muted)]">{t('dossier.thisWeek')}</p>
                          <p
                            className={`text-body font-semibold tabular-nums ${
                              bd.projectedDelta > 0
                                ? 'text-[var(--status-up)]'
                                : bd.projectedDelta < 0
                                  ? 'text-[var(--status-down)]'
                                  : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {bd.projectedDelta > 0
                              ? `+${formatPoints(bd.projectedDelta)}`
                              : bd.projectedDelta < 0
                                ? formatPoints(bd.projectedDelta)
                                : '0'}
                          </p>
                        </div>
                        <div className="px-4 sm:px-6 py-2.5">
                          <p className="text-compact text-[var(--text-muted)]">{t('dossier.liveTotal')}</p>
                          <p className="text-body font-bold tabular-nums text-[var(--accent-court-ink)]">
                            {formatPoints(bd.livePoints)}
                          </p>
                        </div>
                      </div>

                      {bd.nextPoints !== null &&
                        bd.nextPoints !== undefined &&
                        bd.maxPoints !== null &&
                        bd.maxPoints !== undefined && (
                          <div className="grid grid-cols-2 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--surface-panel)]">
                            <div className="px-4 sm:px-6 py-2">
                              <p className="text-compact text-[var(--text-muted)]">
                                {bd.nextRoundLabel
                                  ? t('dossier.nextWin', {
                                      round: translateRoundLabel(bd.nextRoundLabel),
                                    })
                                  : t('dossier.nextWinGeneric')}
                              </p>
                              <p className="text-body font-semibold tabular-nums text-[var(--text-primary)]">
                                {formatPoints(bd.nextPoints)}
                                {bd.nextPoints > bd.livePoints && (
                                  <span className="ml-1.5 text-compact font-medium text-[var(--status-up)]">
                                    +{formatPoints(bd.nextPoints - bd.livePoints)}
                                  </span>
                                )}
                              </p>
                            </div>
                            <div className="px-4 sm:px-6 py-2">
                              <p className="text-compact text-[var(--text-muted)]">
                                {t('dossier.maxTitle')}
                              </p>
                              <p className="text-body font-semibold tabular-nums text-[var(--accent-court-ink)]">
                                {formatPoints(bd.maxPoints)}
                                {bd.maxPoints > bd.livePoints && (
                                  <span className="ml-1.5 text-compact font-medium text-[var(--status-up)]">
                                    +{formatPoints(bd.maxPoints - bd.livePoints)}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        )}

                      {/* Active Counted Tournaments */}
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {countedItems.map((item, idx) => {
                          const isLiveIn = item.status === 'live-in';
                          const itemHref = !item.isEstimated ? safeExternalHref(item.url) : null;
                          return (
                            <div
                              key={`counted-${item.tournament}-${idx}`}
                              className={`px-4 sm:px-6 py-2.5 flex items-start justify-between gap-3 text-body ${
                                isLiveIn ? 'bg-[var(--status-up-soft)]' : ''
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span className="tabular-nums text-compact text-[var(--text-muted)] w-5 pt-0.5 shrink-0">
                                  {item.isEstimated ? '·' : `#${idx + 1}`}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {itemHref ? (
                                      <a
                                        href={itemHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-court)] truncate transition-colors duration-150"
                                      >
                                        {item.tournament}
                                      </a>
                                    ) : (
                                      <span
                                        className={`truncate ${
                                          item.isEstimated
                                            ? 'font-medium text-[var(--text-secondary)] italic'
                                            : 'font-semibold text-[var(--text-primary)]'
                                        }`}
                                      >
                                        {item.tournament}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-compact text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5">
                                    <span>{item.level}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{translateRoundLabel(item.round)}</span>
                                    {item.date && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="tabular-nums">
                                          {formatPeakDate(item.date)}
                                        </span>
                                      </>
                                    )}
                                  </p>
                                  {item.note && (
                                    <p
                                      className={`text-compact mt-0.5 ${
                                        isLiveIn
                                          ? 'text-[var(--status-up)] font-semibold'
                                          : 'text-[var(--text-muted)]'
                                      }`}
                                    >
                                      {translateBreakdownNote(item.note)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`text-label font-semibold tabular-nums whitespace-nowrap pt-0.5 shrink-0 ${
                                  isLiveIn
                                    ? 'text-[var(--status-up)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {formatPoints(item.points)}
                              </span>
                            </div>
                          );
                        })}

                        {bd.reconciliationDelta !== 0 && (
                          <div className="px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-compact bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                            <span className="pl-7">{t('dossier.reconciliationNote')}</span>
                            <span className="font-semibold tabular-nums">
                              {bd.reconciliationDelta > 0
                                ? `+${formatPoints(bd.reconciliationDelta)}`
                                : formatPoints(bd.reconciliationDelta)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Dropped / Expiring This Week */}
                      {droppedItems.length > 0 && (
                        <div className="border-t border-[var(--border-subtle)] bg-[var(--status-down-soft)] divide-y divide-[var(--border-subtle)]">
                          <div className="px-4 sm:px-6 py-2 text-label font-semibold text-[var(--status-down)]">
                            {t('dossier.removedFromTop10')}
                          </div>
                          {droppedItems.map((item, idx) => (
                            <div
                              key={`dropped-${item.tournament}-${idx}`}
                              className="px-4 sm:px-6 py-2.5 flex items-start justify-between gap-3 text-body"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span className="text-label text-[var(--status-down)] w-5 pt-0.5 shrink-0">
                                  -
                                </span>
                                <div className="min-w-0">
                                  <p className="font-medium text-[var(--text-secondary)] line-through truncate">
                                    {item.tournament}
                                  </p>
                                  <p className="text-compact text-[var(--text-muted)]">
                                    {item.level} · {translateRoundLabel(item.round)}
                                    {item.date ? ` · ${formatPeakDate(item.date)}` : ''}
                                  </p>
                                  {item.note && (
                                    <p className="text-compact text-[var(--status-down)] font-medium mt-0.5">
                                      {translateBreakdownNote(item.note)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="text-label font-semibold tabular-nums text-[var(--status-down)] line-through whitespace-nowrap pt-0.5 shrink-0">
                                -{formatPoints(item.points)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Live Total Footer Row */}
                      <div className="px-4 sm:px-6 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3">
                        <span className="text-label font-semibold text-[var(--text-secondary)]">
                          {t('dossier.liveProjectedTotal')}
                        </span>
                        <span className="text-body font-bold tabular-nums text-[var(--text-primary)]">
                          {t('dossier.ptsValue', { points: formatPoints(bd.livePoints) })}
                        </span>
                      </div>

                      {/* Collapsible Outside-Top-10 Tournaments */}
                      {outsideItems.length > 0 && (
                        <div className="border-t border-[var(--border-subtle)]">
                          <button
                            type="button"
                            aria-expanded={showOutsideTop10}
                            onClick={() => setShowOutsideTop10((prev) => !prev)}
                            className="w-full px-4 sm:px-6 py-2.5 text-label font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-court-ink)] hover:bg-[var(--surface-hover)] flex items-center justify-between transition-colors duration-150"
                          >
                            <span>
                              {t(showOutsideTop10 ? 'dossier.hideOutside' : 'dossier.showOutside', {
                                count: outsideItems.length,
                                unit:
                                  outsideItems.length === 1
                                    ? t('dossier.tournamentSingular')
                                    : t('dossier.tournamentPlural'),
                              })}
                            </span>
                            {showOutsideTop10 ? (
                              <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                            )}
                          </button>

                          {showOutsideTop10 && (
                            <div className="border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] bg-[var(--surface-subtle)]/50">
                              {outsideItems.map((item, idx) => (
                                <div
                                  key={`out-${item.tournament}-${idx}`}
                                  className="px-4 sm:px-6 py-2 flex items-start justify-between gap-3 text-label"
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="tabular-nums text-compact text-[var(--text-muted)] w-5 pt-0.5 shrink-0">
                                      #{countedItems.length + idx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-medium text-[var(--text-secondary)] truncate">
                                        {item.tournament}
                                      </p>
                                      <p className="text-compact text-[var(--text-muted)]">
                                        {item.level} · {translateRoundLabel(item.round)}
                                        {item.date ? ` · ${formatPeakDate(item.date)}` : ''}
                                      </p>
                                      {item.note && (
                                        <p className="text-compact text-[var(--text-muted)] mt-0.5">
                                          {translateBreakdownNote(item.note)}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <span className="text-label tabular-nums text-[var(--text-muted)] whitespace-nowrap pt-0.5 shrink-0">
                                    {formatPoints(item.points)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {profile?.liveBreakdown?.note && !loading && (
                  <p className="text-compact text-[var(--text-muted)] leading-relaxed">
                    {translateBreakdownNote(profile.liveBreakdown.note)}
                  </p>
                )}
              </section>
            )}

            {/* Live Grounded Bio & Tour Results */}
            <section aria-label={t('dossier.profileSectionAria')} className={`${isMobile ? 'p-4' : 'px-6 py-5'} space-y-5`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-body font-bold text-[var(--text-primary)]">
                  {t('dossier.profileTitle')}
                </h2>
                {profile?.careerHighRank && (
                  <span className="text-label text-[var(--text-muted)] shrink-0">
                    {t('dossier.peakLabel')}{' '}
                    <strong className="text-[var(--text-primary)]">{profile.careerHighRank}</strong>
                  </span>
                )}
              </div>

              {loading && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="h-4 w-full rounded bg-[var(--surface-subtle)] animate-pulse" />
                    <div className="h-4 w-5/6 rounded bg-[var(--surface-subtle)] animate-pulse" />
                  </div>
                  <div className="space-y-2 pt-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-12 w-full rounded bg-[var(--surface-subtle)] animate-pulse" />
                    ))}
                  </div>
                </div>
              )}

              {error && !loading && (
                <div className="p-4 rounded-lg border border-[var(--status-down)]/30 bg-[var(--status-down-soft)] flex items-start justify-between gap-3 text-body text-[var(--text-primary)]">
                  <div className="flex items-start gap-3 min-w-0">
                    <AlertCircle className="h-4 w-4 text-[var(--status-down)] shrink-0 mt-1" aria-hidden="true" />
                    <p>{error}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="px-3 py-1 text-label font-semibold text-[var(--accent-court-ink)] hover:bg-[var(--accent-court-soft)] rounded-md transition-colors duration-150 shrink-0"
                  >
                    {t('dossier.retry')}
                  </button>
                </div>
              )}

              {profile && !loading && (
                <div className="space-y-6">
                  <div className="space-y-4 text-body text-[var(--text-secondary)] leading-relaxed max-w-[65ch]">
                    {profile.partnerProfiles && profile.partnerProfiles.length >= 2 ? (
                      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                        {profile.partnerProfiles.map((partner) => {
                          const partnerWikiHref = safeExternalHref(partner.wikiUrl);
                          return (
                            <div key={partner.name} className="py-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="font-semibold text-[var(--text-primary)] text-body">
                                  {partner.name}
                                </h3>
                                {partnerWikiHref && (
                                  <a
                                    href={partnerWikiHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-label font-medium text-[var(--text-muted)] hover:text-[var(--accent-court)] transition-colors duration-150 shrink-0"
                                  >
                                    <span>{t('dossier.bio')}</span>
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                              <p className="text-body text-[var(--text-secondary)] leading-relaxed">
                                {partner.summary}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p>{profile.summary}</p>
                    )}

                    {profile.tourSummary && (
                      <p>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {t('dossier.tourSummary')}
                        </span>
                        {profile.tourSummary}
                      </p>
                    )}
                    {profile.playingStyle && (
                      <p>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {t('dossier.playingStyle')}
                        </span>
                        {profile.playingStyle}
                      </p>
                    )}
                  </div>

                  {/* Recent 2026 Tournaments (Flat hairline rows, no nested box) */}
                  {profile.recentTournaments.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-label font-semibold text-[var(--text-muted)]">
                        {t('dossier.recentFinishes')}
                      </h3>
                      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                        {profile.recentTournaments.map((item, idx) => (
                          <div
                            key={`${item.tournament}-${idx}`}
                            className="py-2.5 flex items-center justify-between gap-4 text-body"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--text-primary)] truncate">
                                {item.tournament}
                              </p>
                              <p className="text-compact text-[var(--text-muted)]">
                                {item.level}
                                {item.date ? ` · ${item.date}` : ''}
                              </p>
                            </div>
                            <span
                              className={`text-label font-semibold whitespace-nowrap shrink-0 ${
                                item.result.toLowerCase().includes('win')
                                  ? 'text-[var(--status-up)]'
                                  : item.result.toLowerCase().includes('runner')
                                    ? 'text-[var(--accent-court-ink)]'
                                    : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {translateRoundLabel(item.result)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Nearby Ranked Rivals */}
                  {profile.keyRivals.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-label font-semibold text-[var(--text-muted)]">
                        {t('dossier.closestRivals')}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-body">
                        {profile.keyRivals.map((rivalName) => {
                          const matched = allEntries.find(
                            (e) => e.name.toLowerCase() === rivalName.toLowerCase(),
                          );
                          return matched ? (
                            <button
                              key={rivalName}
                              type="button"
                              onClick={() => onSelectRival(matched)}
                              className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-court)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                            >
                              {matched.name} (#{matched.rank})
                            </button>
                          ) : (
                            <span key={rivalName} className="text-[var(--text-secondary)]">
                              {rivalName}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Verified Sources */}
                  {profile.sources.length > 0 && (
                    <div className="pt-4 border-t border-[var(--border-subtle)] space-y-1.5">
                      <p className="text-compact text-[var(--text-muted)]">{t('dossier.verifiedSources')}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                        {profile.sources.map((source) => {
                          const href = safeExternalHref(source.uri);
                          if (!href) return null;
                          return (
                            <a
                              key={source.uri}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-label text-[var(--text-secondary)] hover:text-[var(--accent-court)] transition-colors duration-150"
                            >
                              <span className="max-w-[220px] truncate">{source.title}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </dialog>
  );
}
