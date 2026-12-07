import { Menu, RefreshCw } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, RankingMode, WorkspaceView } from '../types/rankings';
import { useI18n } from '../lib/i18n';
import { ShuttleMark } from './ShuttleMark';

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
  const { t, getDisciplineLabel } = useI18n();
  const disciplineInfo =
    DISCIPLINES.find((d) => d.code === activeDiscipline) ?? DISCIPLINES[0];
  const disciplineLabel = getDisciplineLabel(disciplineInfo.code);

  const sectionTitle =
    activeView === 'watchlist'
      ? t('topbar.watchlist')
      : activeView === 'compare'
        ? t('topbar.headToHead')
        : rankingMode === 'live'
          ? t('topbar.liveCalculated')
          : rankingMode === 'world'
            ? t('topbar.officialBwf')
            : t('topbar.worldTourRace');

  const breadcrumbLeaf =
    activeView === 'watchlist' ? t('topbar.savedPlayers') : disciplineLabel;

  if (isMobile) {
    const mobileTitle =
      activeView === 'watchlist'
        ? t('topbar.watchlist')
        : activeView === 'compare'
          ? t('topbar.headToHeadShort', { code: disciplineInfo.shortLabel })
          : disciplineLabel;

    return (
      <header className="sticky top-0 z-20 bg-[var(--surface-panel)]/94 backdrop-blur-md border-b border-[var(--border-subtle)] pt-safe px-safe transition-colors duration-150">
        <div className="h-[54px] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label={t('topbar.openMenu')}
              className="min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center text-[var(--text-secondary)] active:bg-[var(--surface-hover)] rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <ShuttleMark className="h-6 w-6 shrink-0" />
              <span className="font-display text-xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)] whitespace-nowrap shrink-0">
                ShuttleRank
              </span>
              <span className="text-[var(--border-strong)] shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-label font-semibold text-[var(--text-secondary)] truncate">
                {mobileTitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? t('topbar.syncingLiveData') : t('topbar.refreshLiveData')}
            className="min-h-[44px] min-w-[44px] -mr-1 inline-flex items-center justify-center text-[var(--accent-court)] active:bg-[var(--accent-court-soft)] disabled:opacity-50 rounded-lg transition-colors duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-5 w-5 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-20 bg-[var(--surface-panel)]/94 backdrop-blur-md border-b border-[var(--border-subtle)] pt-safe px-safe transition-colors duration-150">
      <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={t('topbar.openMenu')}
            className="lg:hidden min-h-[40px] min-w-[40px] -ml-2 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--surface-hover)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <nav
            aria-label={t('topbar.breadcrumbAria')}
            className="flex items-center gap-2 text-label min-w-0"
          >
            <span className="text-[var(--text-muted)] truncate whitespace-nowrap">
              {sectionTitle}
            </span>
            <span className="text-[var(--border-strong)] shrink-0" aria-hidden="true">
              /
            </span>
            <span className="font-semibold text-[var(--text-primary)] truncate whitespace-nowrap">
              {breadcrumbLeaf}
            </span>
          </nav>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-label font-semibold text-[var(--btn-primary-text)] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>{isRefreshing ? t('topbar.syncing') : t('topbar.refreshLiveData')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
