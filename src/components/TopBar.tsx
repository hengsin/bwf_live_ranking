import { Menu, RefreshCw } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, RankingMode, WorkspaceView } from '../types/rankings';

interface TopBarProps {
  activeDiscipline: DisciplineCode;
  rankingMode: RankingMode;
  activeView: WorkspaceView;
  isRefreshing: boolean;
  onOpenMobileMenu: () => void;
  onRefresh: () => void;
}

export function TopBar({
  activeDiscipline,
  rankingMode,
  activeView,
  isRefreshing,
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

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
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
    </header>
  );
}
