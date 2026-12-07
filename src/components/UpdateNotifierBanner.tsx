import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';

interface DesktopUpdateInfo {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  releaseName: string | null;
  releaseUrl: string;
  publishedAt: string | null;
  checkedAt: string;
}

interface ShuttleRankDesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  getUpdateInfo?: (force?: boolean) => Promise<DesktopUpdateInfo>;
  openExternal?: (url: string) => Promise<void>;
  onUpdateAvailable?: (callback: (info: DesktopUpdateInfo) => void) => () => void;
}

const DISMISSED_VERSION_KEY = 'shuttlerank_dismissed_desktop_update_v1';

function getDesktopBridge(): ShuttleRankDesktopBridge | null {
  const bridge = (
    window as unknown as { shuttleRankDesktop?: ShuttleRankDesktopBridge }
  ).shuttleRankDesktop;
  return bridge?.isDesktop ? bridge : null;
}

export function UpdateNotifierBanner() {
  const { t } = useI18n();
  const [updateInfo, setUpdateInfo] = useState<DesktopUpdateInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(DISMISSED_VERSION_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;

    let active = true;
    const unsubscribe = bridge.onUpdateAvailable?.((info) => {
      if (active && info?.hasUpdate) {
        setUpdateInfo(info);
      }
    });

    bridge
      .getUpdateInfo?.(false)
      .then((info) => {
        if (active && info?.hasUpdate) {
          setUpdateInfo(info);
        }
      })
      .catch(() => {
        // Ignore offline/network errors silently
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  if (
    !updateInfo ||
    !updateInfo.hasUpdate ||
    !updateInfo.latestVersion ||
    dismissedVersion === updateInfo.latestVersion
  ) {
    return null;
  }

  const handleDismiss = () => {
    if (updateInfo.latestVersion) {
      setDismissedVersion(updateInfo.latestVersion);
      try {
        window.localStorage.setItem(DISMISSED_VERSION_KEY, updateInfo.latestVersion);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const handleOpenRelease = () => {
    const bridge = getDesktopBridge();
    if (bridge?.openExternal) {
      bridge.openExternal(updateInfo.releaseUrl).catch(() => {});
    }
  };

  return (
    <div
      role="status"
      className="bg-[#0d1914] dark:bg-[var(--surface-elevated)] text-[#f1f6f3] border-b border-[var(--border-subtle)] px-4 sm:px-6 lg:px-8 py-2.5"
    >
      <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3 text-label">
        <div className="flex items-center gap-2.5 min-w-0">
          <Download className="h-4 w-4 text-[#2bd498] shrink-0" aria-hidden="true" />
          <p className="truncate">
            <span className="font-semibold">
              {t('update.available', { version: updateInfo.latestVersion })}
            </span>
            <span className="text-[#c3d2ca] ml-2 tabular-nums">
              {t('update.current', { version: updateInfo.currentVersion })}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenRelease}
            className="px-3 py-1 rounded-md bg-[#2bd498] hover:bg-[#4be0ac] text-[#062017] text-label font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2bd498]"
          >
            {t('update.download')}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('update.dismissAria')}
            className="p-1.5 text-[#8ca397] hover:text-white rounded transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2bd498]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
