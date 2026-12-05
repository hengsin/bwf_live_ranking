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
import { DISCIPLINES } from '../types/rankings';
import type {
  DisciplineCode,
  PlayerProfileResponse,
  RankedEntry,
} from '../types/rankings';
import {
  formatPeakDate,
  formatPoints,
  getCountryDisplayName,
} from '../utils/countries';
import { CountryFlag } from './CountryFlag';
import {
  apiFetch,
  isCapacitorNativeContext,
  isChromeExtensionContext,
} from '../utils/apiFetch';
import {
  fetchExtranetRankingBreakdown,
  fetchExtranetRankingsPage,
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
  const [profile, setProfile] = useState<PlayerProfileResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOutsideTop10, setShowOutsideTop10] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const onBreakdownSyncedRef = useRef(onBreakdownSynced);
  onBreakdownSyncedRef.current = onBreakdownSynced;

  const entryRef = useRef(entry);
  entryRef.current = entry;

  const entryId = entry?.id ?? null;
  const entryName = entry?.name ?? null;

  useEffect(() => {
    if (!entryId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [entryId, onClose]);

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

        if (!isCapacitorNativeContext() && !isChromeExtensionContext()) {
          const bdController = new AbortController();
          const onOuterAbort = () => bdController.abort();
          controller.signal.addEventListener('abort', onOuterAbort, { once: true });
          const bdTimeout = window.setTimeout(() => bdController.abort(), 6000);
          try {
            let rawPlayerData = getCachedExtranetPlayerData(discipline, entryName);
            if (!rawPlayerData) {
              await fetchExtranetRankingsPage(discipline, {
                page: 1,
                pageKey: 10,
                searchKey: entryName,
                signal: bdController.signal,
              });
              rawPlayerData = getCachedExtranetPlayerData(discipline, entryName);
            }
            if (rawPlayerData && !bdController.signal.aborted) {
              const bd = await fetchExtranetRankingBreakdown(discipline, rawPlayerData, {
                name: entryName,
                officialPoints: currentEntry.officialPoints ?? currentEntry.points,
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

        const res = await apiFetch('/api/player-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            name: entryName,
            discipline,
            countryCode: currentEntry.countryCode,
            countryName: currentEntry.countryName,
            officialPoints: currentEntry.officialPoints ?? currentEntry.points,
            points: currentEntry.points,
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
            data?.error || `Failed to load live player dossier (HTTP ${res.status}).`,
          );
        }
        if (controller.signal.aborted) return;
        setProfile(data);
        if (
          extranetBreakdown &&
          data.liveBreakdown &&
          data.liveBreakdown.livePoints !== currentEntry.points
        ) {
          onBreakdownSyncedRef.current?.();
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load player tournament form.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [entryId, entryName, discipline, retryNonce]);

  if (!entry) return null;

  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === discipline) ?? DISCIPLINES[0];

  const leader = allEntries[0] ?? null;
  const rankAbove = allEntries.find((e) => e.rank === entry.rank - 1) ?? null;

  return (
    <div
      className={`fixed inset-0 z-50 flex ${
        isMobile ? 'items-end justify-center pt-safe' : 'justify-end'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-player-name"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <aside
        className={`relative z-10 w-full bg-white dark:bg-[#111522] overflow-y-auto flex flex-col pb-safe ${
          isMobile
            ? 'max-h-[92dvh] rounded-t-2xl border-t border-slate-200 dark:border-[#222a3f] shadow-2xl'
            : 'max-w-xl h-full border-l border-slate-200 dark:border-[#222a3f] pt-safe'
        }`}
      >
        {/* Drawer Header */}
        <div
          className={`sticky top-0 z-10 bg-white/95 dark:bg-[#111522]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#222a3f] ${
            isMobile ? 'px-4 pt-2 pb-3.5' : 'px-6 py-5'
          }`}
        >
          {isMobile && (
            <div
              aria-hidden="true"
              className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-2.5"
            />
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{disciplineInfo.label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-indigo-700 dark:text-cyan-400 font-medium">
                  Rank #{entry.rank}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <CountryFlag
                    code={entry.countryCode}
                    name={entry.countryName}
                    size="sm"
                  />
                  <span className="truncate">
                    {getCountryDisplayName(entry.countryCode, entry.countryName)}
                  </span>
                </span>
              </div>
              <h2
                id="dossier-player-name"
                className={`mt-1 font-display font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight ${
                  isMobile ? 'text-2xl' : 'text-3xl'
                }`}
              >
                {entry.name}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close player dossier"
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] active:bg-slate-200 dark:active:bg-[#222a3f] rounded-lg transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className={`${isMobile ? 'p-4 space-y-6' : 'p-6 space-y-8'} flex-1`}>
          {/* Action Row */}
          <div className={`${isMobile ? 'grid grid-cols-2 gap-2.5' : 'flex flex-wrap items-center gap-2.5'}`}>
            <button
              type="button"
              onClick={() => onToggleWatchlist(entry)}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                isWatched
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                  : 'bg-white dark:bg-[#161c2d] border-slate-200 dark:border-[#222a3f] text-slate-700 dark:text-slate-200 hover:bg-[#eef2ff] dark:hover:bg-[#1a2236]'
              }`}
            >
              <Star
                className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0"
                fill={isWatched ? 'currentColor' : 'none'}
              />
              <span>{isWatched ? 'In Watchlist' : 'Watchlist'}</span>
            </button>

            <button
              type="button"
              onClick={() => onCompareWithPlayer(entry)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
            >
              <Scale className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0" />
              <span>{isMobile ? 'Head-to-Head' : 'Compare Head-to-Head'}</span>
            </button>
          </div>

          {/* Ranking Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#161c2d] rounded-xl divide-y sm:divide-y-0 divide-x divide-slate-200 dark:divide-[#222a3f]">
            <div className="p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Ranking Points</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {entry.points > 0 ? formatPoints(entry.points) : '—'}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Weekly Move</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                {entry.rankChange > 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <ArrowUp className="h-4 w-4" />+{entry.rankChange}
                  </span>
                ) : entry.rankChange < 0 ? (
                  <span className="inline-flex items-center gap-1 text-red-600 dark:text-rose-400">
                    <ArrowDown className="h-4 w-4" />
                    {entry.rankChange}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                    <Minus className="h-4 w-4" />0
                  </span>
                )}
              </p>
            </div>
            <div className="p-4 col-span-2 sm:col-span-1 border-t sm:border-t-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">Career Peak</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {entry.peakRank ? `#${entry.peakRank}` : '—'}
              </p>
              {entry.peakDate && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  {formatPeakDate(entry.peakDate)}
                </p>
              )}
            </div>
          </div>

          {/* Ranking Gap Context */}
          {entry.points > 0 && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-y border-slate-200 dark:border-[#222a3f] text-xs text-slate-600 dark:text-slate-300">
              <div>
                <span className="text-slate-400 dark:text-slate-500">Gap to #1: </span>
                <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {leader && leader.rank !== entry.rank && leader.points > 0
                    ? `-${formatPoints(Math.max(0, leader.points - entry.points))} pts`
                    : 'Current Leader'}
                </span>
              </div>
              {rankAbove && rankAbove.points > 0 && (
                <div>
                  <span className="text-slate-400 dark:text-slate-500">Next spot (#{rankAbove.rank}): </span>
                  <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {formatPoints(Math.max(0, rankAbove.points - entry.points))} pts behind{' '}
                    {rankAbove.name}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Live Points Breakdown (Best 10 of 52 Weeks) */}
          {(loading || (profile?.liveBreakdown && profile.liveBreakdown.items.length > 0)) && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Live Points Breakdown
                </h3>
                {profile?.liveBreakdown && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                    Best {profile.liveBreakdown.countedSlots} of 52 wks
                    {profile.liveBreakdown.tournamentsCount
                      ? ` · ${profile.liveBreakdown.tournamentsCount} played`
                      : ''}
                  </span>
                )}
              </div>

              {loading && (
                <div className="border border-slate-200 dark:border-[#222a3f] rounded-xl p-4 space-y-2.5">
                  <div className="h-9 w-full rounded-lg bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-10 w-full rounded-lg bg-slate-100/80 dark:bg-[#1a2236]/80 animate-pulse" />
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
                  <div className="border border-slate-200 dark:border-[#222a3f] rounded-xl overflow-hidden bg-white dark:bg-[#0c101b]">
                    {/* Official -> Live Delta -> Live Total formula bar */}
                    <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-[#222a3f] border-b border-slate-200 dark:border-[#222a3f] bg-[#f8fafd] dark:bg-[#151b2c]">
                      <div className="px-3.5 py-2.5">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Official</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {formatPoints(bd.officialPoints)}
                        </p>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">This Week</p>
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            bd.projectedDelta > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : bd.projectedDelta < 0
                                ? 'text-red-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {bd.projectedDelta > 0
                            ? `+${formatPoints(bd.projectedDelta)}`
                            : bd.projectedDelta < 0
                              ? formatPoints(bd.projectedDelta)
                              : '0'}
                        </p>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Live Total</p>
                        <p className="font-mono text-sm font-bold tabular-nums text-indigo-700 dark:text-cyan-300">
                          {formatPoints(bd.livePoints)}
                        </p>
                      </div>
                    </div>

                    {/* Active Counted Tournaments */}
                    <div className="divide-y divide-slate-100 dark:divide-[#222a3f]/80">
                      {countedItems.map((item, idx) => {
                        const isLiveIn = item.status === 'live-in';
                        return (
                          <div
                            key={`counted-${item.tournament}-${idx}`}
                            className={`px-3.5 py-2.5 flex items-start justify-between gap-3 text-sm ${
                              isLiveIn ? 'bg-emerald-50/70 dark:bg-emerald-500/10' : ''
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 w-5 pt-0.5 shrink-0">
                                {item.isEstimated ? '·' : `#${idx + 1}`}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {item.url && !item.isEstimated ? (
                                    <a
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 truncate transition-colors"
                                    >
                                      {item.tournament}
                                    </a>
                                  ) : (
                                    <span
                                      className={`truncate ${
                                        item.isEstimated
                                          ? 'font-medium text-slate-700 dark:text-slate-300 italic'
                                          : 'font-medium text-slate-900 dark:text-slate-100'
                                      }`}
                                    >
                                      {item.tournament}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5">
                                  <span>{item.level}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.round}</span>
                                  {item.date && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono text-[11px] tabular-nums">
                                        {formatPeakDate(item.date)}
                                      </span>
                                    </>
                                  )}
                                </p>
                                {item.note && (
                                  <p
                                    className={`text-[11px] mt-0.5 ${
                                      isLiveIn
                                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                        : 'text-slate-400 dark:text-slate-500'
                                    }`}
                                  >
                                    {item.note}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap pt-0.5 shrink-0 ${
                                isLiveIn
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {formatPoints(item.points)}
                            </span>
                          </div>
                        );
                      })}

                      {/* Minor reconciliation adjustment if BWF prize-tier / V5-V6 differs */}
                      {bd.reconciliationDelta !== 0 && (
                        <div className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs bg-[#f8fafc] dark:bg-[#111522] text-slate-500 dark:text-slate-400">
                          <span className="pl-7">BWF Prize-Tier / V5–V6 Adjustment</span>
                          <span className="font-mono font-medium tabular-nums">
                            {bd.reconciliationDelta > 0
                              ? `+${formatPoints(bd.reconciliationDelta)}`
                              : formatPoints(bd.reconciliationDelta)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Dropped / Expiring This Week */}
                    {droppedItems.length > 0 && (
                      <div className="border-t border-slate-200 dark:border-[#222a3f] bg-red-50/40 dark:bg-rose-500/10 divide-y divide-red-100/70 dark:divide-rose-500/20">
                        <div className="px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-red-600 dark:text-rose-400">
                          Removed From Top 10 This Week
                        </div>
                        {droppedItems.map((item, idx) => (
                          <div
                            key={`dropped-${item.tournament}-${idx}`}
                            className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-sm"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="font-mono text-[11px] text-red-600 dark:text-rose-400 w-5 pt-0.5 shrink-0">
                                –
                              </span>
                              <div className="min-w-0">
                                <p className="font-medium text-slate-600 dark:text-slate-400 line-through truncate">
                                  {item.tournament}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {item.level} · {item.round}
                                  {item.date ? ` · ${formatPeakDate(item.date)}` : ''}
                                </p>
                                {item.note && (
                                  <p className="text-[11px] text-red-600 dark:text-rose-400 font-medium mt-0.5">
                                    {item.note}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="font-mono text-xs font-semibold tabular-nums text-red-600 dark:text-rose-400 line-through whitespace-nowrap pt-0.5 shrink-0">
                              -{formatPoints(item.points)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Live Total Footer Row */}
                    <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-[#222a3f] bg-[#f8fafd] dark:bg-[#151b2c] flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Live Projected Total
                      </span>
                      <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatPoints(bd.livePoints)} pts
                      </span>
                    </div>

                    {/* Collapsible Outside-Top-10 Tournaments */}
                    {outsideItems.length > 0 && (
                      <div className="border-t border-slate-200 dark:border-[#222a3f]">
                        <button
                          type="button"
                          onClick={() => setShowOutsideTop10((prev) => !prev)}
                          className="w-full px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-[#eef2ff]/60 dark:hover:bg-[#1a2236] flex items-center justify-between transition-colors"
                        >
                          <span>
                            {showOutsideTop10 ? 'Hide' : 'Show'} {outsideItems.length} other 52-week{' '}
                            {outsideItems.length === 1 ? 'tournament' : 'tournaments'} outside Top 10
                          </span>
                          {showOutsideTop10 ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                          )}
                        </button>

                        {showOutsideTop10 && (
                          <div className="border-t border-slate-100 dark:border-[#222a3f] divide-y divide-slate-100 dark:divide-[#222a3f]/80 bg-[#f8fafc] dark:bg-[#111522]/70">
                            {outsideItems.map((item, idx) => (
                              <div
                                key={`out-${item.tournament}-${idx}`}
                                className="px-3.5 py-2 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 w-5 pt-0.5 shrink-0">
                                    #{countedItems.length + idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-medium text-slate-600 dark:text-slate-300 truncate">
                                      {item.tournament}
                                    </p>
                                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                                      {item.level} · {item.round}
                                      {item.date ? ` · ${formatPeakDate(item.date)}` : ''}
                                    </p>
                                    {item.note && (
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.note}</p>
                                    )}
                                  </div>
                                </div>
                                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap pt-0.5 shrink-0">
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
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {profile.liveBreakdown.note}
                </p>
              )}
            </div>
          )}

          {/* Live Grounded Bio & Tour Results */}
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Athlete Profile & 2026 BWF World Tour Results
              </h3>
              {profile?.careerHighRank && (
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  Peak: <strong className="text-slate-800 dark:text-slate-200">{profile.careerHighRank}</strong>
                </span>
              )}
            </div>

            {loading && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="h-4 w-full rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                </div>
                <div className="space-y-2 pt-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-12 w-full rounded-lg bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  ))}
                </div>
              </div>
            )}

            {error && !loading && (
              <div className="p-4 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50/50 dark:bg-rose-500/10 flex items-start justify-between gap-3 text-sm text-slate-700 dark:text-slate-200">
                <div className="flex items-start gap-3 min-w-0">
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <p>{error}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20 rounded-md transition-colors shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {profile && !loading && (
              <div className="space-y-6">
                <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {profile.partnerProfiles && profile.partnerProfiles.length >= 2 ? (
                    <div className="space-y-3">
                      {profile.partnerProfiles.map((partner) => (
                        <div
                          key={partner.name}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-[#222a3f] bg-[#f8fafc] dark:bg-[#161c2d] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-semibold text-slate-900 dark:text-slate-50 text-sm">
                              {partner.name}
                            </h4>
                            {partner.wikiUrl && (
                              <a
                                href={partner.wikiUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shrink-0"
                              >
                                <span>Bio</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {partner.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p>{profile.summary}</p>
                  )}
                  {profile.tourSummary && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-50">Tour Summary: </span>
                      {profile.tourSummary}
                    </p>
                  )}
                  {profile.playingStyle && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-50">Playing Style: </span>
                      {profile.playingStyle}
                    </p>
                  )}
                </div>

                {/* Recent 2026 Tournaments */}
                {profile.recentTournaments.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      2026 BWF World Tour Finishes
                    </h4>
                    <div className="border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#0c101b] rounded-lg divide-y divide-slate-100 dark:divide-[#222a3f]/80">
                      {profile.recentTournaments.map((t, idx) => (
                        <div
                          key={`${t.tournament}-${idx}`}
                          className="px-4 py-3 flex items-center justify-between gap-4 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {t.tournament}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {t.level}
                              {t.date ? ` · ${t.date}` : ''}
                            </p>
                          </div>
                          <span
                            className={`font-mono text-xs font-semibold whitespace-nowrap shrink-0 ${
                              t.result.toLowerCase().includes('win')
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : t.result.toLowerCase().includes('runner')
                                  ? 'text-indigo-700 dark:text-cyan-400'
                                  : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {t.result}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Nearby Ranked Rivals */}
                {profile.keyRivals.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Closest Ranking Rivals
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                      {profile.keyRivals.map((rivalName) => {
                        const matched = allEntries.find(
                          (e) => e.name.toLowerCase() === rivalName.toLowerCase(),
                        );
                        return matched ? (
                          <button
                            key={rivalName}
                            type="button"
                            onClick={() => onSelectRival(matched)}
                            className="text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-4 transition-colors"
                          >
                            {matched.name} (#{matched.rank})
                          </button>
                        ) : (
                          <span key={rivalName} className="text-slate-600 dark:text-slate-400">
                            {rivalName}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Verified Sources */}
                {profile.sources.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-[#222a3f] space-y-1.5">
                    <p className="text-xs text-slate-400 dark:text-slate-500">Verified Sources</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {profile.sources.map((source) => (
                        <a
                          key={source.uri}
                          href={source.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        >
                          <span className="max-w-[220px] truncate">{source.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
