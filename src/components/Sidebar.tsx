import { Scale, Star, Trophy, X } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, WorkspaceView } from '../types/rankings';
import { formatRelativeTime } from '../utils/countries';
import { ThemeSelector } from './ThemeSelector';

interface SidebarProps {
  activeDiscipline: DisciplineCode;
  activeView: WorkspaceView;
  watchlistCount: number;
  compareCount: number;
  lastUpdatedAt: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectDiscipline: (discipline: DisciplineCode) => void;
  onSelectView: (view: WorkspaceView) => void;
}

export function Sidebar({
  activeDiscipline,
  activeView,
  watchlistCount,
  compareCount,
  lastUpdatedAt,
  mobileOpen,
  onCloseMobile,
  onSelectDiscipline,
  onSelectView,
}: SidebarProps) {
  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#111522] border-r border-slate-200 dark:border-[#222a3f] pt-safe pb-safe transition-colors">
      {/* Brand Zone: Single-line wordmark */}
      <div className="flex h-16 items-center justify-between px-5 sm:px-6 border-b border-slate-200 dark:border-[#222a3f] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('rankings');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 rounded"
        >
          <img
            src="./brand-icon.png?v=3"
            alt=""
            aria-hidden="true"
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-slate-900/10 dark:ring-white/15 shadow-xs shrink-0"
          />
          <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
            ShuttleRank
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-7">
        {/* Disciplines */}
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            BWF Disciplines
          </p>
          <nav aria-label="BWF Disciplines" className="space-y-0.5">
            {DISCIPLINES.map((disc) => {
              const isSelected = activeDiscipline === disc.code && activeView === 'rankings';
              const isDisciplineContext = activeDiscipline === disc.code;
              return (
                <button
                  key={disc.code}
                  type="button"
                  onClick={() => {
                    onSelectDiscipline(disc.code);
                    onSelectView('rankings');
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                    isSelected
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/40'
                      : isDisciplineContext
                        ? 'bg-[#eef2ff] text-indigo-900 dark:bg-[#161c2d] dark:text-slate-100'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-[#eef2ff] hover:text-slate-900 dark:hover:bg-[#1a2236] dark:hover:text-slate-50'
                  }`}
                >
                  <span className="truncate">{disc.label}</span>
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ml-2 ${
                      isSelected
                        ? 'text-indigo-100 dark:text-cyan-300'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {disc.shortLabel}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Workspace Views */}
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            Analysis
          </p>
          <nav aria-label="Analysis Views" className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectView('rankings');
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                activeView === 'rankings'
                  ? 'text-indigo-700 bg-indigo-600/[0.08] ring-1 ring-inset ring-indigo-600/25 dark:text-indigo-300 dark:bg-indigo-400/15 dark:ring-indigo-400/35'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-[#eef2ff] hover:text-slate-900 dark:hover:bg-[#1a2236] dark:hover:text-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Trophy className="h-4 w-4 shrink-0" />
                <span>Live Standings</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('compare');
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                activeView === 'compare'
                  ? 'bg-indigo-600 text-white dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/40'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-[#eef2ff] hover:text-slate-900 dark:hover:bg-[#1a2236] dark:hover:text-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Scale className="h-4 w-4 shrink-0" />
                <span>Head-to-Head</span>
              </span>
              {compareCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    activeView === 'compare'
                      ? 'text-indigo-100 dark:text-cyan-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {compareCount}/2
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('watchlist');
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                activeView === 'watchlist'
                  ? 'bg-indigo-600 text-white dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-1 dark:ring-inset dark:ring-indigo-400/40'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-[#eef2ff] hover:text-slate-900 dark:hover:bg-[#1a2236] dark:hover:text-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Star className="h-4 w-4 shrink-0" />
                <span>Watchlist</span>
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeView === 'watchlist'
                    ? 'text-indigo-100 dark:text-cyan-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {watchlistCount}
              </span>
            </button>
          </nav>
        </div>
      </div>

      {/* Appearance Switcher & Quiet Data Provenance Footer */}
      <div className="px-4 sm:px-5 py-4 border-t border-slate-200 dark:border-[#222a3f] text-xs text-slate-500 dark:text-slate-400 space-y-3.5 shrink-0">
        <ThemeSelector />

        <div className="pt-3 border-t border-slate-200/80 dark:border-[#222a3f]">
          <div className="flex items-center justify-between gap-2">
            <span>BWF Live Feed</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt) : 'Syncing'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60 dark:bg-black/70 backdrop-blur-[2px] transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
