import { ExternalLink, Scale, Star, Trophy, X } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type {
  DisciplineCode,
  GroundingSource,
  WorkspaceView,
} from '../types/rankings';
import { formatRelativeTime } from '../utils/countries';

interface SidebarProps {
  activeDiscipline: DisciplineCode;
  activeView: WorkspaceView;
  watchlistCount: number;
  compareCount: number;
  lastUpdatedAt: string | null;
  sources: GroundingSource[];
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
  sources,
  mobileOpen,
  onCloseMobile,
  onSelectDiscipline,
  onSelectView,
}: SidebarProps) {
  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 pt-safe pb-safe">
      {/* Brand Zone: Single-line wordmark */}
      <div className="flex h-16 items-center justify-between px-5 sm:px-6 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('rankings');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] rounded"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5 text-[#C8102E] shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 19l5.5-5.5" />
            <path d="M9 15l10-10-4-1-6 6" />
            <path d="M13 11l6-6 1 4-6 6" />
            <circle cx="5.5" cy="18.5" r="2.2" fill="currentColor" stroke="none" />
          </svg>
          <span className="font-display text-2xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ShuttleRank
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-7">
        {/* Disciplines */}
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-500">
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
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : isDisciplineContext
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="truncate">{disc.label}</span>
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ml-2 ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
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
          <p className="px-3 mb-2 text-xs font-medium text-slate-500">
            Analysis
          </p>
          <nav aria-label="Analysis Views" className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectView('rankings');
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                activeView === 'rankings'
                  ? 'text-[#C8102E] bg-[#C8102E]/[0.07]'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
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
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                activeView === 'compare'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Scale className="h-4 w-4 shrink-0" />
                <span>Head-to-Head</span>
              </span>
              {compareCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    activeView === 'compare' ? 'text-slate-300' : 'text-slate-500'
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
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
                activeView === 'watchlist'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Star className="h-4 w-4 shrink-0" />
                <span>Watchlist</span>
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  activeView === 'watchlist' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {watchlistCount}
              </span>
            </button>
          </nav>
        </div>
      </div>

      {/* Quiet Data Provenance Footer */}
      <div className="px-5 py-4 border-t border-slate-200 text-xs text-slate-500 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span>BWF Live Feed</span>
          <span className="font-mono tabular-nums text-slate-600">
            {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt) : 'Syncing'}
          </span>
        </div>
        {sources.length > 0 && (
          <div className="space-y-1 pt-1">
            <p className="text-[11px] text-slate-400">Verified Sources</p>
            <ul className="space-y-1">
              {sources.slice(0, 2).map((source) => (
                <li key={source.uri}>
                  <a
                    href={source.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#C8102E] transition-colors max-w-full"
                  >
                    <span className="truncate">{source.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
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
            className="fixed inset-0 bg-slate-950/50 transition-opacity"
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
