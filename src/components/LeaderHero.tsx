import { memo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import heroArenaImg from '../assets/images/hero_badminton_arena_1795925425070.webp';
import { DISCIPLINES } from '../types/rankings';
import type {
  DisciplineCode,
  RaceMeta,
  RankedEntry,
  RankingMode,
  RankingSummary,
} from '../types/rankings';
import { formatPoints } from '../utils/countries';
import { useI18n } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';

interface LeaderHeroProps {
  discipline: DisciplineCode;
  mode: RankingMode;
  weekLabel: string;
  summary: RankingSummary | null;
  raceMeta?: RaceMeta;
  activePlayersCount?: number;
  activeTournamentsCount?: number;
  loading: boolean;
  onInspectPlayer: (entry: RankedEntry) => void;
}

export const LeaderHero = memo(function LeaderHero({
  discipline,
  mode,
  weekLabel,
  summary,
  raceMeta,
  activePlayersCount = 0,
  activeTournamentsCount = 0,
  loading,
  onInspectPlayer,
}: LeaderHeroProps) {
  const {
    t,
    getDisciplineLabel,
    getCountryName,
    formatPeakDate,
    translateWeekLabel,
  } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);

  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === discipline) ?? DISCIPLINES[0];
  const disciplineLabel = getDisciplineLabel(disciplineInfo.code);
  const localizedWeekLabel = translateWeekLabel(weekLabel);

  const leader = summary?.leader ?? null;
  const runnerUp = summary?.runnerUp ?? null;
  const eighth = summary?.eighth ?? null;
  const tenth = summary?.tenth ?? null;
  const biggestClimber = summary?.biggestClimber ?? null;
  const leadingNation = summary?.leadingNation ?? null;
  const totalRankedCount = summary?.totalRankedCount ?? 0;
  const raceSeasonYear = raceMeta?.seasonYear ?? 2027;

  const leadMargin =
    leader && runnerUp && leader.points > 0 && runnerUp.points > 0
      ? Math.max(0, leader.points - runnerUp.points)
      : null;

  const isPointsMode = mode === 'live' || mode === 'world';
  const modeTitle =
    mode === 'live'
      ? t('hero.mode.live')
      : mode === 'world'
        ? t('hero.mode.world')
        : t('hero.mode.race');

  return (
    <section aria-label={t('hero.sectionAria')} className="space-y-3 sm:space-y-4">
      {/* Architectural Court-Side Leader Stage (starts directly with <h1>, zero eyebrow) */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#08120e] min-h-[164px] sm:min-h-[212px]">
        {/* Crisp Court-Viridian Top Accent Line */}
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2px] z-20 bg-[#2bd498]"
        />

        {!imageFailed ? (
          <img
            src={heroArenaImg}
            alt={t('hero.arenaAlt')}
            fetchPriority="high"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#08120e] via-[#0e231b] to-[#08120e]" />
        )}

        {/* Directional Arena Scrim preserving the emerald court on the right */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#08120e]/92 via-[#0a1712]/78 to-[#0b231b]/32"
        />

        <div className="relative z-10 flex flex-col justify-between gap-4 sm:gap-6 p-4 sm:p-7 lg:flex-row lg:items-end">
          <div className="space-y-2.5 max-w-2xl">
            {loading && !leader ? (
              <div className="space-y-2.5 py-1">
                <div className="h-9 sm:h-12 w-64 sm:w-80 max-w-full rounded bg-white/15 animate-pulse" />
                <div className="h-5 w-52 sm:w-64 rounded bg-white/10 animate-pulse" />
              </div>
            ) : leader ? (
              <>
                <h1 className="font-display text-[clamp(2.125rem,4.2vw,3.35rem)] font-extrabold tracking-[-0.025em] text-white leading-[0.96]">
                  {leader.name}
                </h1>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-body text-[#e3ece7]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <CountryFlag
                      code={leader.countryCode}
                      name={leader.countryName}
                      size="sm"
                      onDark
                    />
                    <span>{getCountryName(leader.countryCode, leader.countryName)}</span>
                  </span>
                  <span className="text-white/40" aria-hidden="true">·</span>
                  <span className="text-[#5ae4b3] font-semibold text-label">
                    {modeTitle}
                  </span>
                  <span className="text-white/40" aria-hidden="true">·</span>
                  <span className="text-label text-[#d3e0d9]">
                    {disciplineLabel}
                  </span>
                  {leadMargin !== null && (
                    <>
                      <span className="text-white/40" aria-hidden="true">·</span>
                      <span className="tabular-nums text-label font-semibold text-[#5ae4b3]">
                        {t('hero.leadMargin', { points: formatPoints(leadMargin) })}
                      </span>
                    </>
                  )}
                  {mode === 'race' && typeof leader.tournamentsCount === 'number' && (
                    <>
                      <span className="text-white/40" aria-hidden="true">·</span>
                      <span className="tabular-nums text-label font-semibold text-[#5ae4b3]">
                        {t('hero.raceRecord', {
                          count: leader.tournamentsCount,
                        })}
                      </span>
                    </>
                  )}
                </div>

                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label text-[#b6c9bf] tabular-nums">
                  <span>{localizedWeekLabel}</span>
                  {totalRankedCount > 0 && (
                    <>
                      <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
                      <span className="hidden sm:inline">
                        {t('hero.rankedCount', { count: formatPoints(totalRankedCount) })}
                      </span>
                    </>
                  )}
                  {leader.peakDate && isPointsMode && (
                    <>
                      <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
                      <span className="hidden sm:inline">
                        {t('hero.careerPeak', {
                          rank: leader.peakRank ?? 1,
                          date: formatPeakDate(leader.peakDate),
                        })}
                      </span>
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <h1 className="font-display text-[clamp(2.125rem,4.2vw,3.35rem)] font-extrabold tracking-[-0.025em] text-white leading-[0.96]">
                  {mode === 'race'
                    ? t('hero.raceFallbackTitle', { year: raceSeasonYear })
                    : t('hero.fallbackTitle', { discipline: disciplineLabel })}
                </h1>
                <p className="text-label text-[#b6c9bf] tabular-nums">
                  {mode === 'race' ? `${disciplineLabel} · ${localizedWeekLabel}` : localizedWeekLabel}
                </p>
              </>
            )}
          </div>

          {leader && (
            <div className="flex flex-row items-end justify-between lg:flex-col lg:items-end gap-3 shrink-0 pt-1 sm:pt-0">
              <div className="text-left lg:text-right">
                <p className="text-label text-[#c3d2ca]">
                  {mode === 'live'
                    ? t('hero.pointsLabel.live')
                    : mode === 'race'
                      ? t('hero.pointsLabel.race')
                      : t('hero.pointsLabel.official')}
                </p>
                <p className="font-display text-[clamp(2rem,3.4vw,2.75rem)] font-extrabold tabular-nums text-white leading-none tracking-[-0.02em] mt-1">
                  {formatPoints(leader.points)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectPlayer(leader)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[38px] px-4 py-2 text-label font-semibold text-[#062017] bg-[#2bd498] hover:bg-[#4be0ac] active:bg-[#23bc85] rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{t('hero.inspectDossier')}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Integrated 4-Cell Court-Line Summary Strip (zero nested cards, >= 13px text) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
        <div className="bg-[var(--surface-panel)] p-3.5 sm:p-5 min-w-0">
          <p className="text-label font-medium text-[var(--text-muted)] truncate">
            {mode === 'live'
              ? t('hero.stat1.live')
              : mode === 'world'
                ? t('hero.stat1.world')
                : t('hero.stat1.race')}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-6 w-24 rounded bg-[var(--surface-subtle)] animate-pulse" />
          ) : mode === 'live' ? (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {formatPoints(activePlayersCount)}
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                {t('hero.stat1.liveSub', { count: activeTournamentsCount })}
              </p>
            </>
          ) : mode === 'world' ? (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {formatPoints(totalRankedCount)}
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                {t('hero.stat1.worldSub', { code: disciplineInfo.shortLabel })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {summary?.qualifiedCount ?? 0} / 8
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                {t('hero.stat1.raceSub')}
              </p>
            </>
          )}
        </div>

        <div className="bg-[var(--surface-panel)] p-3.5 sm:p-5 min-w-0">
          <p className="text-label font-medium text-[var(--text-muted)] truncate">
            {isPointsMode ? t('hero.stat2.points') : t('hero.stat2.race')}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-6 w-24 rounded bg-[var(--surface-subtle)] animate-pulse" />
          ) : isPointsMode ? (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {tenth ? formatPoints(tenth.points) : '-'}
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                {tenth ? `#${tenth.rank} ${tenth.name}` : t('hero.stat2.pointsFallback')}
              </p>
            </>
          ) : eighth ? (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {formatPoints(eighth.points)}
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                #{eighth.rank} {eighth.name}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-heading font-bold text-[var(--text-primary)] leading-tight">
                -
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)]">
                {t('hero.stat2.raceFallback')}
              </p>
            </>
          )}
        </div>

        <div className="bg-[var(--surface-panel)] p-3.5 sm:p-5 min-w-0">
          <p className="text-label font-medium text-[var(--text-muted)] truncate">
            {mode === 'live'
              ? t('hero.stat3.live')
              : mode === 'world'
                ? t('hero.stat3.world')
                : t('hero.stat3.race')}
          </p>
          {loading && !summary ? (
            <div className="mt-2 h-6 w-28 rounded bg-[var(--surface-subtle)] animate-pulse" />
          ) : biggestClimber ? (
            <>
              <p className="mt-1 text-heading font-bold text-[var(--text-primary)] leading-tight truncate">
                {biggestClimber.name}
              </p>
              <p className="mt-1 text-label font-semibold tabular-nums text-[var(--status-up)] truncate">
                {t('hero.stat3.climberMeta', {
                  spots: biggestClimber.rankChange,
                  rank: biggestClimber.rank,
                })}
              </p>
            </>
          ) : mode === 'race' ? (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {formatPoints(totalRankedCount)}
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                {t('hero.stat3.racePoolSub', { code: disciplineInfo.shortLabel })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-heading font-bold tabular-nums text-[var(--text-primary)] leading-tight">
                {summary?.careerHighCount ?? 0}
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)] truncate">
                {t('hero.stat3.careerHighSub')}
              </p>
            </>
          )}
        </div>

        <div className="bg-[var(--surface-panel)] p-3.5 sm:p-5 min-w-0">
          <p className="text-label font-medium text-[var(--text-muted)] truncate">
            {t('hero.stat4.title')}
          </p>
          {loading && !leadingNation ? (
            <div className="mt-2 h-6 w-24 rounded bg-[var(--surface-subtle)] animate-pulse" />
          ) : leadingNation ? (
            <>
              <p className="mt-1 text-heading font-bold text-[var(--text-primary)] leading-tight flex items-center gap-2 min-w-0">
                <CountryFlag code={leadingNation.code} name={leadingNation.name} size="md" />
                <span className="truncate">
                  {getCountryName(leadingNation.code, leadingNation.name)}
                </span>
              </p>
              <p className="mt-1 text-label tabular-nums text-[var(--text-muted)] truncate">
                {t('hero.stat4.countMeta', {
                  count: leadingNation.count,
                  code: leadingNation.code,
                })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-heading font-bold text-[var(--text-primary)] leading-tight">
                -
              </p>
              <p className="mt-1 text-label text-[var(--text-muted)]">
                {t('hero.stat4.awaiting')}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
});
