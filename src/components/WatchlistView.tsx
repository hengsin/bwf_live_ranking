import { ArrowDown, ArrowRight, ArrowUp, Minus, Star, Trash2 } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, WatchlistItem } from '../types/rankings';
import {
  formatPoints,
  formatRelativeTime,
  getCountryDisplayName,
  getCountryFlag,
} from '../utils/countries';

interface WatchlistViewProps {
  items: WatchlistItem[];
  onRemoveItem: (id: string) => void;
  onJumpToDiscipline: (discipline: DisciplineCode) => void;
  onBrowseRankings: () => void;
}

export function WatchlistView({
  items,
  onRemoveItem,
  onJumpToDiscipline,
  onBrowseRankings,
}: WatchlistViewProps) {
  if (items.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl px-6 py-16 text-center max-w-2xl mx-auto">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Star className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold text-slate-900">
          Your Watchlist is Empty
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Star any player or doubles pair in the live rankings table to monitor their
          position, weekly movement, and point totals in one place.
        </p>
        <button
          type="button"
          onClick={onBrowseRankings}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
        >
          <span>Browse Live Standings</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Saved Watchlist" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Tracked Players & Pairs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Saved locally across all five BWF disciplines. Click any discipline to open full live standings.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500">
          {items.length} tracked {items.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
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
            <tbody className="divide-y divide-slate-100 text-sm">
              {items.map((item) => {
                const discLabel =
                  DISCIPLINES.find((d) => d.code === item.discipline)?.label ??
                  item.discipline;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onJumpToDiscipline(item.discipline)}
                        className="hover:text-[#C8102E] transition-colors"
                        title={`Open ${discLabel}`}
                      >
                        {item.discipline}
                      </button>
                    </td>
                    <td className="py-3.5 px-3 font-mono font-semibold tabular-nums text-slate-900">
                      #{item.rank}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                      {item.rankChange > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <ArrowUp className="h-3 w-3" />+{item.rankChange}
                        </span>
                      ) : item.rankChange < 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#C8102E]">
                          <ArrowDown className="h-3 w-3" />
                          {item.rankChange}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Minus className="h-3 w-3" />0
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-slate-900">
                      {item.name}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap text-slate-600">
                      <span className="mr-1.5" aria-hidden="true">
                        {getCountryFlag(item.countryCode)}
                      </span>
                      <span className="font-mono text-xs text-slate-800 mr-1.5">
                        {item.countryCode}
                      </span>
                      <span className="text-xs text-slate-400 hidden sm:inline">
                        {getCountryDisplayName(item.countryCode, item.countryName)}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatPoints(item.points)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-500 hidden md:table-cell">
                      {formatRelativeTime(item.updatedAt)}
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Remove ${item.name} from watchlist`}
                        className="p-1.5 text-slate-400 hover:text-[#C8102E] hover:bg-red-50 rounded-md transition-colors"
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
    </section>
  );
}
