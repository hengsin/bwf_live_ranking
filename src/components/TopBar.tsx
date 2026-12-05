import { Menu, RefreshCw } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, RankingMode, WorkspaceView } from '../types/rankings';

interface TopBarProps {
  activeDiscipline: DisciplineCode;
  rankingMode: RankingMode;
  activeView: WorkspaceView;
  isRefreshing: boolean;
  isMobile: boolean;
  onOpenMobileMenu: () => void;
  onRefresh: () => void;
}

export function TopBar({
  activeDiscipline,
  rankingMode,
  activeView,
  isRefreshing,
  isMobile,
  onOpenMobileMenu,
  onRefresh,
}: TopBarProps) {
  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === activeDiscipline) ?? DISCIPLINES[0];

  const sectionTitle =
    activeView === 'watchlist'
      ? 'Watchlist'
      : activeView === 'compare'
        ? 'Head-to-Head'
        : rankingMode === 'live'
          ? 'Live Calculated Rankings'
          : rankingMode === 'world'
            ? 'Official BWF Rankings'
            : 'World Tour Finals Race';

  const breadcrumbLeaf =
    activeView === 'watchlist' ? 'Saved Players' : disciplineInfo.label;

  if (isMobile) {
    const mobileTitle =
      activeView === 'watchlist'
        ? 'Watchlist'
        : activeView === 'compare'
          ? `Head-to-Head · ${disciplineInfo.shortLabel}`
          : disciplineInfo.label;

    return (
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-[#111522]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#222a3f] pt-safe px-safe transition-colors">
        <div className="h-[52px] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center text-slate-700 dark:text-slate-300 active:bg-[#eef2ff] dark:active:bg-[#1a2236] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <img
                src="./brand-icon.png?v=3"
                alt=""
                aria-hidden="true"
                className="h-6 w-6 rounded-md object-cover ring-1 ring-slate-900/10 dark:ring-white/15 shadow-2xs shrink-0"
              />
              <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
                ShuttleRank
              </span>
              <span className="text-slate-300 dark:text-slate-600 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">
                {mobileTitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? 'Syncing live data' : 'Refresh live data'}
            className="min-h-[44px] min-w-[44px] -mr-1 inline-flex items-center justify-center text-indigo-600 dark:text-cyan-400 active:bg-indigo-600/10 dark:active:bg-cyan-400/15 disabled:opacity-50 rounded-lg transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
          >
            <RefreshCw
              className={`h-5 w-5 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-20 bg-white/90 dark:bg-[#111522]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#222a3f] pt-safe px-safe transition-colors">
      <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-[#eef2ff] dark:hover:bg-[#1a2236] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
          >
            <Menu className="h-5 w-5" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-sm min-w-0"
          >
            <span className="text-slate-500 dark:text-slate-400 truncate whitespace-nowrap">
              {sectionTitle}
            </span>
            <span className="text-slate-300 dark:text-slate-600 shrink-0" aria-hidden="true">
              /
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-50 truncate whitespace-nowrap">
              {breadcrumbLeaf}
            </span>
          </nav>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 dark:focus-visible:ring-offset-[#111522]"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh Live Data'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
