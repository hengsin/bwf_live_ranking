import { Scale, Star, Trophy } from 'lucide-react';
import type { WorkspaceView } from '../types/rankings';
import { useI18n } from '../lib/i18n';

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
  const { t } = useI18n();

  const items: Array<{
    view: WorkspaceView;
    label: string;
    icon: typeof Trophy;
    countLabel?: string;
  }> = [
    {
      view: 'rankings',
      label: t('mobileNav.standings'),
      icon: Trophy,
    },
    {
      view: 'compare',
      label: t('mobileNav.headToHead'),
      icon: Scale,
      countLabel: compareCount > 0 ? `${compareCount}/2` : undefined,
    },
    {
      view: 'watchlist',
      label: t('mobileNav.watchlist'),
      icon: Star,
      countLabel: watchlistCount > 0 ? String(watchlistCount) : undefined,
    },
  ];

  return (
    <nav
      aria-label={t('mobileNav.ariaLabel')}
      className="fixed bottom-0 inset-x-0 z-30 bg-[var(--surface-panel)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] pb-safe px-safe transition-colors duration-150"
    >
      <div className="grid grid-cols-3 h-[58px] max-w-xl mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.view;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => onSelectView(item.view)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)] ${
                isActive
                  ? 'text-[var(--accent-court)]'
                  : 'text-[var(--text-muted)] active:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[2px] rounded-b-full bg-[var(--accent-court)]"
                />
              )}
              <Icon
                aria-hidden="true"
                className="h-5 w-5 shrink-0"
                strokeWidth={isActive ? 2.25 : 1.85}
                fill={isActive && item.view === 'watchlist' ? 'currentColor' : 'none'}
              />
              <span className="text-label font-medium leading-none whitespace-nowrap">
                {item.label}
                {item.countLabel ? (
                  <span className="ml-1 tabular-nums opacity-80">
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
