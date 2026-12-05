import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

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
      className="bg-[#111522] dark:bg-[#161c2d] text-slate-50 border-b border-indigo-500/25 px-4 sm:px-6 lg:px-8 py-2.5"
    >
      <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <Download className="h-4 w-4 text-cyan-400 shrink-0" />
          <p className="truncate">
            <span className="font-semibold">ShuttleRank v{updateInfo.latestVersion} is available</span>
            <span className="text-slate-300 ml-2">
              (current: v{updateInfo.currentVersion})
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenRelease}
            className="px-3 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
          >
            Download Update
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss update notification"
            className="p-1 text-slate-400 hover:text-white rounded transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
