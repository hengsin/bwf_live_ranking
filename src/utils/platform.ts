import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export type AppPlatform = 'android' | 'ios' | 'web';

export function getAppPlatform(): AppPlatform {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'android' || platform === 'ios') return platform;
  } catch {
    // Fallback to web
  }
  return 'web';
}

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const native = isNativeMobileApp();
  const width = window.innerWidth;

  // On native Android/iOS, treat phones and portrait tablets (< 1024px) as mobile layout;
  // large landscape tablets (>= 1024px) can expand cleanly to the full desktop split layout.
  if (native) {
    return width < 1024;
  }

  // On web, treat screens < 768px (standard mobile breakpoint) or coarse-pointer phones/small tablets
  if (width < 768) return true;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    (width < 960 || window.innerHeight < 520)
  ) {
    return true;
  }
  return false;
}

export interface MobileLayoutInfo {
  isMobile: boolean;
  isNativeMobile: boolean;
  platform: AppPlatform;
}

export function useMobileLayout(): MobileLayoutInfo {
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileViewport());
  const platform = getAppPlatform();
  const isNativeMobile = isNativeMobileApp();

  useEffect(() => {
    const update = () => {
      const next = detectMobileViewport();
      setIsMobile(next);
      document.documentElement.dataset.platform = platform;
      document.documentElement.dataset.mobile = next ? 'true' : 'false';
      document.documentElement.dataset.nativeMobile = isNativeMobile ? 'true' : 'false';
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [platform, isNativeMobile]);

  return { isMobile, isNativeMobile, platform };
}
