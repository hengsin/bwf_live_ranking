import { Scale, Star, Trophy } from 'lucide-react';
import type { WorkspaceView } from '../types/rankings';

interface MobileBottomNavProps {
  activeView: WorkspaceView;
  watchlistCount: number;
  compareCount: number;
  onSelectView: (view: WorkspaceView) => void;
}

export function MobileBottomNav({
  activeView,
  watchlistCount,
  compareCount,
  onSelectView,
}: MobileBottomNavProps) {
  const items: Array<{
    view: WorkspaceView;
    label: string;
    icon: typeof Trophy;
    countLabel?: string;
  }> = [
    {
      view: 'rankings',
      label: 'Standings',
      icon: Trophy,
    },
    {
      view: 'compare',
      label: 'Head-to-Head',
      icon: Scale,
      countLabel: compareCount > 0 ? `${compareCount}/2` : undefined,
    },
    {
      view: 'watchlist',
      label: 'Watchlist',
      icon: Star,
      countLabel: watchlistCount > 0 ? String(watchlistCount) : undefined,
    },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111522]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#222a3f] pb-safe px-safe transition-colors"
    >
      <div className="grid grid-cols-3 h-14 max-w-xl mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.view;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => onSelectView(item.view)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600 dark:focus-visible:ring-indigo-400 ${
                isActive
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 active:text-slate-900 dark:active:text-slate-100'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-b-full bg-gradient-to-r from-indigo-600 to-cyan-500 dark:from-indigo-400 dark:to-cyan-400"
                />
              )}
              <Icon
                className="h-5 w-5 shrink-0"
                strokeWidth={isActive ? 2.25 : 1.85}
                fill={isActive && item.view === 'watchlist' ? 'currentColor' : 'none'}
              />
              <span className="text-[11px] font-medium tracking-tight leading-none whitespace-nowrap">
                {item.label}
                {item.countLabel ? (
                  <span className="ml-1 font-mono text-[10px] tabular-nums opacity-75">
                    {item.countLabel}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
