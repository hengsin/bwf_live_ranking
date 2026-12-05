import { useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, ExternalLink, FileText } from 'lucide-react';
import type { CurrentWeekResponse } from '../types/rankings';
import { formatPoints } from '../utils/countries';

interface CurrentWeekTournamentsProps {
  data: CurrentWeekResponse | null;
  loading: boolean;
  isMobile?: boolean;
}

const ROUND_COLUMNS = ['Winner', 'Finalist', '3–4 (SF)', '5–8 (QF)', '9–16', '17–32', '33–64'];

export function CurrentWeekTournaments({
  data,
  loading,
  isMobile = false,
}: CurrentWeekTournamentsProps) {
  const [showSpecTable, setShowSpecTable] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  if (loading && !data) {
    return (
      <section
        aria-label="Current Week BWF Tournaments"
        className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl p-4 sm:p-5 space-y-2.5 broadcast-panel"
      >
        <div className="h-4 w-56 rounded bg-slate-100 dark:bg-[#1a2236] animate-pulse" />
      </section>
    );
  }

  if (!data) return null;

  const hasExpandedBody = isExpanded || (!isMobile && showSpecTable && data.pointsTable.length > 0);

  return (
    <section
      aria-label="Current Week BWF Tournaments"
      className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl overflow-hidden broadcast-panel"
    >
      {/* Header Bar */}
      {isMobile ? (
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 active:bg-[#f8faff] dark:active:bg-[#161d2f] transition-colors"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <Calendar className="h-4 w-4 text-indigo-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Current Week · {data.weekDisplay}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {data.tournaments.length} graded events · {formatPoints(data.totalMatchesProcessed)} live matches
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
            <span>{isExpanded ? 'Hide' : 'Events'}</span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            )}
          </span>
        </button>
      ) : (
        <div
          className={`px-4 sm:px-6 py-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between ${
            hasExpandedBody ? 'border-b border-slate-200 dark:border-[#222a3f]' : ''
          }`}
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <Calendar className="h-4 w-4 text-indigo-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              <span>Current Tournament Week</span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{data.weekDisplay}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Mon {data.weekStart} to Sun {data.weekEnd} · {data.tournaments.length} graded senior events ·{' '}
              {formatPoints(data.totalMatchesProcessed)} live matches scored ({data.specVersion})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
            <a
              href={data.bwfCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
            >
              <span>BWF {data.year} Calendar</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>

            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>

            <a
              href={data.specUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span>V6.0 Spec PDF</span>
            </a>

            <button
              type="button"
              onClick={() => setShowSpecTable((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-[#f8fafc] dark:bg-[#161c2d] border border-slate-200 dark:border-[#222a3f] hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
            >
              <span>V6.0 Points Table</span>
              {showSpecTable ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-[#f8fafc] dark:bg-[#161c2d] border border-slate-200 dark:border-[#222a3f] hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] hover:text-indigo-700 dark:hover:text-indigo-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
            >
              <span>{isExpanded ? 'Hide Events' : 'Show Events'}</span>
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Expanded Controls Bar */}
      {isMobile && isExpanded && (
        <div className="px-4 py-2.5 border-t border-b border-slate-200 dark:border-[#222a3f] bg-[#f8fafc] dark:bg-[#0c101b] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <a
              href={data.bwfCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300"
            >
              <span>Calendar</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <a
              href={data.specUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300"
            >
              <FileText className="h-3 w-3" />
              <span>V6.0 Spec</span>
            </a>
          </div>
          <button
            type="button"
            onClick={() => setShowSpecTable((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161c2d] border border-slate-200 dark:border-[#222a3f] rounded-md"
          >
            <span>Points Table</span>
            {showSpecTable ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}

      {/* Expandable BWF Section 5.3.3.1 (26 April 2026 V6.0) Points Matrix */}
      {(!isMobile || isExpanded) && showSpecTable && data.pointsTable.length > 0 && (
        <div
          className={`${
            isExpanded ? 'border-b border-slate-200 dark:border-[#222a3f]' : ''
          } bg-[#f8fafd] dark:bg-[#0c101b] px-4 sm:px-6 py-4 space-y-3`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Official BWF Section 5.3.3.1 Points Distribution (In Force: 26 April 2026, V6.0)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              52-week rolling window · Best 10 graded tournaments count (Clauses 5.1 & 5.2)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#222a3f] text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">BWF Grade & Level</th>
                  {ROUND_COLUMNS.map((col) => (
                    <th key={col} className="py-2 px-2.5 text-right font-medium whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-[#222a3f]/80 font-mono tabular-nums">
                {data.pointsTable.map((row) => (
                  <tr key={row.gradeCode} className="hover:bg-white/80 dark:hover:bg-[#161d2f]">
                    <td className="py-1.5 pr-4 font-sans text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                      {row.levelLabel}
                    </td>
                    {row.points.slice(0, 7).map((pts, idx) => (
                      <td
                        key={idx}
                        className={`py-1.5 px-2.5 text-right whitespace-nowrap ${
                          idx === 0
                            ? 'font-semibold text-slate-900 dark:text-slate-50'
                            : 'text-slate-600 dark:text-slate-400'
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
      {isExpanded &&
        (data.tournaments.length === 0 ? (
          <div className="px-4 sm:px-6 py-5 sm:py-6 text-sm text-slate-500 dark:text-slate-400">
            No BWF senior graded tournaments are scheduled during {data.weekDisplay}.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#222a3f]/80">
            {data.tournaments.map((t) => (
              <div
                key={t.id}
                className="px-4 sm:px-6 py-3 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between hover:bg-[#f8faff] dark:hover:bg-[#161d2f] transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {t.name}
                    </span>
                    <span className="text-xs font-semibold text-indigo-700 dark:text-cyan-400 whitespace-nowrap">
                      {t.levelLabel}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        t.status === 'Completed'
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>{t.startDate} – {t.endDate}</span>
                    {t.host && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans">{t.host}</span>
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

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs shrink-0">
                  <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span className="text-slate-400 dark:text-slate-500 font-sans mr-1">W / F / SF:</span>
                    <strong className="text-slate-900 dark:text-slate-50">{formatPoints(t.winnerPoints)}</strong>
                    <span className="text-slate-400 dark:text-slate-500"> / </span>
                    <span>{formatPoints(t.runnerUpPoints)}</span>
                    <span className="text-slate-400 dark:text-slate-500"> / </span>
                    <span>{formatPoints(t.semiPoints)}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <a
                      href={t.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-indigo-700 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors whitespace-nowrap"
                    >
                      <span>Live Results</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                    <a
                      href={t.bwfResultsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.bwfResultsUrl}
                      className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors whitespace-nowrap"
                    >
                      <span>BWF URL</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
    </section>
  );
}
