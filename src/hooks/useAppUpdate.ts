import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { SiteGovernanceConfig } from '../types';

const SKIPPED_KEY_STORAGE = 'ctrl_skipped_update_key';
const ACK_ANNOUNCED_STORAGE = 'ctrl_ack_update_announced_at';

export interface LiveUpdateNoticePayload {
  latestAppVersion?: string;
  apkDownloadUrl?: string;
  updateReleaseNotes?: string;
  updateAnnouncedAt?: string;
}

interface VersionManifest {
  buildId?: string;
  appVersion?: string;
  releasedAt?: string;
}

function getCurrentBuildId(): string {
  try {
    return typeof __CTRL_BUILD_ID__ === 'string' ? __CTRL_BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

export function useAppUpdate(siteConfig: SiteGovernanceConfig) {
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);
  const [remoteManifest, setRemoteManifest] = useState<VersionManifest | null>(null);
  const [liveNotice, setLiveNotice] = useState<LiveUpdateNoticePayload | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const [skippedKey, setSkippedKey] = useState<string>(() => {
    try {
      return window.localStorage.getItem(SKIPPED_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  });
  const [ackedAnnouncedAt, setAckedAnnouncedAt] = useState<string>(() => {
    try {
      const existing = window.localStorage.getItem(ACK_ANNOUNCED_STORAGE);
      if (existing !== null) return existing;
      // On first ever load, baseline existing announcement so brand-new installs don't prompt for old releases
      const baseline = new Date().toISOString();
      window.localStorage.setItem(ACK_ANNOUNCED_STORAGE, baseline);
      return baseline;
    } catch {
      return '';
    }
  });

  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const notifiedKeyRef = useRef<string>('');

  const currentBuildId = getCurrentBuildId();

  const checkVersionManifest = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) return;
      const data = (await res.json()) as VersionManifest;
      if (data && typeof data.buildId === 'string') {
        setRemoteManifest(data);
      }
    } catch {
      // Offline / unreachable; ignore cleanly
    }
    try {
      await swRegistrationRef.current?.update();
    } catch {
      // Ignore SW update check failure offline
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isHttpOrigin =
      window.location.protocol === 'https:' ||
      window.location.protocol === 'http:';
    if (isHttpOrigin && 'serviceWorker' in navigator) {
      try {
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            setSwNeedRefresh(true);
          },
          onRegisteredSW(_swUrl, registration) {
            if (registration) {
              swRegistrationRef.current = registration;
              void registration.update().catch(() => {});
            }
          },
          onRegisterError() {
            // Ignore SW registration failures in restricted WebViews
          },
        });
        updateSwFnRef.current = updateSW;
      } catch {
        // Dev mode without SW or unsupported browser
      }
    }

    if (isHttpOrigin) {
      void checkVersionManifest();
    }

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkVersionManifest();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const interval = window.setInterval(() => {
      void checkVersionManifest();
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(interval);
    };
  }, [checkVersionManifest]);

  const hasWebBuildMismatch = useMemo(() => {
    if (!remoteManifest?.buildId || remoteManifest.buildId === 'dev') return false;
    if (!currentBuildId || currentBuildId === 'dev') return false;
    return remoteManifest.buildId !== currentBuildId;
  }, [remoteManifest, currentBuildId]);

  const effectiveAnnouncedAt =
    liveNotice?.updateAnnouncedAt || siteConfig.updateAnnouncedAt || '';
  const hasAdminAnnouncement = useMemo(() => {
    if (!effectiveAnnouncedAt) return false;
    if (!ackedAnnouncedAt) return true;
    return Date.parse(effectiveAnnouncedAt) > Date.parse(ackedAnnouncedAt);
  }, [effectiveAnnouncedAt, ackedAnnouncedAt]);

  const hasPendingUpdate = Boolean(
    swNeedRefresh || hasWebBuildMismatch || hasAdminAnnouncement || liveNotice
  );

  const updateKey = useMemo(() => {
    if (liveNotice?.updateAnnouncedAt) return `live:${liveNotice.updateAnnouncedAt}`;
    if (hasAdminAnnouncement && effectiveAnnouncedAt) return `ann:${effectiveAnnouncedAt}`;
    if (hasWebBuildMismatch && remoteManifest?.buildId) {
      return `build:${remoteManifest.buildId}`;
    }
    if (swNeedRefresh) return `sw:${remoteManifest?.buildId || 'refresh'}`;
    return '';
  }, [
    liveNotice,
    hasAdminAnnouncement,
    effectiveAnnouncedAt,
    hasWebBuildMismatch,
    remoteManifest,
    swNeedRefresh,
  ]);

  const isPopupOpen = Boolean(hasPendingUpdate && updateKey && updateKey !== skippedKey);

  // Best-effort native browser/app notification when permission is already granted
  useEffect(() => {
    if (!isPopupOpen || !updateKey || notifiedKeyRef.current === updateKey) return;
    notifiedKeyRef.current = updateKey;
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('CTRL Update Available', {
          body:
            liveNotice?.updateReleaseNotes ||
            siteConfig.updateReleaseNotes ||
            'Website changes are ready. Tap Update in the CTRL app.',
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Ignore environments where Notification constructor is restricted
      }
    }
  }, [isPopupOpen, updateKey, liveNotice, siteConfig.updateReleaseNotes]);

  const triggerLiveUpdate = useCallback((payload: LiveUpdateNoticePayload) => {
    setLiveNotice(payload);
    setSkippedKey('');
    try {
      window.localStorage.removeItem(SKIPPED_KEY_STORAGE);
    } catch {
      // Ignore storage error
    }
  }, []);

  const skipUpdate = useCallback(() => {
    if (!updateKey) return;
    setSkippedKey(updateKey);
    try {
      window.localStorage.setItem(SKIPPED_KEY_STORAGE, updateKey);
    } catch {
      // Ignore storage error
    }
  }, [updateKey]);

  const applyUpdate = useCallback(async () => {
    setIsApplying(true);
    try {
      if (effectiveAnnouncedAt) {
        setAckedAnnouncedAt(effectiveAnnouncedAt);
        try {
          window.localStorage.setItem(ACK_ANNOUNCED_STORAGE, effectiveAnnouncedAt);
        } catch {
          // Ignore storage error
        }
      }
      setLiveNotice(null);

      if (updateSwFnRef.current && swNeedRefresh) {
        await updateSwFnRef.current(true);
        window.setTimeout(() => {
          window.location.reload();
        }, 700);
        return;
      }

      if ('caches' in window) {
        try {
          const names = await caches.keys();
          await Promise.all(
            names
              .filter((n) => n.includes('workbox') || n.includes('ctrl'))
              .map((n) => caches.delete(n))
          );
        } catch {
          // Ignore cache deletion error
        }
      }

      window.location.reload();
    } finally {
      window.setTimeout(() => setIsApplying(false), 1500);
    }
  }, [effectiveAnnouncedAt, swNeedRefresh]);

  const latestVersionLabel =
    liveNotice?.latestAppVersion ||
    siteConfig.latestAppVersion ||
    remoteManifest?.appVersion ||
    '2.4.0';

  const apkDownloadUrl = (
    liveNotice?.apkDownloadUrl ||
    siteConfig.apkDownloadUrl ||
    ''
  ).trim();

  const releaseNotes =
    liveNotice?.updateReleaseNotes ||
    siteConfig.updateReleaseNotes ||
    'Latest website improvements, security patches, and synced app controls are ready.';

  return {
    isPopupOpen,
    hasPendingUpdate,
    latestVersionLabel,
    apkDownloadUrl,
    releaseNotes,
    isApplying,
    currentBuildId,
    remoteBuildId: remoteManifest?.buildId || '',
    triggerLiveUpdate,
    applyUpdate,
    skipUpdate,
  };
}
