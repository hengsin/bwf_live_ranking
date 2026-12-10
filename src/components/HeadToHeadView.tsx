import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeftRight, ExternalLink, RefreshCw } from 'lucide-react';
import shuttleDetailImg from '../assets/images/bwf_shuttle_detail_1795925425321.webp';
import { DISCIPLINES } from '../types/rankings';
import type {
  DisciplineCode,
  HeadToHeadResponse,
  RankedEntry,
} from '../types/rankings';
import {
  formatPoints,
  safeExternalHref,
} from '../utils/countries';
import { useI18n } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';
import { apiFetch } from '../utils/apiFetch';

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
  const { t, getDisciplineLabel, getCountryName, formatPeakDate } = useI18n();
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

  const disciplineLabel = getDisciplineLabel(discipline);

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
        throw new Error(data.error || t('h2h.fetchError'));
      }
      setH2h(data as HeadToHeadResponse);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : t('h2h.fetchError'),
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
  const deepRunsA =
    (playerA?.seasonTitles ?? 0) + (playerA?.seasonFinals ?? 0) + (playerA?.seasonSemis ?? 0);
  const deepRunsB =
    (playerB?.seasonTitles ?? 0) + (playerB?.seasonFinals ?? 0) + (playerB?.seasonSemis ?? 0);
  const maxDeepRuns = Math.max(deepRunsA, deepRunsB, 1);

  return (
    <section aria-label={t('h2h.sectionAria')} className="space-y-6">
      {/* Compact Editorial Matchup Header (starts directly with <h1>, zero eyebrow) */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#08120e]">
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2px] z-20 bg-[#2bd498]"
        />
        {!imageFailed ? (
          <img
            src={shuttleDetailImg}
            alt={t('h2h.shuttleAlt')}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-r from-[#08120e] to-[#0f241c]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#08120e]/92 via-[#0a1712]/80 to-[#0b231b]/45"
        />

        <div className="relative z-10 p-4 sm:p-7 flex flex-col gap-4 sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <h1 className="font-display text-[clamp(2rem,3.8vw,3rem)] font-extrabold tracking-[-0.025em] text-white leading-[0.98]">
              {playerA && playerB
                ? `${playerA.name} vs ${playerB.name}`
                : t('h2h.selectTwo')}
            </h1>
            <p className="text-label text-[#c3d2ca]">
              {t('h2h.subtitle', { discipline: disciplineLabel })}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={t('h2h.disciplineAria')}
            className="grid grid-cols-5 sm:inline-flex items-center gap-1 bg-black/35 border border-white/15 p-1 rounded-lg backdrop-blur-xs w-full sm:w-auto sm:self-start"
          >
            {DISCIPLINES.map((d) => {
              const isSelected = d.code === discipline;
              return (
                <button
                  key={d.code}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onChangeDiscipline(d.code)}
                  className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 text-label tabular-nums font-semibold rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white ${
                    isSelected
                      ? 'bg-[#2bd498] text-[#062017]'
                      : 'text-[#d3e0d9] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {d.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Player Selectors & Metric Comparison */}
      {entries.length < 2 ? (
        <div className="court-panel rounded-xl p-8 sm:p-10 text-center text-body text-[var(--text-muted)]">
          {t('h2h.loadingStandings', { discipline: disciplineLabel })}
        </div>
      ) : (
        playerA &&
        playerB && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Left 7 Cols: Side-by-Side Quantitative Court Breakdown */}
            <div className="lg:col-span-7 court-panel rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="compare-player-a"
                    className="block text-label font-semibold text-[var(--accent-court-ink)]"
                  >
                    {t('h2h.competitorA')}
                  </label>
                  <select
                    id="compare-player-a"
                    value={playerA.id}
                    onChange={(e) => onChangeSelectedIds([e.target.value, playerB.id])}
                    className="w-full h-11 sm:h-10 px-3 text-base sm:text-label font-medium bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                  >
                    {entries.map((e) => (
                      <option key={e.id} value={e.id} disabled={e.id === playerB.id}>
                        #{e.rank} {e.name} ({e.countryCode})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => onChangeSelectedIds([playerB.id, playerA.id])}
                  aria-label={t('h2h.swapAria')}
                  className="inline-flex items-center justify-center h-10 w-full sm:w-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="compare-player-b"
                    className="block text-label font-semibold text-[var(--accent-rival)]"
                  >
                    {t('h2h.competitorB')}
                  </label>
                  <select
                    id="compare-player-b"
                    value={playerB.id}
                    onChange={(e) => onChangeSelectedIds([playerA.id, e.target.value])}
                    className="w-full h-11 sm:h-10 px-3 text-base sm:text-label font-medium bg-[var(--surface-panel)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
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
              <div className="grid grid-cols-2 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                <div className="p-3.5 sm:p-5 min-w-0">
                  <p className="text-label text-[var(--text-muted)] flex items-center gap-1.5 min-w-0">
                    <CountryFlag
                      code={playerA.countryCode}
                      name={playerA.countryName}
                      size="sm"
                    />
                    <span className="truncate">
                      {getCountryName(playerA.countryCode, playerA.countryName)}
                    </span>
                  </p>
                  <p className="mt-1 font-display text-heading sm:text-2xl font-bold text-[var(--text-primary)] truncate">
                    {playerA.name}
                  </p>
                  <p className="mt-1 tabular-nums text-label text-[var(--accent-court-ink)] font-semibold truncate">
                    {t('h2h.rankMeta', { rank: playerA.rank })}
                    {playerA.peakRank ? t('h2h.peakMeta', { rank: playerA.peakRank }) : ''}
                  </p>
                </div>
                <div className="p-3.5 sm:p-5 text-right min-w-0">
                  <p className="text-label text-[var(--text-muted)] flex items-center justify-end gap-1.5 min-w-0">
                    <span className="truncate">
                      {getCountryName(playerB.countryCode, playerB.countryName)}
                    </span>
                    <CountryFlag
                      code={playerB.countryCode}
                      name={playerB.countryName}
                      size="sm"
                    />
                  </p>
                  <p className="mt-1 font-display text-heading sm:text-2xl font-bold text-[var(--text-primary)] truncate">
                    {playerB.name}
                  </p>
                  <p className="mt-1 tabular-nums text-label text-[var(--accent-rival)] font-semibold truncate">
                    {t('h2h.rankMeta', { rank: playerB.rank })}
                    {playerB.peakRank ? t('h2h.peakMeta', { rank: playerB.peakRank }) : ''}
                  </p>
                </div>
              </div>

              {/* Mirrored Court-Net Quantitative Bars */}
              <div className="p-5 space-y-5">
                {[
                  {
                    label: t('h2h.metric.points'),
                    valA: playerA.points > 0 ? formatPoints(playerA.points) : '-',
                    valB: playerB.points > 0 ? formatPoints(playerB.points) : '-',
                    pctA: Math.round((playerA.points / maxPoints) * 100),
                    pctB: Math.round((playerB.points / maxPoints) * 100),
                  },
                  {
                    label: t('h2h.metric.titles'),
                    valA: String(playerA.seasonTitles),
                    valB: String(playerB.seasonTitles),
                    pctA: Math.round((playerA.seasonTitles / maxTitles) * 100),
                    pctB: Math.round((playerB.seasonTitles / maxTitles) * 100),
                  },
                  {
                    label: t('h2h.metric.deepRuns'),
                    valA: String(deepRunsA),
                    valB: String(deepRunsB),
                    pctA: Math.round((deepRunsA / maxDeepRuns) * 100),
                    pctB: Math.round((deepRunsB / maxDeepRuns) * 100),
                  },
                ].map((metric) => (
                  <div key={metric.label} className="space-y-2">
                    <div className="flex items-center justify-between text-label">
                      <span className="font-bold tabular-nums text-[var(--text-primary)]">
                        {metric.valA}
                      </span>
                      <span className="text-[var(--text-muted)] font-medium">{metric.label}</span>
                      <span className="font-bold tabular-nums text-[var(--text-primary)]">
                        {metric.valB}
                      </span>
                    </div>
                    <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-2">
                      <div className="h-2.5 bg-[var(--surface-subtle)] rounded-l-full overflow-hidden flex justify-end">
                        <div
                          className="h-full bg-[var(--accent-court)] rounded-l-full transition-[width] duration-200"
                          style={{ width: `${metric.pctA}%` }}
                        />
                      </div>
                      <div aria-hidden="true" className="h-4 w-px bg-[var(--border-strong)]" />
                      <div className="h-2.5 bg-[var(--surface-subtle)] rounded-r-full overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent-rival)] rounded-r-full transition-[width] duration-200"
                          style={{ width: `${metric.pctB}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}

                {/* Career Peak Dates */}
                <div className="pt-4 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-4 text-label text-[var(--text-muted)]">
                  <div>
                    <span>{t('h2h.peakDate')}</span>
                    <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {playerA.peakDate ? formatPeakDate(playerA.peakDate) : '-'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span>{t('h2h.peakDate')}</span>
                    <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                      {playerB.peakDate ? formatPeakDate(playerB.peakDate) : '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Official Head-to-Head Brief */}
            <div className="lg:col-span-5 court-panel rounded-xl p-5 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-body font-bold text-[var(--text-primary)]">
                  {t('h2h.matchupOverview')}
                </h2>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fetchComparison(playerA, playerB)}
                  className="inline-flex items-center gap-1.5 text-label font-semibold text-[var(--accent-court-ink)] hover:text-[var(--accent-court)] disabled:opacity-50 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  />
                  <span>{t('h2h.reload')}</span>
                </button>
              </div>

              {loading && (
                <div className="space-y-3 py-2">
                  <div className="h-8 w-48 rounded bg-[var(--surface-subtle)] animate-pulse" />
                  <div className="h-4 w-full rounded bg-[var(--surface-subtle)] animate-pulse" />
                  <div className="h-4 w-5/6 rounded bg-[var(--surface-subtle)] animate-pulse" />
                  <div className="h-14 w-full rounded bg-[var(--surface-subtle)] animate-pulse mt-3" />
                </div>
              )}

              {error && !loading && (
                <div className="p-4 rounded-lg border border-[var(--status-down)]/30 bg-[var(--status-down-soft)] flex items-start gap-2.5 text-body text-[var(--text-primary)]">
                  <AlertCircle className="h-4 w-4 text-[var(--status-down)] shrink-0 mt-1" aria-hidden="true" />
                  <p>{error}</p>
                </div>
              )}

              {h2h && !loading && (
                <div className="space-y-5">
                  <div>
                    <p className="text-label text-[var(--text-muted)]">
                      {t('h2h.snapshot')}
                    </p>
                    <p className="mt-1 font-display text-heading sm:text-2xl font-bold text-[var(--text-primary)]">
                      {h2h.overallRecord}
                    </p>
                  </div>

                  <p className="text-body text-[var(--text-secondary)] leading-relaxed max-w-[65ch]">
                    {h2h.tacticalSummary}
                  </p>

                  {h2h.recentMeetings.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-label font-semibold text-[var(--text-muted)]">
                        {t('h2h.recentEncounters')}
                      </h3>
                      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                        {h2h.recentMeetings.map((m, idx) => (
                          <div
                            key={`${m.tournament}-${idx}`}
                            className="py-2.5 text-label space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-primary)] truncate">
                                {m.tournament}
                              </span>
                              <span className="tabular-nums text-[var(--text-muted)] shrink-0">
                                {m.year}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                              <span className="truncate">{t('h2h.winner', { name: m.winner })}</span>
                              <span className="tabular-nums font-semibold text-[var(--text-primary)] shrink-0">
                                {m.score}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {h2h.sources.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                      <p className="text-compact text-[var(--text-muted)]">{t('h2h.sources')}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {h2h.sources.slice(0, 3).map((src) => {
                          const href = safeExternalHref(src.uri);
                          if (!href) return null;
                          return (
                            <a
                              key={src.uri}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-label text-[var(--text-secondary)] hover:text-[var(--accent-court)] transition-colors duration-150"
                            >
                              <span className="max-w-[180px] truncate">{src.title}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          );
                        })}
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
