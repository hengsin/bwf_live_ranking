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
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe px-safe">
        <div className="h-[52px] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center text-slate-700 active:bg-slate-100 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 text-[#C8102E] shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 19l5.5-5.5" />
                <path d="M9 15l10-10-4-1-6 6" />
                <path d="M13 11l6-6 1 4-6 6" />
                <circle cx="5.5" cy="18.5" r="2.2" fill="currentColor" stroke="none" />
              </svg>
              <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                ShuttleRank
              </span>
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-sm font-semibold text-slate-700 truncate">
                {mobileTitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? 'Syncing live data' : 'Refresh live data'}
            className="min-h-[44px] min-w-[44px] -mr-1 inline-flex items-center justify-center text-[#C8102E] active:bg-[#C8102E]/10 disabled:opacity-50 rounded-lg transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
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
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 pt-safe px-safe">
      <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
          >
            <Menu className="h-5 w-5" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-sm min-w-0"
          >
            <span className="text-slate-500 truncate whitespace-nowrap">
              {sectionTitle}
            </span>
            <span className="text-slate-300 shrink-0" aria-hidden="true">
              /
            </span>
            <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
              {breadcrumbLeaf}
            </span>
          </nav>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#C8102E] hover:bg-[#A60D26] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C8102E]"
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
