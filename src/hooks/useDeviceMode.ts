import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DetectedDeviceMode, DeviceModePreference } from '../types';

const STORAGE_KEY = 'ctrl_device_mode_pref';

function detectHardwareMode(): DetectedDeviceMode {
  if (typeof window === 'undefined') return 'desktop';
  const width = window.innerWidth || 1024;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const uaMobile = /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    ua
  );
  if (width < 768) return 'mobile';
  if (uaMobile && width < 960) return 'mobile';
  return 'desktop';
}

export function getDeviceSummaryLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone Browser';
  if (/iPad/i.test(ua)) return 'iPad Browser';
  if (/Android/i.test(ua)) {
    return /Mobile/i.test(ua) ? 'Android Phone' : 'Android Tablet';
  }
  if (/Windows/i.test(ua)) return 'Windows Laptop / PC';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'MacBook / macOS';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  if (/Linux/i.test(ua)) return 'Linux Desktop';
  return detectHardwareMode() === 'mobile' ? 'Mobile Browser' : 'Desktop Browser';
}

export function useDeviceMode() {
  const [modePreference, setModePreferenceState] = useState<DeviceModePreference>(
    () => {
      if (typeof window === 'undefined') return 'auto';
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'desktop' || saved === 'mobile' || saved === 'auto') {
          return saved;
        }
      } catch {
        // Ignore storage errors
      }
      return 'auto';
    }
  );

  const [detectedMode, setDetectedMode] = useState<DetectedDeviceMode>(() =>
    detectHardwareMode()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setDetectedMode(detectHardwareMode());
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  const setModePreference = useCallback((next: DeviceModePreference) => {
    setModePreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const effectiveMode: DetectedDeviceMode =
    modePreference === 'auto' ? detectedMode : modePreference;

  const deviceSummary = useMemo(() => getDeviceSummaryLabel(), []);

  return {
    modePreference,
    detectedMode,
    effectiveMode,
    deviceSummary,
    setModePreference,
  };
}
