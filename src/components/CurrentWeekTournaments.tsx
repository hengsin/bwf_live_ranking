import { useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import type { CurrentWeekResponse } from '../types/rankings';
import { formatPoints, safeExternalHref } from '../utils/countries';
import { useI18n } from '../lib/i18n';

interface CurrentWeekTournamentsProps {
  data: CurrentWeekResponse | null;
  loading: boolean;
  isMobile?: boolean;
}

type DisclosurePanel = 'none' | 'events' | 'points';

export function CurrentWeekTournaments({
  data,
  loading,
  isMobile = false,
}: CurrentWeekTournamentsProps) {
  const { t, translateTournamentStatus, translateWeekLabel } = useI18n();
  const [activePanel, setActivePanel] = useState<DisclosurePanel>('none');
  const [selectedPointsYear, setSelectedPointsYear] = useState<'2026' | '2027' | null>(null);

  const roundColumns = [
    t('week.col.winner'),
    t('week.col.finalist'),
    t('week.col.sf'),
    t('week.col.qf'),
    '9-16',
    '17-32',
    '33-64',
  ];

  if (loading && !data) {
    return (
      <section
        aria-label={t('week.sectionAria')}
        className="court-panel rounded-xl p-4 sm:p-5"
      >
        <div className="h-5 w-60 rounded bg-[var(--surface-subtle)] animate-pulse" />
      </section>
    );
  }

  if (!data) return null;

  const calendarYear = Math.max(2027, data.year);
  const calendarHref = safeExternalHref(
    `https://corporate.bwfbadminton.com/events/calendar/${calendarYear}/remaining/0/-1/`,
  );
  const defaultPointsYear: '2026' | '2027' = data.year >= 2027 ? '2027' : '2026';
  const activePointsYear = selectedPointsYear ?? defaultPointsYear;
  const activePointsRows =
    activePointsYear === '2027'
      ? (data.pointsTable2027 ?? data.pointsTable)
      : (data.pointsTable2026 ?? data.pointsTable);
  const togglePanel = (panel: 'events' | 'points') => {
    setActivePanel((prev) => (prev === panel ? 'none' : panel));
  };
  const isExpanded = activePanel !== 'none';

  const localizedWeek = translateWeekLabel(data.weekDisplay);

  return (
    <section
      aria-label={t('week.sectionAria')}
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
              <span className="truncate">{t('week.mobileTitle', { week: localizedWeek })}</span>
            </div>
            <p className="text-label text-[var(--text-muted)] tabular-nums truncate">
              {t('week.mobileMeta', {
                events: data.tournaments.length,
                matches: formatPoints(data.totalMatchesProcessed),
              })}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-label font-semibold text-[var(--accent-court-ink)] shrink-0">
            <span>{isExpanded ? t('week.hide') : t('week.events')}</span>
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
              <span>{t('week.desktopTitle')}</span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
              <span className="tabular-nums text-[var(--text-secondary)]">{localizedWeek}</span>
            </div>
            <p className="text-label text-[var(--text-muted)] tabular-nums">
              {t('week.desktopMeta', {
                start: data.weekStart,
                end: data.weekEnd,
                events: data.tournaments.length,
                matches: formatPoints(data.totalMatchesProcessed),
              })}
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
                  <span>{t('week.bwfCalendar', { year: calendarYear })}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
                <span className="tabular-nums">
                  {t('week.eventsCount', { count: data.tournaments.length })}
                </span>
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
                <span>{t('week.pointsTable')}</span>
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
                <span>{t('week.bwfCalendar', { year: calendarYear })}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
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
              {t('week.events')}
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
              {t('week.pointsTable')}
            </button>
          </div>
        </div>
      )}

      {/* Expandable Official BWF Points Matrix */}
      {activePanel === 'points' && activePointsRows.length > 0 && (
        <div className="bg-[var(--surface-subtle)] px-4 sm:px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-label font-semibold text-[var(--text-primary)]">
                {t('week.pointsTitle')} ({activePointsYear})
              </h2>
              <p className="text-compact text-[var(--text-muted)]">
                {t('week.pointsSubtitle')}
                {' · '}
                {activePointsYear === '2027'
                  ? 'Effective 1 Jan 2027 · WTF Group 3rd: 10,050 · 4th: 8,800 · Olympics 3rd: 12,850 / 4th: 11,600'
                  : '26 Apr 2026 V6.0 · WTF Group 3rd: 8,900 · 4th: 7,800 · Olympics 3rd: 11,500 / 4th: 10,500'}
              </p>
            </div>
            <div
              role="group"
              aria-label="Points table rule year"
              className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-label shrink-0"
            >
              {(['2026', '2027'] as const).map((yr) => {
                const isSelected = activePointsYear === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedPointsYear(yr)}
                    className={`px-3 py-1 rounded-md font-semibold tabular-nums transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                      isSelected
                        ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t('week.pointsMatrixAria')}>
            <table className="w-full text-left border-collapse text-label">
              <caption className="sr-only">
                {t('week.pointsCaption')} ({activePointsYear})
              </caption>
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    {t('week.gradeAndLevel')}
                  </th>
                  {roundColumns.map((col) => (
                    <th key={col} scope="col" className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                {activePointsRows.map((row) => (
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
            {t('week.noEvents', { week: localizedWeek })}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.tournaments.map((item) => {
              const sourceHref = safeExternalHref(item.sourceUrl);
              const bwfHref = safeExternalHref(item.bwfResultsUrl);
              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-6 py-3.5 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between hover:bg-[var(--surface-row-hover)] transition-colors duration-150"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-body font-semibold text-[var(--text-primary)] truncate">
                        {item.name}
                      </span>
                      <span className="text-label font-semibold text-[var(--accent-court-ink)] whitespace-nowrap">
                        {item.levelLabel}
                      </span>
                      <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                      <span
                        className={`text-label font-medium whitespace-nowrap ${
                          item.status === 'Completed' || item.status === 'Upcoming'
                            ? 'text-[var(--text-muted)]'
                            : 'text-[var(--status-up)]'
                        }`}
                      >
                        {translateTournamentStatus(item.status)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label text-[var(--text-muted)] tabular-nums">
                      <span>{t('week.dateRange', { start: item.startDate, end: item.endDate })}</span>
                      {item.host && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.host}</span>
                        </>
                      )}
                      {item.prizeMoney && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.prizeMoney}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{t('week.matchesParsed', { count: item.matchCount })}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label shrink-0">
                    <div className="tabular-nums text-[var(--text-secondary)]">
                      <span className="text-[var(--text-muted)] mr-1">{t('week.wfSf')}</span>
                      <strong className="text-[var(--text-primary)]">{formatPoints(item.winnerPoints)}</strong>
                      <span className="text-[var(--text-muted)]"> / </span>
                      <span>{formatPoints(item.runnerUpPoints)}</span>
                      <span className="text-[var(--text-muted)]"> / </span>
                      <span>{formatPoints(item.semiPoints)}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      {sourceHref && (
                        <a
                          href={sourceHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[var(--accent-court-ink)] hover:text-[var(--accent-court)] transition-colors duration-150 whitespace-nowrap"
                        >
                          <span>{t('week.liveResults')}</span>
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
                          <span>{t('week.bwfPage')}</span>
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
