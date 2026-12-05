import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type {
  DisciplineCode,
  RankedEntry,
  RankingMode,
  RankingSummary,
} from '../types/rankings';
import {
  formatPeakDate,
  formatPoints,
  getCountryDisplayName,
} from '../utils/countries';
import { CountryFlag } from './CountryFlag';

const HERO_IMAGE_PATH = '/src/assets/images/hero_badminton_arena_1795925425070.jpg';

interface LeaderHeroProps {
  discipline: DisciplineCode;
  mode: RankingMode;
  weekLabel: string;
  summary: RankingSummary | null;
  activePlayersCount?: number;
  activeTournamentsCount?: number;
  loading: boolean;
  onInspectPlayer: (entry: RankedEntry) => void;
}

export function LeaderHero({
  discipline,
  mode,
  weekLabel,
  summary,
  activePlayersCount = 0,
  activeTournamentsCount = 0,
  loading,
  onInspectPlayer,
}: LeaderHeroProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === discipline) ?? DISCIPLINES[0];

  const leader = summary?.leader ?? null;
  const runnerUp = summary?.runnerUp ?? null;
  const tenth = summary?.tenth ?? null;
  const biggestClimber = summary?.biggestClimber ?? null;
  const mostTitlesLeader = summary?.mostTitlesLeader ?? null;
  const leadingNation = summary?.leadingNation ?? null;
  const totalRankedCount = summary?.totalRankedCount ?? 0;

  const leadMargin =
    leader && runnerUp && leader.points > 0 && runnerUp.points > 0
      ? Math.max(0, leader.points - runnerUp.points)
      : null;

  const isPointsMode = mode === 'live' || mode === 'world';
  const modeTitle =
    mode === 'live'
      ? 'Live Projected No. 1'
      : mode === 'world'
        ? 'World No. 1'
        : 'World Tour Race #1';

  return (
    <section aria-label="Discipline Leader Summary" className="space-y-3 sm:space-y-4">
      {/* Editorial Hero Showcase */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#222a3f] bg-[#090b12] min-h-[156px] sm:min-h-[216px]">
        {/* Top Broadcast Indigo-to-Cyan Accent Hairline */}
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2px] z-20 bg-gradient-to-r from-indigo-500 via-cyan-400 to-indigo-500/70"
        />

        {!imageFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Championship badminton court with players competing over the net"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-70"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0c101b] via-[#151b2c] to-[#090b12]" />
        )}

        {/* Measured Contrast Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#090b12]/94 via-[#0c101b]/82 to-[#111522]/45"
        />

        <div className="relative z-10 flex flex-col justify-between gap-4 sm:gap-6 p-4 sm:p-8 lg:flex-row lg:items-end">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-medium text-slate-300">
              <span className="text-cyan-300 font-semibold">{modeTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{disciplineInfo.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {loading && !leader ? 'Calculating live standings...' : weekLabel}
              </span>
              {totalRankedCount > 0 && isPointsMode && (
                <>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span className="hidden sm:inline font-mono tabular-nums text-slate-300">
                    {formatPoints(totalRankedCount)} ranked
                  </span>
                </>
              )}
            </div>

            {loading && !leader ? (
              <div className="space-y-2.5 py-1">
                <div className="h-8 sm:h-10 w-64 sm:w-72 max-w-full rounded bg-white/15 animate-pulse" />
                <div className="h-4 sm:h-5 w-48 sm:w-52 rounded bg-white/10 animate-pulse" />
              </div>
            ) : leader ? (
              <>
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.05]">
                  {leader.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1.5 font-medium text-white">
                    <CountryFlag
                      code={leader.countryCode}
                      name={leader.countryName}
                      size="sm"
                      onDark
                    />
                    <span>{getCountryDisplayName(leader.countryCode, leader.countryName)}</span>
                    <span className="font-mono text-[11px] sm:text-xs text-slate-300">
                      {leader.countryCode}
                    </span>
                  </span>
                  {leader.peakDate && (
                    <>
                      <span className="text-slate-400 hidden sm:inline" aria-hidden="true">·</span>
                      <span className="font-mono text-xs tabular-nums hidden sm:inline">
                        Career Peak #{leader.peakRank ?? 1} ({formatPeakDate(leader.peakDate)})
                      </span>
                    </>
                  )}
                  {leadMargin !== null && isPointsMode && (
                    <>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono text-xs tabular-nums text-emerald-300">
                        +{formatPoints(leadMargin)} pts over #2
                      </span>
                    </>
                  )}
                  {mode === 'race' && (
                    <>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono text-xs tabular-nums text-emerald-300">
                        {leader.seasonTitles} titles · {leader.seasonFinals} finals · {leader.seasonSemis} semis
                      </span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.05]">
                {disciplineInfo.label} Rankings
              </h1>
            )}
          </div>

          {leader && (
            <div className="flex flex-row items-end justify-between lg:flex-col lg:items-end gap-3 shrink-0 pt-1 sm:pt-0">
              <div className="text-left lg:text-right">
                <p className="text-[11px] sm:text-xs text-slate-300">
                  {mode === 'live'
                    ? 'Live Projected Points'
                    : mode === 'world' || leader.points > 0
                      ? 'Official Ranking Points'
                      : '2026 World Tour Titles'}
                </p>
                <p className="font-mono text-2xl sm:text-4xl font-semibold tabular-nums text-white tracking-tight">
                  {leader.points > 0 ? formatPoints(leader.points) : leader.seasonTitles}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectPlayer(leader)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 sm:px-4 py-2 text-xs font-semibold text-slate-950 bg-white hover:bg-indigo-50 active:bg-indigo-100 dark:bg-indigo-600 dark:text-white dark:hover:bg-indigo-500 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span className="sm:hidden">Player Dossier</span>
                <span className="hidden sm:inline">View Player Dossier</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-width 2x2 (mobile) / 4-column (desktop) KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-px bg-slate-200 dark:bg-[#222a3f] border border-slate-200 dark:border-[#222a3f] rounded-xl overflow-hidden broadcast-panel">
        <div className="bg-white dark:bg-[#111522] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {mode === 'live'
              ? 'Active This Week'
              : mode === 'world'
                ? 'Total Ranked Pool'
                : 'Qualified Top 8'}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-6 sm:h-7 w-20 sm:w-28 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
          ) : mode === 'live' ? (
            <>
              <p className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {formatPoints(activePlayersCount)}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Across {activeTournamentsCount} graded events
              </p>
            </>
          ) : mode === 'world' ? (
            <>
              <p className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {formatPoints(totalRankedCount)}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Official {disciplineInfo.shortLabel} entries
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {summary?.qualifiedCount ?? 0} / 8
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Confirmed Finals spots
              </p>
            </>
          )}
        </div>

        <div className="bg-white dark:bg-[#111522] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {isPointsMode ? 'Top 10 Cutoff' : '2026 Title Leader'}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-6 sm:h-7 w-20 sm:w-28 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
          ) : isPointsMode ? (
            <>
              <p className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {tenth ? formatPoints(tenth.points) : '—'}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {tenth ? `#${tenth.rank} ${tenth.name}` : 'Minimum Top 10 threshold'}
              </p>
            </>
          ) : mostTitlesLeader ? (
            <>
              <p className="mt-1 sm:mt-1.5 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                {mostTitlesLeader.name}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
                {mostTitlesLeader.seasonTitles} titles · {mostTitlesLeader.seasonFinals} finals
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 sm:mt-1.5 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50">—</p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Season titles tally</p>
            </>
          )}
        </div>

        <div className="bg-white dark:bg-[#111522] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {mode === 'live'
              ? 'Biggest Live Climber'
              : mode === 'world'
                ? 'Biggest Climber'
                : 'At Career-High Rank'}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-6 sm:h-7 w-24 sm:w-32 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
          ) : isPointsMode && biggestClimber ? (
            <>
              <p className="mt-1 sm:mt-1.5 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                {biggestClimber.name}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
                ▲ +{biggestClimber.rankChange} · Now #{biggestClimber.rank}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {summary?.careerHighCount ?? 0}
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Competitors at career peak
              </p>
            </>
          )}
        </div>

        <div className="bg-white dark:bg-[#111522] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Leading Nation (Top 50)
          </p>
          {loading && !leadingNation ? (
            <div className="mt-2 h-6 sm:h-7 w-20 sm:w-28 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
          ) : leadingNation ? (
            <>
              <p className="mt-1 sm:mt-1.5 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2 min-w-0">
                <CountryFlag code={leadingNation.code} name={leadingNation.name} size="md" />
                <span className="truncate">{leadingNation.name}</span>
              </p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                {leadingNation.count} in Top 50 ({leadingNation.code})
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 sm:mt-1.5 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50">—</p>
              <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Awaiting live table</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
