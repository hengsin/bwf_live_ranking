import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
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
  getCountryFlag,
} from '../utils/countries';

interface PlayerDossierDrawerProps {
  entry: RankedEntry | null;
  discipline: DisciplineCode;
  allEntries: RankedEntry[];
  isWatched: boolean;
  onClose: () => void;
  onToggleWatchlist: (entry: RankedEntry) => void;
  onCompareWithPlayer: (entry: RankedEntry) => void;
  onSelectRival: (entry: RankedEntry) => void;
}

export function PlayerDossierDrawer({
  entry,
  discipline,
  allEntries,
  isWatched,
  onClose,
  onToggleWatchlist,
  onCompareWithPlayer,
  onSelectRival,
}: PlayerDossierDrawerProps) {
  const [profile, setProfile] = useState<PlayerProfileResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [entry, onClose]);

  useEffect(() => {
    if (!entry) {
      setProfile(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setProfile(null);

    fetch('/api/player-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        name: entry.name,
        discipline,
        countryCode: entry.countryCode,
        countryName: entry.countryName,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load live player dossier.');
        }
        setProfile(data as PlayerProfileResponse);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load player tournament form.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [entry, discipline]);

  if (!entry) return null;

  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === discipline) ?? DISCIPLINES[0];

  const leader = allEntries[0] ?? null;
  const rankAbove = allEntries.find((e) => e.rank === entry.rank - 1) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-player-name"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 transition-opacity"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{disciplineInfo.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Rank #{entry.rank}</span>
              <span aria-hidden="true">·</span>
              <span>
                {getCountryFlag(entry.countryCode)}{' '}
                {getCountryDisplayName(entry.countryCode, entry.countryName)}
              </span>
            </div>
            <h2
              id="dossier-player-name"
              className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900 leading-tight"
            >
              {entry.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player dossier"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-8 flex-1">
          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleWatchlist(entry)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                isWatched
                  ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Star
                className="h-3.5 w-3.5"
                fill={isWatched ? 'currentColor' : 'none'}
              />
              <span>{isWatched ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>

            <button
              type="button"
              onClick={() => onCompareWithPlayer(entry)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Compare Head-to-Head</span>
            </button>
          </div>

          {/* Ranking Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 border border-slate-200 rounded-xl divide-y sm:divide-y-0 divide-x divide-slate-200">
            <div className="p-4">
              <p className="text-xs text-slate-500">Ranking Points</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {entry.points > 0 ? formatPoints(entry.points) : '—'}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-slate-500">Weekly Move</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                {entry.rankChange > 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <ArrowUp className="h-4 w-4" />+{entry.rankChange}
                  </span>
                ) : entry.rankChange < 0 ? (
                  <span className="inline-flex items-center gap-1 text-[#C8102E]">
                    <ArrowDown className="h-4 w-4" />
                    {entry.rankChange}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Minus className="h-4 w-4" />0
                  </span>
                )}
              </p>
            </div>
            <div className="p-4 col-span-2 sm:col-span-1 border-t sm:border-t-0">
              <p className="text-xs text-slate-500">Career Peak</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {entry.peakRank ? `#${entry.peakRank}` : '—'}
              </p>
              {entry.peakDate && (
                <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {formatPeakDate(entry.peakDate)}
                </p>
              )}
            </div>
          </div>

          {/* Ranking Gap Context */}
          {entry.points > 0 && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-y border-slate-200 text-xs text-slate-600">
              <div>
                <span className="text-slate-400">Gap to #1: </span>
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  {leader && leader.rank !== entry.rank && leader.points > 0
                    ? `-${formatPoints(Math.max(0, leader.points - entry.points))} pts`
                    : 'Current Leader'}
                </span>
              </div>
              {rankAbove && rankAbove.points > 0 && (
                <div>
                  <span className="text-slate-400">Next spot (#{rankAbove.rank}): </span>
                  <span className="font-mono font-medium tabular-nums text-slate-900">
                    {formatPoints(Math.max(0, rankAbove.points - entry.points))} pts behind{' '}
                    {rankAbove.name}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Live Grounded Bio & Tour Results */}
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Athlete Profile & 2026 BWF World Tour Results
              </h3>
              {profile?.careerHighRank && (
                <span className="text-xs text-slate-500 shrink-0">
                  Peak: <strong className="text-slate-800">{profile.careerHighRank}</strong>
                </span>
              )}
            </div>

            {loading && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
                  <div className="h-4 w-5/6 rounded bg-slate-100 animate-pulse" />
                </div>
                <div className="space-y-2 pt-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-12 w-full rounded-lg bg-slate-100 animate-pulse" />
                  ))}
                </div>
              </div>
            )}

            {error && !loading && (
              <div className="p-4 rounded-lg border border-red-200 bg-red-50/50 flex items-start gap-3 text-sm text-slate-700">
                <AlertCircle className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}

            {profile && !loading && (
              <div className="space-y-6">
                <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
                  {profile.partnerProfiles && profile.partnerProfiles.length >= 2 ? (
                    <div className="space-y-3">
                      {profile.partnerProfiles.map((partner) => (
                        <div
                          key={partner.name}
                          className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-semibold text-slate-900 text-sm">
                              {partner.name}
                            </h4>
                            {partner.wikiUrl && (
                              <a
                                href={partner.wikiUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#C8102E] transition-colors shrink-0"
                              >
                                <span>Bio</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          <p className="text-sm text-slate-600 leading-relaxed">
                            {partner.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p>{profile.summary}</p>
                  )}
                  {profile.tourSummary && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-900">Tour Summary: </span>
                      {profile.tourSummary}
                    </p>
                  )}
                  {profile.playingStyle && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-900">Playing Style: </span>
                      {profile.playingStyle}
                    </p>
                  )}
                  {profile.aiError && (
                    <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/70 flex items-start gap-2.5 text-xs text-amber-900">
                      <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <p>{profile.aiError}</p>
                    </div>
                  )}
                </div>

                {/* Recent 2026 Tournaments */}
                {profile.recentTournaments.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-medium text-slate-500">
                      2026 BWF World Tour Finishes
                    </h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {profile.recentTournaments.map((t, idx) => (
                        <div
                          key={`${t.tournament}-${idx}`}
                          className="px-4 py-3 flex items-center justify-between gap-4 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">
                              {t.tournament}
                            </p>
                            <p className="text-xs text-slate-500">
                              {t.level}
                              {t.date ? ` · ${t.date}` : ''}
                            </p>
                          </div>
                          <span
                            className={`font-mono text-xs font-semibold whitespace-nowrap shrink-0 ${
                              t.result.toLowerCase().includes('win')
                                ? 'text-emerald-700'
                                : t.result.toLowerCase().includes('runner')
                                  ? 'text-[#C8102E]'
                                  : 'text-slate-700'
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
                    <h4 className="text-xs font-medium text-slate-500">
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
                            className="text-slate-800 hover:text-[#C8102E] underline decoration-slate-300 underline-offset-4 transition-colors"
                          >
                            {matched.name} (#{matched.rank})
                          </button>
                        ) : (
                          <span key={rivalName} className="text-slate-600">
                            {rivalName}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Verified Sources */}
                {profile.sources.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-1.5">
                    <p className="text-xs text-slate-400">Verified Sources</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {profile.sources.map((source) => (
                        <a
                          key={source.uri}
                          href={source.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#C8102E] transition-colors"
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
