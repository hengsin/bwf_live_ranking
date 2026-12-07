import { useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Minus, Trash2 } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, WatchlistItem } from '../types/rankings';
import { formatPoints } from '../utils/countries';
import { useI18n } from '../lib/i18n';
import { CountryFlag } from './CountryFlag';
import { ShuttleMark } from './ShuttleMark';

interface WatchlistViewProps {
  items: WatchlistItem[];
  isMobile?: boolean;
  onRemoveItem: (id: string) => void;
  onJumpToDiscipline: (discipline: DisciplineCode) => void;
  onBrowseRankings: () => void;
}

export function WatchlistView({
  items,
  isMobile = false,
  onRemoveItem,
  onJumpToDiscipline,
  onBrowseRankings,
}: WatchlistViewProps) {
  const { t, getDisciplineLabel, getCountryName, formatRelativeTime } = useI18n();
  const [disciplineFilter, setDisciplineFilter] = useState<'ALL' | DisciplineCode>('ALL');
  const tableCaptionId = useId();

  const presentDisciplines = useMemo(() => {
    const set = new Set(items.map((item) => item.discipline));
    return DISCIPLINES.filter((d) => set.has(d.code));
  }, [items]);

  const effectiveFilter =
    disciplineFilter === 'ALL' || presentDisciplines.some((d) => d.code === disciplineFilter)
      ? disciplineFilter
      : 'ALL';

  const visibleItems = useMemo(
    () =>
      effectiveFilter === 'ALL'
        ? items
        : items.filter((item) => item.discipline === effectiveFilter),
    [items, effectiveFilter],
  );

  if (items.length === 0) {
    return (
      <section className="court-panel rounded-xl px-5 sm:px-8 py-12 sm:py-16 text-center max-w-2xl mx-auto">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--accent-court-soft)] border border-[var(--border-subtle)]">
          <ShuttleMark className="h-9 w-9" />
        </div>
        <h1 className="mt-5 font-display text-[clamp(2rem,3.5vw,2.75rem)] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
          {t('watchlist.emptyTitle')}
        </h1>
        <p className="mt-3 text-body text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
          {t('watchlist.emptyDesc')}
        </p>
        <button
          type="button"
          onClick={onBrowseRankings}
          className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <span>{t('watchlist.browseStandings')}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section aria-label={t('watchlist.sectionAria')} className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(2rem,3.8vw,3rem)] font-extrabold tracking-[-0.025em] text-[var(--text-primary)] leading-[0.98]">
            {t('watchlist.title')}
          </h1>
          <p className="mt-1.5 text-label sm:text-body text-[var(--text-muted)]">
            {t('watchlist.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {presentDisciplines.length > 1 && (
            <div
              role="tablist"
              aria-label={t('watchlist.filterAria')}
              className="inline-flex items-center p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveFilter === 'ALL'}
                onClick={() => setDisciplineFilter('ALL')}
                className={`px-2.5 py-1 rounded-md text-label font-semibold transition-colors duration-150 ${
                  effectiveFilter === 'ALL'
                    ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-muted)] border border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                {t('watchlist.all')}
              </button>
              {presentDisciplines.map((d) => (
                <button
                  key={d.code}
                  type="button"
                  role="tab"
                  aria-selected={effectiveFilter === d.code}
                  onClick={() => setDisciplineFilter(d.code)}
                  className={`px-2.5 py-1 rounded-md text-label tabular-nums font-semibold transition-colors duration-150 ${
                    effectiveFilter === d.code
                      ? 'bg-[var(--surface-segment)] text-[var(--accent-court-ink)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-muted)] border border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  {d.shortLabel}
                </button>
              ))}
            </div>
          )}

          <span className="tabular-nums text-label font-medium text-[var(--text-muted)]">
            {t('watchlist.trackedCount', {
              count: visibleItems.length,
              unit: visibleItems.length === 1 ? t('watchlist.entrySingular') : t('watchlist.entryPlural'),
            })}
          </span>
        </div>
      </div>

      {isMobile ? (
        <div className="court-panel rounded-xl overflow-hidden divide-y divide-[var(--border-subtle)]">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              onClick={() => onJumpToDiscipline(item.discipline)}
              className="px-3.5 py-3 min-h-[68px] flex items-center gap-3 active:bg-[var(--surface-row-hover)] transition-colors duration-150 cursor-pointer"
            >
              <div className="w-11 shrink-0 text-center tabular-nums">
                <div
                  className={`text-body font-bold leading-tight ${
                    item.rank === 1
                      ? 'text-[var(--accent-gold)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  #{item.rank}
                </div>
                <div className="mt-0.5 text-compact leading-none">
                  {item.rankChange > 0 ? (
                    <span className="inline-flex items-center font-semibold text-[var(--status-up)]">
                      <ArrowUp className="h-3 w-3" aria-hidden="true" />+{item.rankChange}
                    </span>
                  ) : item.rankChange < 0 ? (
                    <span className="inline-flex items-center font-semibold text-[var(--status-down)]">
                      <ArrowDown className="h-3 w-3" aria-hidden="true" />
                      {item.rankChange}
                    </span>
                  ) : (
                    <span className="text-[var(--text-muted)]">-</span>
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onJumpToDiscipline(item.discipline);
                  }}
                  className="text-left text-body font-semibold text-[var(--text-primary)] leading-snug truncate max-w-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] rounded"
                >
                  {item.name}
                </button>
                <div className="mt-0.5 flex items-center gap-1.5 text-compact text-[var(--text-muted)]">
                  <span className="tabular-nums font-semibold text-[var(--accent-court-ink)]">
                    {item.discipline}
                  </span>
                  <span aria-hidden="true">·</span>
                  <CountryFlag code={item.countryCode} name={item.countryName} size="xs" />
                  <span className="font-semibold text-[var(--text-secondary)]">{item.countryCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{formatRelativeTime(item.updatedAt)}</span>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-1">
                <span className="text-body font-bold tabular-nums text-[var(--text-primary)]">
                  {formatPoints(item.points)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(item.id);
                  }}
                  aria-label={t('table.removeWatchlistAria', { name: item.name })}
                  className="min-h-[44px] min-w-[40px] -mr-1.5 inline-flex items-center justify-center text-[var(--text-muted)] active:text-[var(--status-down)] active:bg-[var(--status-down-soft)] rounded-lg transition-colors duration-150"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="court-panel rounded-xl overflow-hidden">
          <div
            role="region"
            aria-labelledby={tableCaptionId}
            tabIndex={0}
            className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
          >
            <table className="w-full text-left border-collapse">
              <caption id={tableCaptionId} className="sr-only">
                {t('watchlist.tableCaption')}
              </caption>
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-label font-semibold text-[var(--text-muted)]">
                  <th scope="col" className="py-3 pl-6 pr-3 w-24">
                    {t('watchlist.col.discipline')}
                  </th>
                  <th scope="col" className="py-3 px-3 w-20">
                    {t('watchlist.col.rank')}
                  </th>
                  <th scope="col" className="py-3 px-3 w-24">
                    {t('watchlist.col.move')}
                  </th>
                  <th scope="col" className="py-3 px-3">
                    {t('watchlist.col.playerOrPair')}
                  </th>
                  <th scope="col" className="py-3 px-3">
                    {t('watchlist.col.nation')}
                  </th>
                  <th scope="col" className="py-3 px-3 text-right">
                    {t('watchlist.col.points')}
                  </th>
                  <th scope="col" className="py-3 px-3 text-right hidden md:table-cell">
                    {t('watchlist.col.lastSynced')}
                  </th>
                  <th scope="col" className="py-3 pl-3 pr-6 text-right w-24">
                    {t('watchlist.col.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-body">
                {visibleItems.map((item) => {
                  const discLabel = getDisciplineLabel(item.discipline);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--surface-row-hover)] transition-colors duration-100"
                    >
                      <td className="py-3.5 pl-6 pr-3 tabular-nums text-label font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToDiscipline(item.discipline)}
                          className="text-[var(--accent-court-ink)] hover:text-[var(--accent-court)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                          aria-label={t('watchlist.openDisciplineAria', { discipline: discLabel })}
                        >
                          {item.discipline}
                        </button>
                      </td>
                      <td
                        className={`py-3.5 px-3 font-bold tabular-nums ${
                          item.rank === 1
                            ? 'text-[var(--accent-gold)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        #{item.rank}
                      </td>
                      <td className="py-3.5 px-3 text-label tabular-nums whitespace-nowrap">
                        {item.rankChange > 0 ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-up)]">
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />+{item.rankChange}
                          </span>
                        ) : item.rankChange < 0 ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-down)]">
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            {item.rankChange}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />0
                          </span>
                        )}
                      </td>
                      <th scope="row" className="py-3.5 px-3 font-semibold text-left text-[var(--text-primary)]">
                        <button
                          type="button"
                          onClick={() => onJumpToDiscipline(item.discipline)}
                          className="text-left hover:text-[var(--accent-court)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded"
                        >
                          {item.name}
                        </button>
                      </th>
                      <td className="py-3.5 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                        <div className="flex items-center gap-2">
                          <CountryFlag
                            code={item.countryCode}
                            name={item.countryName}
                            size="md"
                          />
                          <span className="text-label font-semibold text-[var(--text-primary)]">
                            {item.countryCode}
                          </span>
                          <span className="text-label text-[var(--text-muted)] hidden sm:inline">
                            {getCountryName(item.countryCode, item.countryName)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold tabular-nums text-[var(--text-primary)]">
                        {formatPoints(item.points)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-label tabular-nums text-[var(--text-muted)] hidden md:table-cell">
                        {formatRelativeTime(item.updatedAt)}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={t('table.removeWatchlistAria', { name: item.name })}
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-down)] hover:bg-[var(--status-down-soft)] rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
