import { useEffect, useRef } from 'react';
import { Scale, Star, Trophy, X } from 'lucide-react';
import { DISCIPLINES } from '../types/rankings';
import type { DisciplineCode, WorkspaceView } from '../types/rankings';
import { useI18n } from '../lib/i18n';
import { LanguageSelector } from './LanguageSelector';
import { ShuttleMark } from './ShuttleMark';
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
  const { t, getDisciplineLabel, formatRelativeTime } = useI18n();
  const mobileDialogRef = useRef<HTMLDialogElement | null>(null);
  const mobilePanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;

    if (mobileOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileOpen]);

  // Fallback light-dismiss for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog || !mobileOpen || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const panel = mobilePanelRef.current;
      if (!panel) return false;
      const r = panel.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [mobileOpen]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--surface-panel)] border-r border-[var(--border-subtle)] pt-safe pb-safe transition-colors duration-150">
      {/* Brand Zone: Single-line architectural wordmark */}
      <div className="flex h-16 items-center justify-between px-5 sm:px-6 border-b border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('rankings');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <ShuttleMark className="h-7 w-7 shrink-0" />
          <span className="font-display text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)] whitespace-nowrap shrink-0">
            ShuttleRank
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t('sidebar.closeMenu')}
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-7">
        {/* Disciplines */}
        <div>
          <p className="px-3 mb-2 text-label font-semibold text-[var(--text-muted)]">
            {t('sidebar.disciplines')}
          </p>
          <nav aria-label={t('sidebar.disciplinesAria')} className="space-y-0.5">
            {DISCIPLINES.map((disc) => {
              const isSelected = activeDiscipline === disc.code && activeView === 'rankings';
              const isDisciplineContext = activeDiscipline === disc.code;
              return (
                <button
                  key={disc.code}
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => {
                    onSelectDiscipline(disc.code);
                    onSelectView('rankings');
                    onCloseMobile();
                  }}
                  className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-body font-medium transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                    isSelected
                      ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)] font-semibold'
                      : isDisciplineContext
                        ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-court)]"
                    />
                  )}
                  <span className="truncate">{getDisciplineLabel(disc.code)}</span>
                  <span
                    className={`tabular-nums text-label font-semibold shrink-0 ml-2 ${
                      isSelected
                        ? 'text-[var(--accent-court-ink)]'
                        : 'text-[var(--text-muted)]'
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
          <p className="px-3 mb-2 text-label font-semibold text-[var(--text-muted)]">
            {t('sidebar.analysis')}
          </p>
          <nav aria-label={t('sidebar.analysisAria')} className="space-y-0.5">
            <button
              type="button"
              aria-current={activeView === 'rankings' ? 'page' : undefined}
              onClick={() => {
                onSelectView('rankings');
                onCloseMobile();
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-body font-medium transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                activeView === 'rankings'
                  ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {activeView === 'rankings' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-court)]"
                />
              )}
              <span className="flex items-center gap-2.5">
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('sidebar.liveStandings')}</span>
              </span>
            </button>

            <button
              type="button"
              aria-current={activeView === 'compare' ? 'page' : undefined}
              onClick={() => {
                onSelectView('compare');
                onCloseMobile();
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-body font-medium transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                activeView === 'compare'
                  ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {activeView === 'compare' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-court)]"
                />
              )}
              <span className="flex items-center gap-2.5">
                <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('sidebar.headToHead')}</span>
              </span>
              {compareCount > 0 && (
                <span
                  className={`tabular-nums text-label font-semibold ${
                    activeView === 'compare'
                      ? 'text-[var(--accent-court-ink)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {compareCount}/2
                </span>
              )}
            </button>

            <button
              type="button"
              aria-current={activeView === 'watchlist' ? 'page' : undefined}
              onClick={() => {
                onSelectView('watchlist');
                onCloseMobile();
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-body font-medium transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                activeView === 'watchlist'
                  ? 'bg-[var(--accent-court-soft)] text-[var(--accent-court-ink)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {activeView === 'watchlist' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-court)]"
                />
              )}
              <span className="flex items-center gap-2.5">
                <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('sidebar.watchlist')}</span>
              </span>
              <span
                className={`tabular-nums text-label font-semibold ${
                  activeView === 'watchlist'
                    ? 'text-[var(--accent-court-ink)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {watchlistCount}
              </span>
            </button>
          </nav>
        </div>
      </div>

      {/* Language, Appearance Switcher & Quiet Data Provenance Footer */}
      <div className="px-4 sm:px-5 py-4 border-t border-[var(--border-subtle)] text-label text-[var(--text-muted)] space-y-2.5 shrink-0">
        <LanguageSelector />
        <ThemeSelector />

        <div className="pt-2.5 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2">
            <span>{t('sidebar.liveFeed')}</span>
            <span className="tabular-nums font-medium text-[var(--text-secondary)]">
              {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt) : t('sidebar.syncing')}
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

      {/* Mobile Native Modal Drawer */}
      <dialog
        ref={mobileDialogRef}
        aria-label={t('sidebar.navMenuAria')}
        onClose={() => {
          if (mobileOpen) onCloseMobile();
        }}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="court-dialog lg:hidden fixed inset-0 h-dvh w-full m-0 items-stretch justify-start"
      >
        <div
          ref={mobilePanelRef}
          className="h-full w-72 max-w-[85vw] shadow-xl"
        >
          {sidebarContent}
        </div>
      </dialog>
    </>
  );
}
