import { useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, ExternalLink, FileText } from 'lucide-react';
import type { CurrentWeekResponse } from '../types/rankings';
import { formatPoints, safeExternalHref } from '../utils/countries';

interface CurrentWeekTournamentsProps {
  data: CurrentWeekResponse | null;
  loading: boolean;
  isMobile?: boolean;
}

const ROUND_COLUMNS = ['Winner', 'Finalist', '3-4 (SF)', '5-8 (QF)', '9-16', '17-32', '33-64'];

type DisclosurePanel = 'none' | 'events' | 'points';

export function CurrentWeekTournaments({
  data,
  loading,
  isMobile = false,
}: CurrentWeekTournamentsProps) {
  const [activePanel, setActivePanel] = useState<DisclosurePanel>('none');

  if (loading && !data) {
    return (
      <section
        aria-label="Current week BWF tournaments"
        className="court-panel rounded-xl p-4 sm:p-5"
      >
        <div className="h-5 w-60 rounded bg-[var(--surface-subtle)] animate-pulse" />
      </section>
    );
  }

  if (!data) return null;

  const calendarHref = safeExternalHref(data.bwfCalendarUrl);
  const specHref = safeExternalHref(data.specUrl);
  const togglePanel = (panel: 'events' | 'points') => {
    setActivePanel((prev) => (prev === panel ? 'none' : panel));
  };
  const isExpanded = activePanel !== 'none';

  return (
    <section
      aria-label="Current week BWF tournaments"
      className="court-panel rounded-xl overflow-hidden"
    >
      {/* Header Bar */}
      {isMobile ? (
        <button
          type="button"
          onClick={() => togglePanel('events')}
          aria-expanded={isExpanded}
          className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 active:bg-[var(--surface-row-hover)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 text-body font-semibold text-[var(--text-primary)]">
              <Calendar className="h-4 w-4 text-[var(--accent-court)] shrink-0" aria-hidden="true" />
              <span className="truncate">Current week · {data.weekDisplay}</span>
            </div>
            <p className="text-label text-[var(--text-muted)] tabular-nums truncate">
              {data.tournaments.length} graded events · {formatPoints(data.totalMatchesProcessed)} live matches
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-label font-semibold text-[var(--accent-court-ink)] shrink-0">
            <span>{isExpanded ? 'Hide' : 'Events'}</span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>
      ) : (
        <div
          className={`px-4 sm:px-6 py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between ${
            isExpanded ? 'border-b border-[var(--border-subtle)]' : ''
          }`}
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold text-[var(--text-primary)]">
              <Calendar className="h-4 w-4 text-[var(--accent-court)] shrink-0" aria-hidden="true" />
              <span>Current tournament week</span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
              <span className="tabular-nums text-[var(--text-secondary)]">{data.weekDisplay}</span>
            </div>
            <p className="text-label text-[var(--text-muted)] tabular-nums">
              Mon {data.weekStart} to Sun {data.weekEnd} · {data.tournaments.length} graded senior events ·{' '}
              {formatPoints(data.totalMatchesProcessed)} live matches scored
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-label shrink-0">
            <div className="flex items-center gap-3">
              {calendarHref && (
                <a
                  href={calendarHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent-court)] transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                >
                  <span>BWF {data.year} calendar</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}

              {calendarHref && specHref && (
                <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
              )}

              {specHref && (
                <a
                  href={specHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent-court)] transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>BWF spec PDF</span>
                </a>
              )}
            </div>

            {/* Connected two-panel disclosure control */}
            <div className="inline-flex items-center p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
              <button
                type="button"
                aria-expanded={activePanel === 'events'}
                onClick={() => togglePanel('events')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-[background-color,color] duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                  activePanel === 'events'
                    ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="tabular-nums">Events ({data.tournaments.length})</span>
                {activePanel === 'events' ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-expanded={activePanel === 'points'}
                onClick={() => togglePanel('points')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-[background-color,color] duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                  activePanel === 'points'
                    ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Points table</span>
                {activePanel === 'points' ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Expanded Controls Bar */}
      {isMobile && isExpanded && (
        <div className="px-4 py-2.5 border-t border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2 text-label">
          <div className="flex items-center gap-2.5">
            {calendarHref && (
              <a
                href={calendarHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]"
              >
                <span>Calendar</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            {calendarHref && specHref && (
              <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
            )}
            {specHref && (
              <a
                href={specHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>BWF spec</span>
              </a>
            )}
          </div>
          <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setActivePanel('events')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors duration-150 ${
                activePanel === 'events'
                  ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Events
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('points')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors duration-150 ${
                activePanel === 'points'
                  ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Points table
            </button>
          </div>
        </div>
      )}

      {/* Expandable Official BWF Points Matrix */}
      {activePanel === 'points' && data.pointsTable.length > 0 && (
        <div className="bg-[var(--surface-subtle)] px-4 sm:px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-label font-semibold text-[var(--text-primary)]">
              Official BWF points distribution
            </h2>
            <span className="text-compact text-[var(--text-muted)]">
              52-week rolling window · Best 10 graded tournaments count
            </span>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="BWF points distribution matrix">
            <table className="w-full text-left border-collapse text-label">
              <caption className="sr-only">
                Official BWF points awarded by tournament grade and round
              </caption>
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    BWF grade and level
                  </th>
                  {ROUND_COLUMNS.map((col) => (
                    <th key={col} scope="col" className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                {data.pointsTable.map((row) => (
                  <tr key={row.gradeCode} className="hover:bg-[var(--surface-panel)]/70 transition-colors duration-100">
                    <th scope="row" className="py-2 pr-4 text-[var(--text-primary)] font-medium whitespace-nowrap text-left">
                      {row.levelLabel}
                    </th>
                    {row.points.slice(0, 7).map((pts, idx) => (
                      <td
                        key={idx}
                        className={`py-2 px-2.5 text-right whitespace-nowrap ${
                          idx === 0
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {formatPoints(pts)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Current-Week Graded Tournament List (Flat Hairline Rows — Zero Nested Cards) */}
      {activePanel === 'events' &&
        (data.tournaments.length === 0 ? (
          <div className="px-4 sm:px-6 py-5 sm:py-6 text-body text-[var(--text-muted)]">
            No BWF senior graded tournaments are scheduled during {data.weekDisplay}.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.tournaments.map((t) => {
              const sourceHref = safeExternalHref(t.sourceUrl);
              const bwfHref = safeExternalHref(t.bwfResultsUrl);
              return (
                <div
                  key={t.id}
                  className="px-4 sm:px-6 py-3.5 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between hover:bg-[var(--surface-row-hover)] transition-colors duration-150"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-body font-semibold text-[var(--text-primary)] truncate">
                        {t.name}
                      </span>
                      <span className="text-label font-semibold text-[var(--accent-court-ink)] whitespace-nowrap">
                        {t.levelLabel}
                      </span>
                      <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                      <span
                        className={`text-label font-medium whitespace-nowrap ${
                          t.status === 'Completed'
                            ? 'text-[var(--text-muted)]'
                            : 'text-[var(--status-up)]'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label text-[var(--text-muted)] tabular-nums">
                      <span>{t.startDate} to {t.endDate}</span>
                      {t.host && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{t.host}</span>
                        </>
                      )}
                      {t.prizeMoney && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{t.prizeMoney}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{t.matchCount} matches parsed</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label shrink-0">
                    <div className="tabular-nums text-[var(--text-secondary)]">
                      <span className="text-[var(--text-muted)] mr-1">W / F / SF:</span>
                      <strong className="text-[var(--text-primary)]">{formatPoints(t.winnerPoints)}</strong>
                      <span className="text-[var(--text-muted)]"> / </span>
                      <span>{formatPoints(t.runnerUpPoints)}</span>
                      <span className="text-[var(--text-muted)]"> / </span>
                      <span>{formatPoints(t.semiPoints)}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      {sourceHref && (
                        <a
                          href={sourceHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[var(--accent-court-ink)] hover:text-[var(--accent-court)] transition-colors duration-150 whitespace-nowrap"
                        >
                          <span>Live results</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      )}
                      {bwfHref && (
                        <a
                          href={bwfHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors duration-150 whitespace-nowrap"
                        >
                          <span>BWF page</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
    </section>
  );
}
