import { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, RefreshCw } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type {
  DisciplineCode,
  HeadToHeadResponse,
  RankedEntry,
} from '../types/rankings';
import {
  formatPeakDate,
  formatPoints,
  getCountryDisplayName,
} from '../utils/countries';
import { CountryFlag } from './CountryFlag';
import { apiFetch } from '../utils/apiFetch';

const DETAIL_IMAGE_PATH = '/src/assets/images/bwf_shuttle_detail_1795925425321.jpg';

interface HeadToHeadViewProps {
  discipline: DisciplineCode;
  entries: RankedEntry[];
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  onChangeDiscipline: (discipline: DisciplineCode) => void;
}

export function HeadToHeadView({
  discipline,
  entries,
  selectedIds,
  onChangeSelectedIds,
  onChangeDiscipline,
}: HeadToHeadViewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [h2h, setH2h] = useState<HeadToHeadResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playerA =
    entries.find((e) => e.id === selectedIds[0]) ?? entries[0] ?? null;
  const playerB =
    entries.find((e) => e.id === selectedIds[1] && e.id !== playerA?.id) ??
    entries.find((e) => e.id !== playerA?.id) ??
    null;

  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === discipline) ?? DISCIPLINES[0];

  const fetchComparison = async (a: RankedEntry, b: RankedEntry, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    setH2h(null);
    try {
      const res = await apiFetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          playerA: a.name,
          playerB: b.name,
          discipline,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to fetch head-to-head record.');
      }
      setH2h(data as HeadToHeadResponse);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Unable to fetch head-to-head record.',
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!playerA || !playerB) return;
    const controller = new AbortController();
    fetchComparison(playerA, playerB, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerA?.id, playerB?.id, discipline]);

  const maxPoints = Math.max(playerA?.points ?? 1, playerB?.points ?? 1, 1);
  const maxTitles = Math.max(playerA?.seasonTitles ?? 0, playerB?.seasonTitles ?? 0, 1);
  const deepRunsA = (playerA?.seasonTitles ?? 0) + (playerA?.seasonFinals ?? 0) + (playerA?.seasonSemis ?? 0);
  const deepRunsB = (playerB?.seasonTitles ?? 0) + (playerB?.seasonFinals ?? 0) + (playerB?.seasonSemis ?? 0);
  const maxDeepRuns = Math.max(deepRunsA, deepRunsB, 1);

  return (
    <section aria-label="Head-to-Head Comparison" className="space-y-6">
      {/* Compact Editorial Matchup Header */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#222a3f] bg-[#090b12]">
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2px] z-20 bg-gradient-to-r from-indigo-500 via-cyan-400 to-indigo-500/70"
        />
        {!imageFailed ? (
          <img
            src={DETAIL_IMAGE_PATH}
            alt="Tournament goose feather shuttlecock resting beside a badminton court line"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-r from-[#090b12] to-[#151b2c]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#090b12]/94 via-[#0c101b]/82 to-[#111522]/60"
        />

        <div className="relative z-10 p-4 sm:p-8 flex flex-col gap-4 sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5 sm:space-y-2">
            <p className="text-[11px] sm:text-xs font-semibold text-cyan-300">
              BWF Head-to-Head Matchup · {disciplineInfo.label}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              {playerA && playerB
                ? `${playerA.name} vs ${playerB.name}`
                : 'Select Two Competitors to Compare'}
            </h1>
          </div>

          <div className="grid grid-cols-5 sm:flex sm:flex-wrap items-center gap-1 bg-white/10 border border-white/10 p-1 rounded-lg backdrop-blur-xs w-full sm:w-auto sm:self-start">
            {DISCIPLINES.map((d) => (
              <button
                key={d.code}
                type="button"
                onClick={() => onChangeDiscipline(d.code)}
                className={`min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
                  d.code === discipline
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                {d.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Player Selectors & Metric Comparison */}
      {entries.length < 2 ? (
        <div className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl p-8 sm:p-10 text-center text-sm text-slate-600 dark:text-slate-400 broadcast-panel">
          Loading {disciplineInfo.label} standings to populate head-to-head selectors...
        </div>
      ) : (
        playerA &&
        playerB && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Left 7 Cols: Side-by-Side Quantitative Breakdown */}
            <div className="lg:col-span-7 bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl overflow-hidden broadcast-panel">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#222a3f] grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="compare-player-a"
                    className="block text-xs font-medium text-indigo-700 dark:text-indigo-400"
                  >
                    Competitor A
                  </label>
                  <select
                    id="compare-player-a"
                    value={playerA.id}
                    onChange={(e) => onChangeSelectedIds([e.target.value, playerB.id])}
                    className="w-full h-11 sm:h-10 px-3 text-base sm:text-sm font-medium bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400"
                  >
                    {entries.map((e) => (
                      <option key={e.id} value={e.id} disabled={e.id === playerB.id}>
                        #{e.rank} {e.name} ({e.countryCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="compare-player-b"
                    className="block text-xs font-medium text-cyan-700 dark:text-cyan-400"
                  >
                    Competitor B
                  </label>
                  <select
                    id="compare-player-b"
                    value={playerB.id}
                    onChange={(e) => onChangeSelectedIds([playerA.id, e.target.value])}
                    className="w-full h-11 sm:h-10 px-3 text-base sm:text-sm font-medium bg-white dark:bg-[#0c101b] border border-slate-200 dark:border-[#222a3f] rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-600 dark:focus:border-cyan-400"
                  >
                    {entries.map((e) => (
                      <option key={e.id} value={e.id} disabled={e.id === playerA.id}>
                        #{e.rank} {e.name} ({e.countryCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Player Identity Strip */}
              <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-[#222a3f] border-b border-slate-200 dark:border-[#222a3f] bg-[#f8fafd] dark:bg-[#151b2c]">
                <div className="p-3.5 sm:p-5 min-w-0">
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0">
                    <CountryFlag
                      code={playerA.countryCode}
                      name={playerA.countryName}
                      size="sm"
                    />
                    <span className="truncate">
                      {getCountryDisplayName(playerA.countryCode, playerA.countryName)}
                    </span>
                  </p>
                  <p className="mt-1 font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
                    {playerA.name}
                  </p>
                  <p className="mt-1 font-mono text-[11px] sm:text-xs tabular-nums text-indigo-700 dark:text-indigo-400 font-semibold truncate">
                    Rank #{playerA.rank}
                    {playerA.peakRank ? ` · Peak #${playerA.peakRank}` : ''}
                  </p>
                </div>
                <div className="p-3.5 sm:p-5 text-right min-w-0">
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 flex items-center justify-end gap-1.5 min-w-0">
                    <span className="truncate">
                      {getCountryDisplayName(playerB.countryCode, playerB.countryName)}
                    </span>
                    <CountryFlag
                      code={playerB.countryCode}
                      name={playerB.countryName}
                      size="sm"
                    />
                  </p>
                  <p className="mt-1 font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
                    {playerB.name}
                  </p>
                  <p className="mt-1 font-mono text-[11px] sm:text-xs tabular-nums text-cyan-700 dark:text-cyan-400 font-semibold truncate">
                    Rank #{playerB.rank}
                    {playerB.peakRank ? ` · Peak #${playerB.peakRank}` : ''}
                  </p>
                </div>
              </div>

              {/* Quantitative Bars */}
              <div className="p-5 space-y-5">
                {/* Points */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {playerA.points > 0 ? formatPoints(playerA.points) : '—'}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-medium">BWF Ranking Points</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {playerB.points > 0 ? formatPoints(playerB.points) : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 bg-slate-100 dark:bg-[#1e263b] rounded-full overflow-hidden flex justify-end">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                        style={{ width: `${Math.round((playerA.points / maxPoints) * 100)}%` }}
                      />
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-[#1e263b] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-cyan-600 dark:bg-cyan-400 rounded-full"
                        style={{ width: `${Math.round((playerB.points / maxPoints) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2026 Titles */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {playerA.seasonTitles}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-medium">2026 World Tour Titles</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {playerB.seasonTitles}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 bg-slate-100 dark:bg-[#1e263b] rounded-full overflow-hidden flex justify-end">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                        style={{
                          width: `${Math.round((playerA.seasonTitles / maxTitles) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-[#1e263b] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-cyan-600 dark:bg-cyan-400 rounded-full"
                        style={{
                          width: `${Math.round((playerB.seasonTitles / maxTitles) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2026 Deep Runs (SF+) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {deepRunsA}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-medium">2026 Semifinal+ Finishes</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {deepRunsB}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 bg-slate-100 dark:bg-[#1e263b] rounded-full overflow-hidden flex justify-end">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                        style={{ width: `${Math.round((deepRunsA / maxDeepRuns) * 100)}%` }}
                      />
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-[#1e263b] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-cyan-600 dark:bg-cyan-400 rounded-full"
                        style={{ width: `${Math.round((deepRunsB / maxDeepRuns) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Career Peak Dates */}
                <div className="pt-4 border-t border-slate-100 dark:border-[#222a3f] grid grid-cols-2 gap-4 text-xs text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="text-slate-400 dark:text-slate-500">Peak Date: </span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {playerA.peakDate ? formatPeakDate(playerA.peakDate) : '—'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 dark:text-slate-500">Peak Date: </span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {playerB.peakDate ? formatPeakDate(playerB.peakDate) : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Official Head-to-Head Brief */}
            <div className="lg:col-span-5 bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl p-5 space-y-5 broadcast-panel">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Matchup Overview
                </h2>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fetchComparison(playerA, playerB)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Reload</span>
                </button>
              </div>

              {loading && (
                <div className="space-y-3 py-2">
                  <div className="h-8 w-48 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-4 w-full rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
                  <div className="h-14 w-full rounded-lg bg-slate-100 dark:bg-[#1a2236] animate-pulse mt-3" />
                </div>
              )}

              {error && !loading && (
                <div className="p-4 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50/50 dark:bg-rose-500/10 flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <p>{error}</p>
                </div>
              )}

              {h2h && !loading && (
                <div className="space-y-5">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Head-to-Head Snapshot</p>
                    <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
                      {h2h.overallRecord}
                    </p>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {h2h.tacticalSummary}
                  </p>

                  {h2h.recentMeetings.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Recent Tour Encounters
                      </p>
                      <div className="border border-slate-200 dark:border-[#222a3f] bg-white dark:bg-[#0c101b] rounded-lg divide-y divide-slate-100 dark:divide-[#222a3f]/80">
                        {h2h.recentMeetings.map((m, idx) => (
                          <div
                            key={`${m.tournament}-${idx}`}
                            className="px-3.5 py-2.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {m.tournament}
                              </span>
                              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                                {m.year}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                              <span className="truncate">Winner: {m.winner}</span>
                              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 shrink-0">
                                {m.score}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {h2h.sources.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 dark:border-[#222a3f] space-y-1">
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">Sources</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {h2h.sources.slice(0, 3).map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                          >
                            <span className="max-w-[180px] truncate">{src.title}</span>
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
        )
      )}
    </section>
  );
}
