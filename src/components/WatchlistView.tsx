import { ArrowDown, ArrowRight, ArrowUp, Minus, Star, Trash2 } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, WatchlistItem } from '../types/rankings';
import {
  formatPoints,
  formatRelativeTime,
  getCountryDisplayName,
} from '../utils/countries';
import { CountryFlag } from './CountryFlag';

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
  if (items.length === 0) {
    return (
      <section className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl broadcast-panel px-5 sm:px-6 py-12 sm:py-16 text-center max-w-2xl mx-auto">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 dark:bg-amber-400/15 text-amber-600 dark:text-amber-400 ring-1 ring-inset ring-amber-500/20 dark:ring-amber-400/25">
          <Star className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
          Your Watchlist is Empty
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          Star any player or doubles pair in the live rankings to monitor their
          position, weekly movement, and point totals in one place.
        </p>
        <button
          type="button"
          onClick={onBrowseRankings}
          className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 rounded-lg transition-colors shadow-xs"
        >
          <span>Browse Live Standings</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Saved Watchlist" className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1.5">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Tracked Players & Pairs
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Saved locally across all five BWF disciplines. Tap any entry to open its discipline standings.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {items.length} tracked {items.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {isMobile ? (
        <div className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl broadcast-panel overflow-hidden divide-y divide-slate-100 dark:divide-[#222a3f]/80">
          {items.map((item) => (
            <div
              key={item.id}
              onClick={() => onJumpToDiscipline(item.discipline)}
              className="px-3.5 py-3 min-h-[68px] flex items-center gap-3 active:bg-[#f8faff] dark:active:bg-[#161d2f] transition-colors cursor-pointer"
            >
              <div className="w-11 shrink-0 text-center font-mono tabular-nums">
                <div
                  className={`text-base font-bold leading-tight ${
                    item.rank === 1
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-900 dark:text-slate-50'
                  }`}
                >
                  #{item.rank}
                </div>
                <div className="mt-0.5 text-[11px] leading-none">
                  {item.rankChange > 0 ? (
                    <span className="inline-flex items-center font-medium text-emerald-700 dark:text-emerald-400">
                      <ArrowUp className="h-2.5 w-2.5" />+{item.rankChange}
                    </span>
                  ) : item.rankChange < 0 ? (
                    <span className="inline-flex items-center font-medium text-red-600 dark:text-rose-400">
                      <ArrowDown className="h-2.5 w-2.5" />
                      {item.rankChange}
                    </span>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">—</span>
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 leading-snug truncate">
                  {item.name}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-indigo-700 dark:text-cyan-400">
                    {item.discipline}
                  </span>
                  <span aria-hidden="true">·</span>
                  <CountryFlag code={item.countryCode} name={item.countryName} size="xs" />
                  <span className="font-mono text-slate-700 dark:text-slate-300">{item.countryCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{formatRelativeTime(item.updatedAt)}</span>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-1">
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                  {formatPoints(item.points)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(item.id);
                  }}
                  aria-label={`Remove ${item.name} from watchlist`}
                  className="min-h-[44px] min-w-[40px] -mr-1.5 inline-flex items-center justify-center text-slate-400 dark:text-slate-500 active:text-red-600 dark:active:text-rose-400 active:bg-red-50 dark:active:bg-rose-500/15 rounded-lg transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111522] border border-slate-200 dark:border-[#222a3f] rounded-xl broadcast-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#222a3f] bg-[#f8fafd] dark:bg-[#151b2c] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-3 pl-6 pr-3 w-20">
                    Discipline
                  </th>
                  <th scope="col" className="py-3 px-3 w-20">
                    Rank
                  </th>
                  <th scope="col" className="py-3 px-3 w-24">
                    Move
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Player / Pair
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Nation
                  </th>
                  <th scope="col" className="py-3 px-3 text-right">
                    Points
                  </th>
                  <th scope="col" className="py-3 px-3 text-right hidden md:table-cell">
                    Last Synced
                  </th>
                  <th scope="col" className="py-3 pl-3 pr-6 text-right w-24">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#222a3f]/80 text-sm">
                {items.map((item) => {
                  const discLabel =
                    DISCIPLINES.find((d) => d.code === item.discipline)?.label ??
                    item.discipline;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#f8faff] dark:hover:bg-[#161d2f] transition-colors"
                    >
                      <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToDiscipline(item.discipline)}
                          className="text-indigo-700 dark:text-cyan-400 hover:text-indigo-800 dark:hover:text-cyan-300 transition-colors"
                          title={`Open ${discLabel}`}
                        >
                          {item.discipline}
                        </button>
                      </td>
                      <td
                        className={`py-3.5 px-3 font-mono font-semibold tabular-nums ${
                          item.rank === 1
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-900 dark:text-slate-50'
                        }`}
                      >
                        #{item.rank}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        {item.rankChange > 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <ArrowUp className="h-3 w-3" />+{item.rankChange}
                          </span>
                        ) : item.rankChange < 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-rose-400">
                            <ArrowDown className="h-3 w-3" />
                            {item.rankChange}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                            <Minus className="h-3 w-3" />0
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-slate-900 dark:text-slate-50">
                        {item.name}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                        <div className="flex items-center gap-2">
                          <CountryFlag
                            code={item.countryCode}
                            name={item.countryName}
                            size="md"
                          />
                          <span className="font-mono text-xs text-slate-800 dark:text-slate-200">
                            {item.countryCode}
                          </span>
                          <span className="text-xs text-slate-400 dark:text-slate-500 hidden sm:inline">
                            {getCountryDisplayName(item.countryCode, item.countryName)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatPoints(item.points)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell">
                        {formatRelativeTime(item.updatedAt)}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.name} from watchlist`}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/15 rounded-md transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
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
