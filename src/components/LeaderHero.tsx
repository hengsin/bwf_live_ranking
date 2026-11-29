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
  getCountryFlag,
} from '../utils/countries';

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
    <section aria-label="Discipline Leader Summary" className="space-y-4">
      {/* Editorial Hero Showcase */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 min-h-[216px]">
        {!imageFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Championship badminton court with players competing over the net"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950" />
        )}

        {/* Measured Contrast Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/35"
        />

        <div className="relative z-10 flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-end">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-300">
              <span className="text-white">{modeTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{disciplineInfo.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {loading && !leader ? 'Calculating live standings...' : weekLabel}
              </span>
              {totalRankedCount > 0 && isPointsMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    {formatPoints(totalRankedCount)} ranked
                  </span>
                </>
              )}
            </div>

            {loading && !leader ? (
              <div className="space-y-3 py-1">
                <div className="h-10 w-72 max-w-full rounded bg-white/15 animate-pulse" />
                <div className="h-5 w-52 rounded bg-white/10 animate-pulse" />
              </div>
            ) : leader ? (
              <>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.05]">
                  {leader.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1.5 font-medium text-white">
                    <span aria-hidden="true">{getCountryFlag(leader.countryCode)}</span>
                    <span>{getCountryDisplayName(leader.countryCode, leader.countryName)}</span>
                    <span className="font-mono text-xs text-slate-300">
                      {leader.countryCode}
                    </span>
                  </span>
                  {leader.peakDate && (
                    <>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono text-xs tabular-nums">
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
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.05]">
                {disciplineInfo.label} Rankings
              </h1>
            )}
          </div>

          {leader && (
            <div className="flex flex-row items-end justify-between lg:flex-col lg:items-end gap-3 shrink-0">
              <div className="text-left lg:text-right">
                <p className="text-xs text-slate-300">
                  {mode === 'live'
                    ? 'Live Projected Points'
                    : mode === 'world' || leader.points > 0
                      ? 'Official Ranking Points'
                      : '2026 World Tour Titles'}
                </p>
                <p className="font-mono text-3xl sm:text-4xl font-semibold tabular-nums text-white tracking-tight">
                  {leader.points > 0 ? formatPoints(leader.points) : leader.seasonTitles}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectPlayer(leader)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-white hover:bg-slate-100 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>View Player Dossier</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-width 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            {mode === 'live'
              ? 'Active In Week Tournaments'
              : mode === 'world'
                ? 'Total Ranked Pool'
                : 'Qualified Top 8'}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-7 w-28 rounded bg-slate-100 animate-pulse" />
          ) : mode === 'live' ? (
            <>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {formatPoints(activePlayersCount)}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                Ranked entries across {activeTournamentsCount} graded events
              </p>
            </>
          ) : mode === 'world' ? (
            <>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {formatPoints(totalRankedCount)}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                Official BWF {disciplineInfo.label} entries
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {summary?.qualifiedCount ?? 0} / 8
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                Confirmed World Tour Finals spots
              </p>
            </>
          )}
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            {isPointsMode ? 'Top 10 Cutoff' : '2026 Title Leader'}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-7 w-28 rounded bg-slate-100 animate-pulse" />
          ) : isPointsMode ? (
            <>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {tenth ? formatPoints(tenth.points) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {tenth ? `#${tenth.rank} ${tenth.name}` : 'Minimum Top 10 threshold'}
              </p>
            </>
          ) : mostTitlesLeader ? (
            <>
              <p className="mt-1.5 text-lg font-semibold text-slate-900 truncate">
                {mostTitlesLeader.name}
              </p>
              <p className="mt-1 text-xs font-mono tabular-nums text-emerald-700">
                {mostTitlesLeader.seasonTitles} titles · {mostTitlesLeader.seasonFinals} finals
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-lg font-semibold text-slate-900">—</p>
              <p className="mt-1 text-xs text-slate-500">Season titles tally</p>
            </>
          )}
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            {mode === 'live'
              ? 'Biggest Live Climber'
              : mode === 'world'
                ? 'Biggest Weekly Climber (Top 50)'
                : 'At Career-High Rank'}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-7 w-32 rounded bg-slate-100 animate-pulse" />
          ) : isPointsMode && biggestClimber ? (
            <>
              <p className="mt-1.5 text-lg font-semibold text-slate-900 truncate">
                {biggestClimber.name}
              </p>
              <p className="mt-1 text-xs font-mono tabular-nums text-emerald-700">
                ▲ +{biggestClimber.rankChange} spots · Now #{biggestClimber.rank}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {summary?.careerHighCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Competitors at career peak
              </p>
            </>
          )}
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Leading Nation (Top 50)</p>
          {loading && !leadingNation ? (
            <div className="mt-2 h-7 w-28 rounded bg-slate-100 animate-pulse" />
          ) : leadingNation ? (
            <>
              <p className="mt-1.5 text-lg font-semibold text-slate-900 truncate">
                <span className="mr-1.5" aria-hidden="true">
                  {getCountryFlag(leadingNation.code)}
                </span>
                {leadingNation.name}
              </p>
              <p className="mt-1 text-xs font-mono tabular-nums text-slate-500">
                {leadingNation.count} entries in Top 50 ({leadingNation.code})
              </p>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-lg font-semibold text-slate-900">—</p>
              <p className="mt-1 text-xs text-slate-500">Awaiting live table</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
