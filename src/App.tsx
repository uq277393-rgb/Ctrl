import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
  getRedirectResult,
  signOut,
  type User,
} from 'firebase/auth';
import {
  LayoutDashboard,
  Brain,
  FolderKanban,
  Mail,
  Cpu,
  Workflow,
  Shield,
  Activity,
  Crown,
  ShieldCheck,
  Lock,
  Megaphone,
  LogOut,
  ArrowLeft,
  BookOpen,
  Palette,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  isAdminUser,
  syncUserProfileToFirestore,
  loadWorkspaceFromFirestore,
  saveWorkspaceToFirestore,
  testConnection,
} from './firebase';
import { apiFetch, getWebSocketUrl, readApiJson } from './utils/api';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useDeviceMode } from './hooks/useDeviceMode';
import {
  analyzeCtrlInstruction,
  type CtrlExecutionPlan,
} from './utils/ctrlEngine';
import {
  BUILTIN_MIND_SKILLS,
  type MindWorkspaceContext,
} from './utils/ctrlMind';
import {
  buildWorkspaceBackup,
  computeWorkspaceAnalytics,
  parseWorkspaceBackup,
} from './utils/dataIntel';
import type {
  NavSection,
  TaskItem,
  QuickNote,
  VaultItem,
  VaultCategory,
  ManagedDevice,
  AutomationWorkflow,
  WorkflowStep,
  WorkflowTrigger,
  AuditLogEntry,
  AuditPillar,
  ProjectItem,
  ProjectStatus,
  AccountRecord,
  EmailRecord,
  EmailFolder,
  SystemConnector,
  MindActionType,
  MindSkill,
  InAppViewerTarget,
  MembershipStatusPayload,
  ConnectRequestRecord,
} from './types';
import { LoginModal } from './components/LoginModal';
import { TopBar, type TopSearchCandidate } from './components/TopBar';
import { CtrlAlertBanner } from './components/CtrlAlertBanner';
import { CommandCenter } from './components/CommandCenter';
import { CtrlMindPage } from './components/CtrlMindPage';
import { ProjectsPage } from './components/ProjectsPage';
import { AccountsEmailPage } from './components/AccountsEmailPage';
import { SystemsPage } from './components/SystemsPage';
import { AutomationPage } from './components/AutomationPage';
import { SecurityHubPage } from './components/SecurityHubPage';
import { MonitoringPage } from './components/MonitoringPage';
import { EnrollDeviceView } from './components/EnrollDeviceView';
import { InAppViewerModal } from './components/InAppViewerModal';
import { MembershipPage } from './components/MembershipPage';
import { MembershipLockGate } from './components/MembershipLockGate';
import { AdminControlCenterPage } from './components/AdminControlCenterPage';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import { HelpCenterPage } from './components/HelpCenterPage';
import { AppUpdateModal } from './components/AppUpdateModal';
import {
  ProfileSettingsModal,
  type ProfileModalTab,
} from './components/ProfileSettingsModal';
import { ConnectionRequestPopup } from './components/ConnectionRequestPopup';
import { AppPinLockScreen } from './components/AppPinLockScreen';
import {
  consumePinHiddenElapsedMs,
  createPinConfig,
  getPinScopeKey,
  isPinPromptDismissed,
  isPinSessionUnlocked,
  markPinTabHidden,
  readPinConfig,
  setPinPromptDismissed,
  setPinSessionUnlocked,
  writePinConfig,
  type PinAutoLockTimeout,
  type StoredAppPinConfig,
} from './utils/appPin';
import {
  DEFAULT_WALLPAPER_CONFIG,
  resolveWallpaperVisual,
  type UserWallpaperConfig,
} from './data/stockWallpapers';
import {
  buildAccountScopeKey,
  loadWorkspaceSnapshot,
  normalizeProviderId,
  readActiveWorkspaceScope,
  saveWorkspaceSnapshot,
  upsertSavedAccount,
  writeActiveWorkspaceScope,
} from './utils/savedAccounts';
import { useAppUpdate } from './hooks/useAppUpdate';

const PRO_LOCKED_SECTIONS: NavSection[] = [
  'mind',
  'projects',
  'comms',
  'automation',
  'security',
  'monitoring',
];

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  {
    id: 'dashboard',
    label: 'Command Center',
    icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'systems',
    label: 'Mobile & Systems',
    icon: <Cpu className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'mind',
    label: 'CTRL Mind',
    icon: <Brain className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: <FolderKanban className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'comms',
    label: 'Accounts & Email',
    icon: <Mail className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'automation',
    label: 'Automation',
    icon: <Workflow className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'security',
    label: 'Security',
    icon: <Shield className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    icon: <Activity className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'help',
    label: 'Help Center',
    icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
  },
];

const SEARCH_SHORTCUTS: Record<string, string> = {
  youtube: 'https://www.youtube.com',
  google: 'https://www.google.com',
  gmail: 'https://mail.google.com',
  remotedesktop: 'https://remotedesktop.google.com/access',
  airdroid: 'https://web.airdroid.com',
  tailscale: 'https://login.tailscale.com/admin/machines',
  rustdesk: 'https://rustdesk.com',
  tryhackme: 'https://tryhackme.com',
  hackthebox: 'https://www.hackthebox.com',
  owasp: 'https://owasp.org',
  kali: 'https://www.kali.org',
  virustotal: 'https://www.virustotal.com',
  shodan: 'https://www.shodan.io',
  cyberchef: 'https://gchq.github.io/CyberChef/',
  mitre: 'https://attack.mitre.org',
};

const SECTION_COMMANDS: Record<string, NavSection> = {
  home: 'dashboard',
  dashboard: 'dashboard',
  mind: 'mind',
  brain: 'mind',
  ai: 'mind',
  chat: 'mind',
  project: 'projects',
  projects: 'projects',
  account: 'comms',
  accounts: 'comms',
  email: 'comms',
  emails: 'comms',
  mail: 'comms',
  core: 'systems',
  control: 'systems',
  device: 'systems',
  devices: 'systems',
  systems: 'systems',
  tools: 'systems',
  mobile: 'systems',
  pc: 'systems',
  ssh: 'systems',
  mqtt: 'systems',
  iot: 'systems',
  terminal: 'systems',
  gateway: 'systems',
  automation: 'automation',
  workflow: 'automation',
  workflows: 'automation',
  webhook: 'automation',
  webhooks: 'automation',
  hook: 'automation',
  security: 'security',
  vault: 'security',
  courses: 'security',
  learn: 'security',
  monitoring: 'monitoring',
  monitor: 'monitoring',
  logs: 'monitoring',
  audit: 'monitoring',
  membership: 'membership',
  upgrade: 'membership',
  pro: 'membership',
  help: 'help',
  guide: 'help',
  faq: 'help',
  docs: 'help',
  support: 'help',
  admin: 'admin-panel',
};

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [userName, setUserName] = useLocalStorage<string>('ctrl_user_name', '');
  const [avatarUrl, setAvatarUrl] = useLocalStorage<string | null>(
    'ctrl_profile_avatar_v1',
    null
  );
  const [wallpaperConfig, setWallpaperConfig] = useLocalStorage<UserWallpaperConfig>(
    'ctrl_profile_wallpaper_v1',
    DEFAULT_WALLPAPER_CONFIG
  );
  const activeWallpaper = useMemo(
    () => resolveWallpaperVisual(wallpaperConfig),
    [wallpaperConfig]
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] =
    useState<ProfileModalTab>('account-info');
  const [tasks, setTasks] = useLocalStorage<TaskItem[]>('ctrl_tasks', []);
  const [notes, setNotes] = useLocalStorage<QuickNote[]>('ctrl_notes', []);
  const [projects, setProjects] = useLocalStorage<ProjectItem[]>(
    'ctrl_projects',
    []
  );
  const [accounts, setAccounts] = useLocalStorage<AccountRecord[]>(
    'ctrl_accounts',
    []
  );
  const [emails, setEmails] = useLocalStorage<EmailRecord[]>('ctrl_emails', []);
  const [vaultItems, setVaultItems] = useLocalStorage<VaultItem[]>(
    'ctrl_vault',
    []
  );
  const [completedModuleIds, setCompletedModuleIds] = useLocalStorage<string[]>(
    'ctrl_completed_courses',
    []
  );
  const [devices, setDevices] = useLocalStorage<ManagedDevice[]>(
    'ctrl_devices',
    []
  );
  const [workflows, setWorkflows] = useLocalStorage<AutomationWorkflow[]>(
    'ctrl_workflows',
    []
  );
  const [auditLogs, setAuditLogs] = useLocalStorage<AuditLogEntry[]>(
    'ctrl_audit_logs',
    []
  );
  const [connectors, setConnectors] = useLocalStorage<SystemConnector[]>(
    'ctrl_connectors',
    []
  );

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('pair') || params.get('enroll')) return false;
      const standaloneMedia =
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
        window.matchMedia?.('(display-mode: minimal-ui)')?.matches;
      const iosStandalone =
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
      const launcherFlag = params.get('launcher') === 'app';
      return Boolean(standaloneMedia || iosStandalone || launcherFlag);
    } catch {
      return false;
    }
  });
  const [activeSection, _setActiveSection] = useState<NavSection>('dashboard');
  const [navHistory, setNavHistory] = useState<NavSection[]>([]);
  const activeSectionRef = useRef<NavSection>('dashboard');
  const navHistoryRef = useRef<NavSection[]>([]);

  const setActiveSection = useCallback((next: NavSection) => {
    const prev = activeSectionRef.current;
    if (prev === next) return;
    const nextHist = [...navHistoryRef.current.slice(-19), prev];
    navHistoryRef.current = nextHist;
    activeSectionRef.current = next;
    setNavHistory(nextHist);
    _setActiveSection(next);
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({ ctrlSection: next }, '');
      } catch {
        // Ignore sandbox history errors
      }
    }
  }, []);

  const handleGoBack = useCallback(() => {
    const hist = navHistoryRef.current;
    if (hist.length > 0) {
      const previous = hist[hist.length - 1];
      const nextHist = hist.slice(0, -1);
      navHistoryRef.current = nextHist;
      activeSectionRef.current = previous;
      setNavHistory(nextHist);
      _setActiveSection(previous);
      if (previous !== 'security') setSelectedCourseId(null);
      return;
    }
    activeSectionRef.current = 'dashboard';
    _setActiveSection('dashboard');
    setSelectedCourseId(null);
  }, []);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (e.state && typeof e.state === 'object' && 'ctrlPublicView' in e.state) {
        return;
      }
      handleGoBack();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleGoBack]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [emailDraftSeed, setEmailDraftSeed] = useState<{
    to: string;
    subject: string;
  } | null>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [googleAuthError, setGoogleAuthError] = useState<string>('');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [trainedMindSkills, setTrainedMindSkills] = useState<MindSkill[]>([]);
  const [disabledBuiltinMindIds, setDisabledBuiltinMindIds] = useState<string[]>([]);
  const [incomingMindPrompt, setIncomingMindPrompt] = useState<string | null>(null);
  const [inAppTarget, setInAppTarget] = useState<InAppViewerTarget | null>(null);
  const [mailRefreshNonce, setMailRefreshNonce] = useState(0);
  const [scheduleRefreshNonce, setScheduleRefreshNonce] = useState(0);
  const [deviceRefreshNonce, setDeviceRefreshNonce] = useState(0);
  const {
    modePreference,
    detectedMode,
    effectiveMode,
    deviceSummary,
    setModePreference,
  } = useDeviceMode();
  const [incomingConnectReq, setIncomingConnectReq] =
    useState<ConnectRequestRecord | null>(null);
  const [connectReqSubmitting, setConnectReqSubmitting] = useState(false);
  const [connectReqError, setConnectReqError] = useState('');
  const [lastConnectResolved, setLastConnectResolved] = useState<{
    requestId: string;
    status: string;
    deviceName?: string;
  } | null>(null);
  const [pairedSelfDevice, setPairedSelfDevice] = useLocalStorage<{
    deviceId: string;
    deviceToken: string;
    deviceName: string;
  } | null>('ctrl_direct_paired_device', null);
  const [pinConfig, setPinConfig] = useState<StoredAppPinConfig | null>(null);
  const [isPinLocked, setIsPinLocked] = useState<boolean>(false);
  const [showPinSetupPrompt, setShowPinSetupPrompt] = useState<boolean>(false);
  const [chatRefreshNonce, setChatRefreshNonce] = useState(0);
  const [operatorToken, setOperatorToken] = useState<string>('');
  const operatorTokenRef = useRef<string>('');
  operatorTokenRef.current = operatorToken;
  const [broadcastDismissed, setBroadcastDismissed] = useState(false);
  const [membershipStatus, setMembershipStatus] =
    useState<MembershipStatusPayload>({
      tier: 'local',
      status: 'active',
      source: 'default',
      accountKey: '',
      isAdmin: false,
      strongAuth: false,
      siteConfig: {
        maintenanceMode: false,
        maintenanceMessage:
          'CTRL is undergoing scheduled Admin maintenance. Only Verified Admin has full control.',
        localMobileOnlyMode: true,
        allowOperatorLogins: true,
        broadcastMessage: '',
        latestAppVersion: '2.4.0',
        apkDownloadUrl: '',
        updateReleaseNotes: '',
        updateAnnouncedAt: '',
        updatedAt: '',
      },
      myRequests: [],
    });

  const {
    isPopupOpen: isUpdatePopupOpen,
    latestVersionLabel,
    apkDownloadUrl,
    releaseNotes: updateReleaseNotes,
    isApplying: isApplyingUpdate,
    triggerLiveUpdate,
    applyUpdate,
    skipUpdate,
  } = useAppUpdate(membershipStatus.siteConfig);

  const triggerLiveUpdateRef = useRef(triggerLiveUpdate);
  triggerLiveUpdateRef.current = triggerLiveUpdate;

  const cloudHydratedUidRef = useRef<string | null>(null);
  const workspaceDataRef = useRef({
    tasks,
    notes,
    projects,
    accounts,
    emails,
    vaultItems,
    devices,
    workflows,
    connectors,
    auditLogs,
    completedModuleIds,
  });
  workspaceDataRef.current = {
    tasks,
    notes,
    projects,
    accounts,
    emails,
    vaultItems,
    devices,
    workflows,
    connectors,
    auditLogs,
    completedModuleIds,
  };
  const [verifyBusy, setVerifyBusy] = useState(false);

  const persistCurrentWorkspaceSnapshot = useCallback(
    (explicitScope?: string) => {
      const targetScope = explicitScope || readActiveWorkspaceScope();
      if (!targetScope) return;
      saveWorkspaceSnapshot(targetScope, workspaceDataRef.current);
    },
    []
  );

  const applyWorkspaceSnapshot = useCallback(
    (nextScope: string) => {
      const prevScope = readActiveWorkspaceScope();
      if (prevScope && prevScope !== nextScope) {
        saveWorkspaceSnapshot(prevScope, workspaceDataRef.current);
      }
      if (!nextScope) {
        writeActiveWorkspaceScope('');
        return;
      }
      if (prevScope !== nextScope) {
        const snap = loadWorkspaceSnapshot(nextScope);
        setTasks((snap?.tasks as TaskItem[]) || []);
        setNotes((snap?.notes as QuickNote[]) || []);
        setProjects((snap?.projects as ProjectItem[]) || []);
        setAccounts((snap?.accounts as AccountRecord[]) || []);
        setEmails((snap?.emails as EmailRecord[]) || []);
        setVaultItems((snap?.vaultItems as VaultItem[]) || []);
        setDevices((snap?.devices as ManagedDevice[]) || []);
        setWorkflows((snap?.workflows as AutomationWorkflow[]) || []);
        setConnectors((snap?.connectors as SystemConnector[]) || []);
        setAuditLogs((snap?.auditLogs as AuditLogEntry[]) || []);
        setCompletedModuleIds(snap?.completedModuleIds || []);
        writeActiveWorkspaceScope(nextScope);
      }
    },
    [
      setTasks,
      setNotes,
      setProjects,
      setAccounts,
      setEmails,
      setVaultItems,
      setDevices,
      setWorkflows,
      setConnectors,
      setAuditLogs,
      setCompletedModuleIds,
    ]
  );
  const initialSessionKey = useMemo(() => createId(), []);
  const [sessionKey] = useLocalStorage<string>('ctrl_session_key', initialSessionKey);
  const [enrollToken, setEnrollToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('pair') || params.get('enroll');
    return raw && raw.trim() ? raw.trim() : null;
  });

  const refreshMindSkills = useCallback(async () => {
    try {
      const res = await apiFetch('/api/mind/skills');
      const data = await readApiJson<{
        ok?: boolean;
        trainedSkills?: MindSkill[];
        disabledBuiltinIds?: string[];
      }>(res);
      if (data.ok) {
        setTrainedMindSkills(data.trainedSkills || []);
        setDisabledBuiltinMindIds(data.disabledBuiltinIds || []);
      }
    } catch {
      // Built-in CTRL Mind skills still work cleanly offline
    }
  }, []);

  useEffect(() => {
    void refreshMindSkills();
  }, [refreshMindSkills]);

  const activeMindSkills = useMemo(() => {
    const trainedMap = new Map(trainedMindSkills.map((s) => [s.id, s]));
    const enabledBuiltins = BUILTIN_MIND_SKILLS.filter(
      (b) => !disabledBuiltinMindIds.includes(b.id) && !trainedMap.has(b.id)
    );
    return [...trainedMindSkills, ...enabledBuiltins];
  }, [trainedMindSkills, disabledBuiltinMindIds]);

  const appendAuditLog = useCallback(
    (
      pillar: AuditPillar,
      action: string,
      detail: string,
      status: 'Verified' | 'Warning' = 'Verified'
    ) => {
      const entry: AuditLogEntry = {
        id: createId(),
        pillar,
        action,
        detail,
        status,
        timestamp: new Date().toISOString(),
      };
      setAuditLogs((prev) => [entry, ...prev].slice(0, 100));
    },
    [setAuditLogs]
  );

  const syncedProfileUidRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setGoogleAuthError('');
        const display =
          user.displayName?.trim() ||
          user.email?.split('@')[0] ||
          'Operator';
        const scope = buildAccountScopeKey(user.uid, user.email, display);
        applyWorkspaceSnapshot(scope);
        setUserName(display);
        upsertSavedAccount({
          uid: user.uid,
          email: user.email,
          displayName: display,
          providerId: normalizeProviderId(
            user.providerData?.[0]?.providerId,
            true
          ),
          avatarUrl: user.photoURL || null,
        });
        if (syncedProfileUidRef.current !== user.uid) {
          syncedProfileUidRef.current = user.uid;
          void testConnection();
          void syncUserProfileToFirestore(user).catch(() => {
            // Non-blocking profile sync
          });
        }
      } else {
        syncedProfileUidRef.current = null;
      }
    });
    return unsubscribe;
  }, [setUserName, applyWorkspaceSnapshot]);

  useEffect(() => {
    let active = true;
    void getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user) return;
        const user = result.user;
        const display =
          user.displayName?.trim() || user.email?.split('@')[0] || 'Operator';
        setUserName(display);
        setGoogleAuthError('');
        appendAuditLog(
          'Security',
          isAdminUser(user)
            ? 'Verified Admin session authorized'
            : 'Google account signed in (redirect)',
          user.email || display
        );
        void syncUserProfileToFirestore(user).catch(() => {
          // Non-blocking profile sync
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : String(err || '');
        if (msg) {
          setGoogleAuthError(msg);
          if (msg.includes('unauthorized-domain')) {
            const host =
              typeof window !== 'undefined'
                ? window.location.hostname
                : 'this domain';
            setAlertMessage(
              `Firebase Auth: Add "${host}" under Authentication → Settings → Authorized domains in Firebase project "${FIREBASE_PROJECT_ID}".`
            );
          } else {
            setAlertMessage(msg);
          }
        }
      });
    return () => {
      active = false;
    };
  }, [setUserName, appendAuditLog]);

  const isAdmin = authReady && isAdminUser(firebaseUser);
  const effectiveTier = isAdmin ? 'admin' : membershipStatus.tier;
  const proLocked =
    membershipStatus.siteConfig.localMobileOnlyMode &&
    !isAdmin &&
    effectiveTier === 'local';

  const getAdminToken = useCallback(async () => {
    if (!firebaseUser || !isAdminUser(firebaseUser)) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  const operatorTokenPromiseRef = useRef<Promise<string | null> | null>(null);

  const ensureOperatorToken = useCallback(async (): Promise<string | null> => {
    if (firebaseUser) return null;
    if (operatorTokenRef.current) return operatorTokenRef.current;
    if (operatorTokenPromiseRef.current) {
      return operatorTokenPromiseRef.current;
    }
    const p = (async () => {
      try {
        const res = await apiFetch('/api/session/operator', { method: 'POST' });
        const data = await readApiJson<{
          operatorToken?: string;
        }>(res);
        if (res.ok && data.ok && data.operatorToken) {
          operatorTokenRef.current = data.operatorToken;
          setOperatorToken(data.operatorToken);
          return data.operatorToken;
        }
        if (res.status === 403 && data.error) {
          setAlertMessage(data.error);
        }
        return null;
      } catch {
        return null;
      } finally {
        operatorTokenPromiseRef.current = null;
      }
    })();
    operatorTokenPromiseRef.current = p;
    return p;
  }, [firebaseUser]);

  const getUserToken = useCallback(async () => {
    if (firebaseUser) return firebaseUser.getIdToken();
    if (operatorTokenRef.current) return operatorTokenRef.current;
    return ensureOperatorToken();
  }, [firebaseUser, ensureOperatorToken]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'X-CTRL-Session': sessionKey,
      'X-CTRL-Name':
        userName ||
        firebaseUser?.displayName ||
        firebaseUser?.email?.split('@')[0] ||
        'Operator',
    };
    if (firebaseUser) {
      const token = await firebaseUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } else {
      const opTok = operatorTokenRef.current || (await ensureOperatorToken());
      if (opTok) {
        headers['X-CTRL-Operator-Token'] = opTok;
        headers.Authorization = `Bearer ${opTok}`;
      }
    }
    return headers;
  }, [firebaseUser, sessionKey, userName, ensureOperatorToken]);

  const refreshMembershipStatus = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/membership/status', { headers });
      const data = await readApiJson<Partial<MembershipStatusPayload>>(res);
      if (res.ok && data.ok && data.siteConfig) {
        setMembershipStatus({
          tier: data.tier || 'local',
          status: data.status || 'active',
          source: data.source || 'default',
          accountKey: data.accountKey || '',
          isAdmin: Boolean(data.isAdmin),
          strongAuth: Boolean(data.strongAuth),
          planId: data.planId,
          planName: data.planName,
          customerSegment: data.customerSegment,
          billingCycle: data.billingCycle,
          pricePkr: data.pricePkr,
          maxDevices: data.maxDevices,
          organizationName: data.organizationName,
          expiresAt: data.expiresAt,
          siteConfig: data.siteConfig,
          myRequests: Array.isArray(data.myRequests) ? data.myRequests : [],
        });
      }
    } catch {
      // Offline / static-host fallback remains clean
    }
  }, [getAuthHeaders]);

  // Mint an in-memory HMAC operator token for local users (never stored in localStorage)
  useEffect(() => {
    if (!userName || firebaseUser || operatorToken) return;
    void ensureOperatorToken();
  }, [userName, firebaseUser, operatorToken, ensureOperatorToken]);

  useEffect(() => {
    if (!userName && !firebaseUser) return;
    void refreshMembershipStatus();
  }, [userName, firebaseUser, operatorToken, refreshMembershipStatus]);

  useEffect(() => {
    setBroadcastDismissed(false);
  }, [membershipStatus.siteConfig.broadcastMessage]);

  const handleLogin = useCallback(
    (name: string) => {
      setGoogleAuthError('');
      const scope = buildAccountScopeKey(null, null, name);
      applyWorkspaceSnapshot(scope);
      setUserName(name);
      upsertSavedAccount({
        displayName: name,
        providerId: 'local',
      });
      appendAuditLog(
        'Security',
        'Operator session authorized',
        `Signed in as ${name}`
      );
    },
    [setUserName, appendAuditLog, applyWorkspaceSnapshot]
  );

  const handleEmailSignIn = useCallback(
    async (email: string, password: string) => {
      setGoogleAuthError('');
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const user = credential.user;
      const display =
        user.displayName?.trim() || user.email?.split('@')[0] || 'Operator';
      const scope = buildAccountScopeKey(user.uid, user.email, display);
      applyWorkspaceSnapshot(scope);
      setUserName(display);
      upsertSavedAccount({
        uid: user.uid,
        email: user.email,
        displayName: display,
        providerId: 'password',
        avatarUrl: user.photoURL || null,
      });
      appendAuditLog(
        'Security',
        isAdminUser(user)
          ? 'Verified Admin session authorized'
          : 'Signed in with Email & Password',
        user.email || display
      );
      void syncUserProfileToFirestore(user).catch(() => {
        // Non-blocking profile sync (only runs once email is verified)
      });
    },
    [setUserName, appendAuditLog, applyWorkspaceSnapshot]
  );

  const handleEmailSignUp = useCallback(
    async (displayName: string, email: string, password: string) => {
      setGoogleAuthError('');
      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = credential.user;
      try {
        await updateProfile(user, { displayName });
      } catch {
        // Non-blocking display name profile update
      }
      try {
        await sendEmailVerification(user);
      } catch {
        // User can resend verification from the in-app banner
      }
      const scope = buildAccountScopeKey(user.uid, user.email, displayName);
      applyWorkspaceSnapshot(scope);
      setUserName(displayName);
      upsertSavedAccount({
        uid: user.uid,
        email: user.email,
        displayName,
        providerId: 'password',
      });
      setAlertMessage(
        `Account created for ${email}. Please verify the link sent to your Gmail to enable cloud sync across devices.`
      );
      appendAuditLog(
        'Security',
        'Created new email/password account',
        email
      );
    },
    [setUserName, appendAuditLog, applyWorkspaceSnapshot]
  );

  const handlePasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const handleChangeAccountEmail = useCallback(
    async (currentPassword: string, newEmail: string) => {
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('No email/password account is signed in.');
      }
      const cred = EmailAuthProvider.credential(
        firebaseUser.email,
        currentPassword
      );
      await reauthenticateWithCredential(firebaseUser, cred);
      await verifyBeforeUpdateEmail(firebaseUser, newEmail);
      appendAuditLog(
        'Security',
        'Requested account email change',
        newEmail
      );
    },
    [firebaseUser, appendAuditLog]
  );

  const handleChangeAccountPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('No email/password account is signed in.');
      }
      const cred = EmailAuthProvider.credential(
        firebaseUser.email,
        currentPassword
      );
      await reauthenticateWithCredential(firebaseUser, cred);
      await updatePassword(firebaseUser, newPassword);
      appendAuditLog(
        'Security',
        'Updated account password',
        firebaseUser.email
      );
    },
    [firebaseUser, appendAuditLog]
  );

  const handleSaveProfileDisplayName = useCallback(
    (next: string) => {
      setUserName(next);
      if (firebaseUser) {
        void updateProfile(firebaseUser, { displayName: next }).catch(() => {});
      }
      upsertSavedAccount({
        uid: firebaseUser?.uid || null,
        email: firebaseUser?.email || null,
        displayName: next,
        providerId: normalizeProviderId(
          firebaseUser?.providerData?.[0]?.providerId,
          Boolean(firebaseUser)
        ),
        avatarUrl,
      });
      appendAuditLog('Core', 'Updated profile display name', next);
    },
    [firebaseUser, avatarUrl, setUserName, appendAuditLog]
  );

  const handleResendVerificationEmail = useCallback(async () => {
    if (!firebaseUser || firebaseUser.emailVerified) return;
    setVerifyBusy(true);
    try {
      await sendEmailVerification(firebaseUser);
      setAlertMessage(
        `Verification link re-sent to ${firebaseUser.email || 'your email'}. Check inbox and spam folder.`
      );
    } catch (err) {
      setAlertMessage(
        err instanceof Error
          ? err.message
          : 'Could not send verification email right now. Please try again in a minute.'
      );
    } finally {
      setVerifyBusy(false);
    }
  }, [firebaseUser]);

  const handleRefreshVerification = useCallback(async () => {
    if (!firebaseUser) return;
    setVerifyBusy(true);
    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setFirebaseUser(refreshed);
      if (refreshed?.emailVerified) {
        setAlertMessage('Email verified! Cloud sync is now active for your account.');
        void syncUserProfileToFirestore(refreshed).catch(() => {});
      } else {
        setAlertMessage(
          'Email is not verified yet. Open the link from your inbox first, then tap Refresh again.'
        );
      }
    } catch {
      setAlertMessage('Could not refresh verification status. Check your internet connection.');
    } finally {
      setVerifyBusy(false);
    }
  }, [firebaseUser]);

  const handleGoogleLogin = useCallback(async (loginHint?: string) => {
    setGoogleAuthError('');
    if (loginHint && loginHint.trim()) {
      googleProvider.setCustomParameters({
        prompt: 'select_account',
        login_hint: loginHint.trim(),
      });
    } else {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
    }
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const user = credential.user;
      const display =
        user.displayName?.trim() || user.email?.split('@')[0] || 'Operator';
      const scope = buildAccountScopeKey(user.uid, user.email, display);
      applyWorkspaceSnapshot(scope);
      setUserName(display);
      upsertSavedAccount({
        uid: user.uid,
        email: user.email,
        displayName: display,
        providerId: 'google.com',
        avatarUrl: user.photoURL || null,
      });
      appendAuditLog(
        'Security',
        isAdminUser(user)
          ? 'Verified Admin session authorized'
          : 'Google account signed in',
        user.email || display
      );
      void syncUserProfileToFirestore(user).catch(() => {
        // Non-blocking profile sync; structured error already logged by handleFirestoreError
      });
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMessage = err instanceof Error ? err.message : String(err || '');
      if (
        code.includes('popup-blocked') ||
        code.includes('operation-not-supported-in-this-environment') ||
        rawMessage.includes('popup-blocked')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  }, [setUserName, appendAuditLog, applyWorkspaceSnapshot]);

  const handleGoogleRedirectLogin = useCallback(async () => {
    setGoogleAuthError('');
    await signInWithRedirect(auth, googleProvider);
  }, []);

  const handleLogout = useCallback(() => {
    const activeScope = buildAccountScopeKey(
      firebaseUser?.uid,
      firebaseUser?.email,
      userName
    );
    persistCurrentWorkspaceSnapshot(activeScope);
    const pinScope = getPinScopeKey(
      firebaseUser?.uid,
      firebaseUser?.email,
      userName
    );
    setPinSessionUnlocked(pinScope, false);
    cloudHydratedUidRef.current = null;
    syncedProfileUidRef.current = null;
    void signOut(auth);
    setUserName('');
    setOperatorToken('');
    operatorTokenRef.current = '';
    setActiveSection('dashboard');
    setSelectedCourseId(null);
  }, [
    firebaseUser?.uid,
    firebaseUser?.email,
    userName,
    persistCurrentWorkspaceSnapshot,
    setUserName,
    setActiveSection,
  ]);

  // Projects handlers
  const handleAddProject = useCallback(
    (data: Omit<ProjectItem, 'id' | 'milestones' | 'createdAt'>) => {
      const next: ProjectItem = {
        ...data,
        id: createId(),
        milestones: [],
        createdAt: new Date().toISOString(),
      };
      setProjects((prev) => [next, ...prev]);
      appendAuditLog('Core', `Created project: ${data.name}`, data.category);
    },
    [setProjects, appendAuditLog]
  );

  const handleUpdateProjectStatus = useCallback(
    (id: string, status: ProjectStatus) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status } : p))
      );
      appendAuditLog('Core', `Updated project status to ${status}`, id);
    },
    [setProjects, appendAuditLog]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== id));
      appendAuditLog('Core', 'Deleted project', id);
    },
    [setProjects, appendAuditLog]
  );

  const handleAddMilestone = useCallback(
    (projectId: string, title: string) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                milestones: [
                  ...p.milestones,
                  { id: createId(), title, done: false },
                ],
              }
            : p
        )
      );
    },
    [setProjects]
  );

  const handleToggleMilestone = useCallback(
    (projectId: string, milestoneId: string) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                milestones: p.milestones.map((m) =>
                  m.id === milestoneId ? { ...m, done: !m.done } : m
                ),
              }
            : p
        )
      );
    },
    [setProjects]
  );

  const handleDeleteMilestone = useCallback(
    (projectId: string, milestoneId: string) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                milestones: p.milestones.filter((m) => m.id !== milestoneId),
              }
            : p
        )
      );
    },
    [setProjects]
  );

  // Accounts & Email handlers
  const handleAddAccount = useCallback(
    (data: Omit<AccountRecord, 'id' | 'createdAt'>) => {
      const next: AccountRecord = {
        ...data,
        id: createId(),
        createdAt: new Date().toISOString(),
      };
      setAccounts((prev) => [next, ...prev]);
      appendAuditLog(
        'Security',
        `Registered account: ${data.service}`,
        data.identifier
      );
    },
    [setAccounts, appendAuditLog]
  );

  const handleToggleAccount2FA = useCallback(
    (id: string) => {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === id ? { ...a, twoFactorEnabled: !a.twoFactorEnabled } : a
        )
      );
    },
    [setAccounts]
  );

  const handleUpdateAccountTotp = useCallback(
    (id: string, totpSecret: string) => {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === id
            ? {
                ...a,
                totpSecret: totpSecret || undefined,
                twoFactorEnabled: totpSecret ? true : a.twoFactorEnabled,
              }
            : a
        )
      );
      appendAuditLog(
        'Security',
        totpSecret ? 'Configured 2FA TOTP key' : 'Cleared 2FA TOTP key',
        id
      );
    },
    [setAccounts, appendAuditLog]
  );

  const handleDeleteAccount = useCallback(
    (id: string) => {
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      appendAuditLog('Security', 'Removed account record', id);
    },
    [setAccounts, appendAuditLog]
  );

  const handleSaveEmail = useCallback(
    (to: string, subject: string, body: string, folder: EmailFolder) => {
      const next: EmailRecord = {
        id: createId(),
        to,
        subject,
        body,
        folder,
        updatedAt: new Date().toISOString(),
      };
      setEmails((prev) => [next, ...prev]);
      appendAuditLog('Core', `Email ${folder}: ${subject}`, `To: ${to}`);
    },
    [setEmails, appendAuditLog]
  );

  const handleDeleteEmail = useCallback(
    (id: string) => {
      setEmails((prev) => prev.filter((e) => e.id !== id));
    },
    [setEmails]
  );

  // Device Fleet handlers
  const handleAddDevice = useCallback(
    (deviceData: Omit<ManagedDevice, 'id' | 'createdAt'>) => {
      const next: ManagedDevice = {
        ...deviceData,
        id: createId(),
        createdAt: new Date().toISOString(),
      };
      setDevices((prev) => [next, ...prev]);
      appendAuditLog(
        'Core',
        `Registered device: ${deviceData.name}`,
        `${deviceData.kind} · ${deviceData.os}`
      );
    },
    [setDevices, appendAuditLog]
  );

  const handleDeleteDevice = useCallback(
    (id: string) => {
      setDevices((prev) => prev.filter((d) => d.id !== id));
      appendAuditLog('Core', 'Removed device from fleet', `Device ID ${id}`);
    },
    [setDevices, appendAuditLog]
  );

  // Connectors handlers
  const handleAddConnector = useCallback(
    (data: Omit<SystemConnector, 'id' | 'createdAt'>) => {
      const next: SystemConnector = {
        ...data,
        id: createId(),
        createdAt: new Date().toISOString(),
      };
      setConnectors((prev) => [next, ...prev]);
      appendAuditLog('Core', `Added API connector: ${data.name}`, data.endpointUrl);
    },
    [setConnectors, appendAuditLog]
  );

  const handleDeleteConnector = useCallback(
    (id: string) => {
      setConnectors((prev) => prev.filter((c) => c.id !== id));
      appendAuditLog('Core', 'Removed API connector', id);
    },
    [setConnectors, appendAuditLog]
  );

  const handleUpdateConnectorResult = useCallback(
    (id: string, status: number, latencyMs: number) => {
      setConnectors((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                lastStatus: status,
                lastLatencyMs: latencyMs,
                lastCheckedAt: new Date().toISOString(),
              }
            : c
        )
      );
    },
    [setConnectors]
  );

  // Automation Workflow handlers
  const handleAddWorkflow = useCallback(
    (
      name: string,
      description: string,
      steps: WorkflowStep[],
      trigger: WorkflowTrigger = 'manual',
      intervalMinutes?: number
    ) => {
      const next: AutomationWorkflow = {
        id: createId(),
        name,
        description,
        steps,
        trigger,
        intervalMinutes,
        createdAt: new Date().toISOString(),
      };
      setWorkflows((prev) => [next, ...prev]);
      appendAuditLog(
        'Automation',
        `Created workflow: ${name}`,
        `${steps.length} steps · trigger: ${trigger}`
      );
    },
    [setWorkflows, appendAuditLog]
  );

  const handleDeleteWorkflow = useCallback(
    (id: string) => {
      setWorkflows((prev) => prev.filter((w) => w.id !== id));
      appendAuditLog('Automation', 'Deleted workflow', `Workflow ID ${id}`);
    },
    [setWorkflows, appendAuditLog]
  );

  const handleExecuteWorkflow = useCallback(
    async (workflow: AutomationWorkflow) => {
      const results: { stepLabel: string; ok: boolean; detail: string }[] = [];

      for (const step of workflow.steps) {
        if (step.actionType === 'create-task') {
          const nextTask: TaskItem = {
            id: createId(),
            text: step.target,
            completed: false,
            createdAt: new Date().toISOString(),
          };
          setTasks((prev) => [nextTask, ...prev]);
          results.push({
            stepLabel: step.label,
            ok: true,
            detail: `Task added: "${step.target}"`,
          });
        } else if (step.actionType === 'create-note') {
          const nextNote: QuickNote = {
            id: createId(),
            title: step.label || 'Automated Note',
            text: step.target,
            createdAt: new Date().toISOString(),
          };
          setNotes((prev) => [nextNote, ...prev]);
          results.push({
            stepLabel: step.label,
            ok: true,
            detail: `Saved note "${nextNote.title}".`,
          });
        } else if (step.actionType === 'trigger-notification') {
          if (typeof Notification === 'undefined') {
            results.push({
              stepLabel: step.label,
              ok: false,
              detail: 'Desktop Notification API unavailable in this browser.',
            });
          } else {
            let perm = Notification.permission;
            if (perm === 'default') {
              perm = await Notification.requestPermission();
            }
            if (perm === 'granted') {
              new Notification(`CTRL · ${workflow.name}`, {
                body: step.target,
              });
              results.push({
                stepLabel: step.label,
                ok: true,
                detail: 'Desktop notification sent.',
              });
            } else {
              results.push({
                stepLabel: step.label,
                ok: false,
                detail: 'Browser notification permission denied.',
              });
            }
          }
        } else if (step.actionType === 'copy-text') {
          try {
            await navigator.clipboard.writeText(step.target);
            results.push({
              stepLabel: step.label,
              ok: true,
              detail: 'Copied to system clipboard.',
            });
          } catch {
            results.push({
              stepLabel: step.label,
              ok: false,
              detail: 'Clipboard permission denied in browser.',
            });
          }
        } else if (step.actionType === 'open-url') {
          if (/^https?:\/\//i.test(step.target)) {
            setInAppTarget({
              title: step.label || 'Workflow Output',
              url: step.target,
              category: 'Automation Step',
              description: `Executed inside workflow: ${workflow.name}`,
            });
            results.push({
              stepLabel: step.label,
              ok: true,
              detail: `Opened ${step.target} inside CTRL`,
            });
          } else {
            results.push({
              stepLabel: step.label,
              ok: false,
              detail: 'Skipped invalid URL (must start with http/https).',
            });
          }
        } else if (step.actionType === 'http-webhook') {
          try {
            const parsed = new URL(step.target);
            const isLocal =
              parsed.hostname === '127.0.0.1' ||
              parsed.hostname === 'localhost';
            if (isLocal) {
              const res = await fetch(step.target, { method: 'GET' });
              results.push({
                stepLabel: step.label,
                ok: res.ok,
                detail: `Local endpoint responded HTTP ${res.status}`,
              });
            } else {
              const token = await getUserToken();
              if (!token) {
                results.push({
                  stepLabel: step.label,
                  ok: false,
                  detail: 'Sign in with Google to run server HTTPS webhook probes.',
                });
              } else {
                const res = await apiFetch('/api/connectors/probe', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({ url: step.target, method: 'GET' }),
                });
                const data = await readApiJson<{
                  status?: number;
                  latencyMs?: number;
                }>(res);
                results.push({
                  stepLabel: step.label,
                  ok: Boolean(data.ok),
                  detail: data.error
                    ? data.error
                    : `HTTPS probe HTTP ${data.status} (${data.latencyMs}ms)`,
                });
              }
            }
          } catch {
            results.push({
              stepLabel: step.label,
              ok: false,
              detail: 'Invalid or unreachable webhook URL.',
            });
          }
        } else if (step.actionType === 'ping-device') {
          const targetDevice = devices.find((d) => d.id === step.target);
          if (!targetDevice || !targetDevice.agentUrl) {
            results.push({
              stepLabel: step.label,
              ok: false,
              detail: 'Target device or Agent URL not configured.',
            });
          } else {
            try {
              const res = await fetch(`${targetDevice.agentUrl}/health`, {
                headers: targetDevice.authToken
                  ? { Authorization: `Bearer ${targetDevice.authToken}` }
                  : undefined,
              });
              results.push({
                stepLabel: step.label,
                ok: res.ok,
                detail: res.ok
                  ? `${targetDevice.name} responded HTTP ${res.status}`
                  : `${targetDevice.name} returned HTTP ${res.status}`,
              });
            } catch {
              results.push({
                stepLabel: step.label,
                ok: false,
                detail: `${targetDevice.name} unreachable from browser.`,
              });
            }
          }
        }
      }

      setWorkflows((prev) =>
        prev.map((w) =>
          w.id === workflow.id
            ? { ...w, lastRunAt: new Date().toISOString() }
            : w
        )
      );

      const allOk = results.every((r) => r.ok);
      appendAuditLog(
        'Automation',
        `Executed workflow: ${workflow.name}`,
        `${results.filter((r) => r.ok).length}/${results.length} steps succeeded`,
        allOk ? 'Verified' : 'Warning'
      );

      return results;
    },
    [devices, getUserToken, setNotes, setTasks, setWorkflows, appendAuditLog]
  );

  // Real workflow scheduler (on-login & interval triggers)
  const workflowsRef = useRef(workflows);
  workflowsRef.current = workflows;
  const executeRef = useRef(handleExecuteWorkflow);
  executeRef.current = handleExecuteWorkflow;
  const onLoginRanRef = useRef(false);

  useEffect(() => {
    if (!userName && !firebaseUser) {
      onLoginRanRef.current = false;
      return;
    }
    if (!onLoginRanRef.current) {
      onLoginRanRef.current = true;
      const loginFlows = workflowsRef.current.filter(
        (w) => w.trigger === 'on-login'
      );
      for (const wf of loginFlows) {
        void executeRef.current(wf);
      }
    }
  }, [userName, firebaseUser]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const wf of workflowsRef.current) {
        if (wf.trigger !== 'interval') continue;
        const intervalMs = (wf.intervalMinutes || 15) * 60 * 1000;
        const lastMs = wf.lastRunAt ? Date.parse(wf.lastRunAt) : 0;
        if (!lastMs || now - lastMs >= intervalMs) {
          void executeRef.current(wf);
        }
      }
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Course handlers
  const handleToggleCourseComplete = useCallback(
    (moduleId: string) => {
      setCompletedModuleIds((prev) => {
        const removing = prev.includes(moduleId);
        appendAuditLog(
          'Security',
          removing ? 'Reopened defense module' : 'Completed defense module',
          moduleId
        );
        return removing
          ? prev.filter((id) => id !== moduleId)
          : [...prev, moduleId];
      });
    },
    [setCompletedModuleIds, appendAuditLog]
  );

  // Tasks handlers
  const handleAddTask = useCallback(
    (text: string) => {
      const next: TaskItem = {
        id: createId(),
        text,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      setTasks((prev) => [next, ...prev]);
      appendAuditLog('Core', 'Added task', text);
    },
    [setTasks, appendAuditLog]
  );

  const handleToggleTask = useCallback(
    (id: string) => {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === id ? { ...task, completed: !task.completed } : task
        )
      );
    },
    [setTasks]
  );

  const handleDeleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => prev.filter((task) => task.id !== id));
    },
    [setTasks]
  );

  // Quick Notes handlers
  const handleAddNote = useCallback(
    (title: string, text: string) => {
      const next: QuickNote = {
        id: createId(),
        title,
        text,
        createdAt: new Date().toISOString(),
      };
      setNotes((prev) => [next, ...prev]);
      appendAuditLog('Intelligence', `Saved note: ${title}`, text);
    },
    [setNotes, appendAuditLog]
  );

  const handleDeleteNote = useCallback(
    (id: string) => {
      setNotes((prev) => prev.filter((note) => note.id !== id));
    },
    [setNotes]
  );

  // Vault handlers
  const handleAddVaultItem = useCallback(
    (
      title: string,
      category: VaultCategory,
      text: string,
      cryptoMeta?: { encrypted: boolean; iv: string; salt: string }
    ) => {
      const next: VaultItem = {
        id: createId(),
        title,
        category,
        text,
        ...(cryptoMeta
          ? {
              encrypted: cryptoMeta.encrypted,
              iv: cryptoMeta.iv,
              salt: cryptoMeta.salt,
            }
          : {}),
        createdAt: new Date().toISOString(),
      };
      setVaultItems((prev) => [next, ...prev]);
      appendAuditLog(
        'Security',
        cryptoMeta?.encrypted
          ? `Stored AES-256-GCM Vault entry (${category})`
          : `Stored Vault entry (${category})`,
        title
      );
    },
    [setVaultItems, appendAuditLog]
  );

  const handleDeleteVaultItem = useCallback(
    (id: string) => {
      setVaultItems((prev) => prev.filter((item) => item.id !== id));
      appendAuditLog('Security', 'Removed Vault entry', `Item ID ${id}`);
    },
    [setVaultItems, appendAuditLog]
  );

  // Backup Export / Import handlers
  const handleExportBackup = useCallback(() => {
    const json = buildWorkspaceBackup({
      tasks,
      notes,
      projects,
      accounts,
      vaultItems,
      workflows,
      devices,
      connectors,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ctrl-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    appendAuditLog('Monitoring', 'Exported workspace backup JSON', 'Full snapshot');
  }, [
    tasks,
    notes,
    projects,
    accounts,
    vaultItems,
    workflows,
    devices,
    connectors,
    appendAuditLog,
  ]);

  const handleImportBackup = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const parsed = parseWorkspaceBackup(rawJson);
      if (!parsed) {
        return { ok: false, message: 'Invalid CTRL backup JSON file.' };
      }
      if (parsed.tasks) setTasks(parsed.tasks);
      if (parsed.notes) setNotes(parsed.notes);
      if (parsed.projects) setProjects(parsed.projects);
      if (parsed.accounts) setAccounts(parsed.accounts);
      if (parsed.vaultItems) setVaultItems(parsed.vaultItems);
      if (parsed.workflows) setWorkflows(parsed.workflows);
      if (parsed.devices) setDevices(parsed.devices);
      if (parsed.connectors) setConnectors(parsed.connectors);
      appendAuditLog('Monitoring', 'Restored workspace from JSON backup', 'Verified restore');
      return { ok: true, message: 'Workspace backup restored cleanly.' };
    },
    [
      setTasks,
      setNotes,
      setProjects,
      setAccounts,
      setVaultItems,
      setWorkflows,
      setDevices,
      setConnectors,
      appendAuditLog,
    ]
  );

  // Local CTRL Intelligence Plan Execution
  const handleExecuteInstruction = useCallback(
    (plan: CtrlExecutionPlan) => {
      switch (plan.actionKind) {
        case 'open-url':
          if (plan.payload.url) {
            setInAppTarget({
              title: plan.payload.title || 'CTRL Output',
              url: plan.payload.url,
              category: 'Command Output',
              description: `Instruction: ${plan.instruction}`,
            });
            appendAuditLog('Core', plan.objective, plan.payload.url);
            return `Executed: Opened ${plan.payload.title || plan.payload.url} inside CTRL.`;
          }
          return 'No URL provided.';
        case 'security-scan':
          setActiveSection('security');
          appendAuditLog(
            'Security',
            plan.objective,
            'Opened Security Hub for real-time hygiene audit'
          );
          return 'Executed: Opened Security Hub & Threat Lab for posture audit.';
        case 'health-check':
          setActiveSection('monitoring');
          appendAuditLog(
            'Monitoring',
            plan.objective,
            'Opened Monitoring & Data Intelligence'
          );
          return 'Executed: Opened Monitoring & Data Intelligence dashboard.';
        case 'create-vault':
          handleAddVaultItem(
            plan.payload.title || 'Vault Entry',
            plan.payload.vaultCategory || 'Note',
            plan.payload.text || plan.instruction
          );
          setActiveSection('security');
          return `Executed: Stored "${plan.payload.title}" in Cyber Vault.`;
        case 'create-project':
          handleAddProject({
            name: plan.payload.title || 'New CTRL Project',
            category: 'General',
            status: 'Active',
            deadline: '',
            url: '',
            description: `Created via CTRL Instruction: "${plan.instruction}"`,
          });
          setActiveSection('projects');
          return `Executed: Created project "${plan.payload.title}" and opened Projects.`;
        case 'create-account':
          handleAddAccount({
            service: plan.payload.title || 'Platform Account',
            category: 'Work',
            identifier: plan.payload.text || userName,
            secret: '',
            loginUrl: '',
            twoFactorEnabled: true,
            notes: 'Created via CTRL Instruction',
          });
          setActiveSection('comms');
          return `Executed: Added account "${plan.payload.title}" in Accounts & Email.`;
        case 'draft-email':
          setEmailDraftSeed({
            to: plan.payload.to || '',
            subject: plan.payload.subject || 'CTRL Follow-Up',
          });
          setActiveSection('comms');
          appendAuditLog(
            'Intelligence',
            plan.objective,
            plan.payload.to || plan.payload.subject || ''
          );
          return `Executed: Prepared email draft in Accounts & Email.`;
        case 'create-task':
          handleAddTask(plan.payload.text || plan.instruction);
          return `Executed: Added task "${plan.payload.text}" to Today's Tasks.`;
        case 'create-note':
          handleAddNote(
            plan.payload.title || 'CTRL Note',
            plan.payload.text || plan.instruction
          );
          return `Executed: Saved note to Quick Notes.`;
        case 'navigate':
          if (plan.payload.section) {
            setActiveSection(plan.payload.section);
            appendAuditLog('Intelligence', plan.objective, plan.instruction);
            return `Executed: Opened ${plan.payload.section}.`;
          }
          return 'Navigation target missing.';
        default:
          handleAddNote('CTRL Directive', plan.payload.text || plan.instruction);
          return `Executed: Recorded directive "${plan.payload.text}" in Quick Notes & Monitoring.`;
      }
    },
    [
      appendAuditLog,
      handleAddVaultItem,
      handleAddProject,
      handleAddAccount,
      handleAddTask,
      handleAddNote,
      userName,
    ]
  );

  const analytics = useMemo(
    () =>
      computeWorkspaceAnalytics({
        tasks,
        projects,
        accounts,
        vaultItems,
        devices,
        workflows,
        logs: auditLogs,
      }),
    [tasks, projects, accounts, vaultItems, devices, workflows, auditLogs]
  );

  const workspaceContext: MindWorkspaceContext = useMemo(
    () => ({
      operatorName: userName || firebaseUser?.displayName || 'Operator',
      isAdmin,
      tasksTotal: tasks.length,
      tasksCompleted: tasks.filter((t) => t.completed).length,
      notesCount: notes.length,
      projectsCount: projects.length,
      accountsCount: accounts.length,
      emailsCount: emails.length,
      vaultCount: vaultItems.length,
      encryptedVaultCount: vaultItems.filter((v) => v.encrypted).length,
      devicesCount: devices.length,
      workflowsCount: workflows.length,
      connectorsCount: connectors.length,
      analytics,
    }),
    [
      userName,
      firebaseUser,
      isAdmin,
      tasks,
      notes.length,
      projects.length,
      accounts.length,
      emails.length,
      vaultItems,
      devices.length,
      workflows.length,
      connectors.length,
      analytics,
    ]
  );

  const handleLearnMindCandidate = useCallback(
    async (candidate: {
      topic: string;
      insightText: string;
      concepts: string[];
      qualityReason: string;
    }): Promise<boolean> => {
      try {
        const res = await apiFetch('/api/mind/learn-candidate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...candidate,
            authorLabel: userName || firebaseUser?.email || 'Operator',
          }),
        });
        const data = await readApiJson<Record<string, unknown>>(res);
        return Boolean(res.ok && data.ok);
      } catch {
        return false;
      }
    },
    [userName, firebaseUser]
  );

  const searchCandidates: TopSearchCandidate[] = useMemo(() => {
    const items: TopSearchCandidate[] = [];

    for (const nav of NAV_ITEMS) {
      items.push({
        id: `nav-${nav.id}`,
        label: nav.label,
        category: 'Section',
        sublabel: `Open ${nav.label} workspace`,
        targetSection: nav.id,
      });
    }

    for (const [key, url] of Object.entries(SEARCH_SHORTCUTS)) {
      items.push({
        id: `shortcut-${key}`,
        label: key,
        category: 'Connector',
        sublabel: url,
        externalUrl: url,
      });
    }

    for (const c of connectors) {
      items.push({
        id: `conn-${c.id}`,
        label: c.name,
        category: 'Connector',
        sublabel: c.endpointUrl,
        targetSection: 'systems',
      });
    }

    for (const p of projects) {
      items.push({
        id: `proj-${p.id}`,
        label: p.name,
        category: 'Project',
        sublabel: `${p.category} · ${p.status}`,
        targetSection: 'projects',
      });
    }

    for (const a of accounts) {
      items.push({
        id: `acc-${a.id}`,
        label: a.service,
        category: 'Account',
        sublabel: `${a.category} · ${a.identifier}`,
        targetSection: 'comms',
      });
    }

    for (const t of tasks) {
      items.push({
        id: `task-${t.id}`,
        label: t.text,
        category: 'Task',
        sublabel: t.completed ? 'Completed task' : 'Pending task',
        targetSection: 'dashboard',
      });
    }

    for (const n of notes) {
      items.push({
        id: `note-${n.id}`,
        label: n.title,
        category: 'Note',
        sublabel: n.text.slice(0, 72),
        targetSection: 'dashboard',
      });
    }

    for (const v of vaultItems) {
      items.push({
        id: `vault-${v.id}`,
        label: v.title,
        category: 'Vault',
        sublabel: `${v.category}${v.encrypted ? ' · AES-256 Encrypted' : ''}`,
        targetSection: 'security',
      });
    }

    for (const d of devices) {
      items.push({
        id: `dev-${d.id}`,
        label: d.name,
        category: 'Device',
        sublabel: `${d.kind} · ${d.os}`,
        targetSection: 'systems',
      });
    }

    for (const w of workflows) {
      items.push({
        id: `wf-${w.id}`,
        label: w.name,
        category: 'Workflow',
        sublabel: `${w.steps.length} steps · ${w.trigger}`,
        targetSection: 'automation',
      });
    }

    for (const skill of activeMindSkills) {
      items.push({
        id: `mind-${skill.id}`,
        label: skill.conceptTitle,
        category: 'CTRL Mind',
        sublabel: `${skill.domain} · ${skill.conceptTags.slice(0, 3).join(', ')}`,
        targetSection: 'mind',
      });
    }

    return items;
  }, [
    connectors,
    projects,
    accounts,
    tasks,
    notes,
    vaultItems,
    devices,
    workflows,
    activeMindSkills,
  ]);

  const handleSelectSearchCandidate = useCallback(
    (candidate: TopSearchCandidate) => {
      if (candidate.externalUrl) {
        setInAppTarget({
          title: candidate.label,
          url: candidate.externalUrl,
          category: candidate.category,
          description: candidate.sublabel,
        });
        appendAuditLog(
          'Core',
          `Opened ${candidate.label} inside CTRL`,
          candidate.externalUrl
        );
        return;
      }

      if (candidate.targetSection) {
        if (candidate.category === 'CTRL Mind') {
          setIncomingMindPrompt(candidate.label);
        }
        setActiveSection(candidate.targetSection);
        if (candidate.targetSection !== 'security') {
          setSelectedCourseId(null);
        }
        appendAuditLog(
          'Intelligence',
          `Search opened ${candidate.label}`,
          `${candidate.category} -> ${candidate.targetSection}`
        );
      }
    },
    [appendAuditLog]
  );

  const handleCommandSearch = useCallback(
    (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return;
      const normalized = trimmed.toLowerCase();

      if (SEARCH_SHORTCUTS[normalized]) {
        setInAppTarget({
          title: normalized.toUpperCase(),
          url: SEARCH_SHORTCUTS[normalized],
          category: 'Connector Shortcut',
          description: 'Opened inside CTRL workspace viewer',
        });
        appendAuditLog(
          'Core',
          `Opened ${normalized} inside CTRL`,
          SEARCH_SHORTCUTS[normalized]
        );
        return;
      }

      if (SECTION_COMMANDS[normalized]) {
        const nextSec = SECTION_COMMANDS[normalized];
        if (nextSec === 'admin-panel' && !isAdmin) return;
        setActiveSection(nextSec);
        if (nextSec !== 'security') {
          setSelectedCourseId(null);
        }
        appendAuditLog(
          'Intelligence',
          `Navigated to ${nextSec}`,
          `Command bar input: "${trimmed}"`
        );
        return;
      }

      const plan = analyzeCtrlInstruction(
        trimmed,
        userName || firebaseUser?.displayName || 'Operator'
      );

      if (plan.actionKind !== 'log-note') {
        const report = handleExecuteInstruction(plan);
        setAlertMessage(report);
        return;
      }

      setIncomingMindPrompt(trimmed);
      setActiveSection('mind');
      appendAuditLog(
        'Intelligence',
        'Routed search query to CTRL Mind',
        trimmed
      );
    },
    [
      appendAuditLog,
      firebaseUser,
      handleExecuteInstruction,
      userName,
    ]
  );

  const handleExecuteMindAction = useCallback(
    (actionType: MindActionType, actionTarget?: string): string => {
      switch (actionType) {
        case 'navigate': {
          const target = (actionTarget as NavSection | undefined) || 'dashboard';
          setActiveSection(target);
          appendAuditLog('Intelligence', `CTRL Mind opened ${target}`, target);
          return `Opened ${target}.`;
        }
        case 'run-audit':
          setActiveSection('security');
          appendAuditLog(
            'Security',
            'CTRL Mind launched security audit',
            'Opened Security Hub'
          );
          return 'Opened Security Hub.';
        case 'create-task': {
          const text = (actionTarget || 'Review CTRL workspace').trim();
          handleAddTask(text);
          return `Added task "${text}" to Command Center.`;
        }
        case 'create-note': {
          const text = (actionTarget || 'CTRL Mind Insight').trim();
          handleAddNote('CTRL Mind Note', text);
          return 'Saved note to Quick Notes.';
        }
        case 'create-project': {
          const title = (actionTarget || 'CTRL Mind Project').trim();
          handleAddProject({
            name: title,
            category: 'General',
            status: 'Active',
            deadline: '',
            url: '',
            description: 'Initialized via CTRL Mind',
          });
          setActiveSection('projects');
          return `Created project "${title}" and opened Projects.`;
        }
        default:
          return 'No workspace action required.';
      }
    },
    [appendAuditLog, handleAddTask, handleAddNote, handleAddProject]
  );

  // Silent debounced workspace sync so all account records and dates stay up to date
  useEffect(() => {
    if (!userName && !firebaseUser) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      try {
        const token = firebaseUser ? await firebaseUser.getIdToken() : null;
        if (cancelled) return;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        } else if (operatorTokenRef.current) {
          headers['X-CTRL-Operator-Token'] = operatorTokenRef.current;
        }
        await apiFetch('/api/account/sync', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sessionKey,
            displayName:
              userName ||
              firebaseUser?.displayName ||
              firebaseUser?.email?.split('@')[0] ||
              'Operator',
            providerId:
              firebaseUser?.providerData?.[0]?.providerId ||
              (firebaseUser ? 'google.com' : 'operator-session'),
            platform:
              typeof navigator !== 'undefined'
                ? navigator.platform || 'Web Client'
                : 'Web Client',
            accountCreatedAt: firebaseUser?.metadata?.creationTime,
            lastLoginAt: firebaseUser?.metadata?.lastSignInTime,
            workspace: {
              tasks,
              notes,
              projects,
              accounts: accounts.map(({ secret, ...rest }) => ({
                ...rest,
                hasSecret: Boolean(secret),
              })),
              emails,
              vaultItems: vaultItems.map(
                ({ id, title, category, encrypted, createdAt }) => ({
                  id,
                  title,
                  category,
                  encrypted: Boolean(encrypted),
                  createdAt,
                })
              ),
              devices,
              workflows,
              connectors,
              auditLogs,
              completedModuleIds,
            },
          }),
        });
      } catch {
        // Silent background sync
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    userName,
    firebaseUser,
    sessionKey,
    getUserToken,
    tasks,
    notes,
    projects,
    accounts,
    emails,
    vaultItems,
    devices,
    workflows,
    connectors,
    auditLogs,
    completedModuleIds,
  ]);

  // Cross-Device Cloud Sync (Firestore hydration on verified Google login + debounced cloud save)
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      cloudHydratedUidRef.current = null;
      return;
    }
    if (cloudHydratedUidRef.current === firebaseUser.uid) return;

    let cancelled = false;
    void loadWorkspaceFromFirestore(firebaseUser)
      .then((cloud) => {
        if (cancelled) return;
        if (cloud) {
          setTasks(cloud.tasks as TaskItem[]);
          setNotes(cloud.notes as QuickNote[]);
          setProjects(cloud.projects as ProjectItem[]);
          setAccounts(cloud.accounts as AccountRecord[]);
          setEmails(cloud.emails as EmailRecord[]);
          setVaultItems(cloud.vaultItems as VaultItem[]);
          setDevices(cloud.devices as ManagedDevice[]);
          setWorkflows(cloud.workflows as AutomationWorkflow[]);
          setConnectors(cloud.connectors as SystemConnector[]);
          setCompletedModuleIds(cloud.completedModuleIds);
        }
        cloudHydratedUidRef.current = firebaseUser.uid;
      })
      .catch(() => {
        cloudHydratedUidRef.current = firebaseUser.uid;
      });

    return () => {
      cancelled = true;
    };
  }, [
    firebaseUser,
    setTasks,
    setNotes,
    setProjects,
    setAccounts,
    setEmails,
    setVaultItems,
    setDevices,
    setWorkflows,
    setConnectors,
    setCompletedModuleIds,
  ]);

  useEffect(() => {
    if (
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      cloudHydratedUidRef.current !== firebaseUser.uid
    ) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      void saveWorkspaceToFirestore(firebaseUser, {
        tasks,
        notes,
        projects,
        accounts,
        emails,
        vaultItems,
        devices,
        workflows,
        connectors,
        completedModuleIds,
      }).catch(() => {
        // Non-blocking background cloud save
      });
    }, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    firebaseUser,
    tasks,
    notes,
    projects,
    accounts,
    emails,
    vaultItems,
    devices,
    workflows,
    connectors,
    completedModuleIds,
  ]);

  // Real-Time Workspace WebSocket (Instant CTRL Mail & Background Schedule notifications)
  useEffect(() => {
    if (!userName && !firebaseUser) return;
    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connectWs = async () => {
      if (cancelled || typeof window === 'undefined') return;
      const token = firebaseUser ? await firebaseUser.getIdToken() : null;
      if (cancelled) return;

      ws = new WebSocket(getWebSocketUrl());

      ws.addEventListener('open', () => {
        ws?.send(
          JSON.stringify({
            type: 'workspace-auth',
            token: token || undefined,
            operatorToken: !token ? operatorTokenRef.current || undefined : undefined,
            sessionKey,
          })
        );
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            message?:
              | string
              | { fromName?: string; fromAddress?: string; subject?: string };
            name?: string;
            actionType?: string;
            target?: string;
            summary?: string;
            entry?: { ok?: boolean; detail?: string };
            latestAppVersion?: string;
            apkDownloadUrl?: string;
            updateReleaseNotes?: string;
            updateAnnouncedAt?: string;
          };

          if (msg.type === 'membership:updated') {
            void refreshMembershipStatus();
            setAlertMessage(
              'Your CTRL Membership status was updated.'
            );
          } else if (msg.type === 'app:update-available') {
            void refreshMembershipStatus();
            triggerLiveUpdateRef.current({
              latestAppVersion: msg.latestAppVersion,
              apkDownloadUrl: msg.apkDownloadUrl,
              updateReleaseNotes: msg.updateReleaseNotes,
              updateAnnouncedAt: msg.updateAnnouncedAt || new Date().toISOString(),
            });
          } else if (msg.type === 'site:broadcast') {
            void refreshMembershipStatus();
            if (typeof msg.message === 'string' && msg.message.trim()) {
              setAlertMessage(`Admin Notice: ${msg.message}`);
            }
          } else if (msg.type === 'device:updated') {
            setDeviceRefreshNonce((n) => n + 1);
          } else if (msg.type === 'connect:request') {
            const payload = msg as { request?: ConnectRequestRecord };
            const req = payload.request;
            if (
              req &&
              req.status === 'pending' &&
              req.requesterSessionId !== sessionKey &&
              (req.targetMode === 'any' || req.targetMode === detectedMode)
            ) {
              setConnectReqError('');
              setIncomingConnectReq(req);
            }
          } else if (msg.type === 'connect:resolved') {
            const payload = msg as {
              requestId?: string;
              status?: string;
              deviceName?: string;
            };
            if (payload.requestId && payload.status) {
              setLastConnectResolved({
                requestId: payload.requestId,
                status: payload.status,
                deviceName: payload.deviceName,
              });
              setIncomingConnectReq((prev) =>
                prev && prev.id === payload.requestId ? null : prev
              );
              if (payload.status === 'approved') {
                setDeviceRefreshNonce((n) => n + 1);
              }
            }
          } else if (
            msg.type === 'chat:message' &&
            msg.message &&
            typeof msg.message === 'object'
          ) {
            setChatRefreshNonce((n) => n + 1);
            const chatMsg = msg.message as {
              direction?: string;
              senderName?: string;
              text?: string;
            };
            if (chatMsg.direction === 'inbound') {
              const sender = chatMsg.senderName || 'Synced App';
              const preview = (chatMsg.text || '').slice(0, 80);
              setAlertMessage(`New message from ${sender}: "${preview}"`);
              appendAuditLog('Core', `Chat Sync inbound from ${sender}`, preview);
            }
          } else if (
            msg.type === 'mail:received' &&
            msg.message &&
            typeof msg.message === 'object'
          ) {
            setMailRefreshNonce((n) => n + 1);
            const sender =
              msg.message.fromName || msg.message.fromAddress || 'CTRL Mail';
            const subj = msg.message.subject || 'New Message';
            setAlertMessage(`New CTRL Mail from ${sender}: "${subj}"`);
            appendAuditLog('Core', `CTRL Mail received from ${sender}`, subj);
          } else if (msg.type === 'scheduler:run' && msg.name) {
            setScheduleRefreshNonce((n) => n + 1);
            appendAuditLog(
              'Automation',
              `24/7 Schedule: ${msg.name}`,
              msg.entry?.detail || 'Executed',
              msg.entry?.ok === false ? 'Warning' : 'Verified'
            );
            if (msg.actionType === 'create-task' && msg.target) {
              setTasks((prev) => [
                {
                  id: createId(),
                  text: msg.target!,
                  completed: false,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
            } else if (msg.actionType === 'create-note' && msg.target) {
              setNotes((prev) => [
                {
                  id: createId(),
                  title: msg.name || 'Scheduled Note',
                  text: msg.target!,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
            } else if (msg.actionType === 'ctrl-alert' && msg.target) {
              setAlertMessage(`Schedule "${msg.name}": ${msg.target}`);
            }
          } else if (msg.type === 'webhook:triggered' && msg.name) {
            setScheduleRefreshNonce((n) => n + 1);
            const summary = msg.summary || `Inbound event received by "${msg.name}"`;
            appendAuditLog('Automation', `Webhook: ${msg.name}`, summary, 'Verified');
            if (msg.actionType === 'create-task') {
              setTasks((prev) => [
                {
                  id: createId(),
                  text: `[${msg.name}] ${summary}`,
                  completed: false,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
            } else if (msg.actionType === 'create-note') {
              setNotes((prev) => [
                {
                  id: createId(),
                  title: `Webhook: ${msg.name}`,
                  text: summary,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
            } else {
              setAlertMessage(`Webhook "${msg.name}": ${summary}`);
            }
          }
        } catch {
          // Ignore malformed WS message
        }
      });

      ws.addEventListener('close', () => {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(() => {
            void connectWs();
          }, 3000);
        }
      });
    };

    void connectWs();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (ws && ws.readyState <= WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [
    userName,
    firebaseUser,
    operatorToken,
    sessionKey,
    detectedMode,
    refreshMembershipStatus,
    appendAuditLog,
    setTasks,
    setNotes,
  ]);

  // Fetch pending same-account connect requests on login / focus
  const checkPendingConnectRequests = useCallback(async () => {
    if (!userName && !firebaseUser) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const headers = await getAuthHeaders();
      const res = await apiFetch('/api/my-devices/connect-requests/pending', {
        headers,
      });
      const data = await readApiJson<{ requests?: ConnectRequestRecord[] }>(res);
      if (res.ok && data.ok && Array.isArray(data.requests)) {
        const match = data.requests.find(
          (req) =>
            req.status === 'pending' &&
            req.requesterSessionId !== sessionKey &&
            (req.targetMode === 'any' || req.targetMode === detectedMode)
        );
        if (match) {
          setIncomingConnectReq((prev) => prev || match);
        }
      }
    } catch {
      // Ignore offline check failures
    }
  }, [userName, firebaseUser, getAuthHeaders, sessionKey, detectedMode]);

  useEffect(() => {
    void checkPendingConnectRequests();
    const onFocus = () => void checkPendingConnectRequests();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [checkPendingConnectRequests]);

  // Keep directly paired laptop/browser companion online via lightweight heartbeat
  useEffect(() => {
    if (!pairedSelfDevice?.deviceToken) return;
    let active = true;
    const sendHb = async () => {
      if (!active || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      try {
        const res = await apiFetch('/api/device/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${pairedSelfDevice.deviceToken}`,
          },
          body: JSON.stringify({
            viewport: `${window.innerWidth}×${window.innerHeight}`,
            networkInfo: effectiveMode === 'desktop' ? 'Desktop Mode' : 'Mobile Mode',
          }),
        });
        if (res.status === 401 || res.status === 404) {
          setPairedSelfDevice(null);
        }
      } catch {
        // Ignore offline errors
      }
    };
    void sendHb();
    const timer = window.setInterval(() => void sendHb(), 25000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pairedSelfDevice, effectiveMode, setPairedSelfDevice]);

  const handleApproveConnectRequest = useCallback(
    async ({
      request,
      deviceName,
      permissionConsent,
      userAgreementAccepted,
    }: {
      request: ConnectRequestRecord;
      deviceName: string;
      permissionConsent: boolean;
      userAgreementAccepted: boolean;
    }) => {
      setConnectReqSubmitting(true);
      setConnectReqError('');
      try {
        const headers = await getAuthHeaders();
        const res = await apiFetch(
          `/api/my-devices/connect-request/${encodeURIComponent(request.id)}/respond`,
          {
            method: 'POST',
            headers: {
              ...headers,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              action: 'approve',
              permissionConsent,
              userAgreementAccepted,
              deviceName,
              kind: detectedMode === 'desktop' ? 'Laptop' : 'Mobile',
              platform: deviceSummary,
              viewport: `${window.innerWidth}×${window.innerHeight}`,
              cpuCores:
                typeof navigator !== 'undefined' && navigator.hardwareConcurrency
                  ? `${navigator.hardwareConcurrency} Threads`
                  : 'Browser',
              memoryInfo: 'Browser Session',
              battery: 'Web Session',
              networkInfo:
                detectedMode === 'desktop' ? 'Desktop Mode' : 'Mobile Mode',
            }),
          }
        );
        const data = await readApiJson<{
          deviceId?: string;
          deviceToken?: string;
          deviceName?: string;
        }>(res);
        if (!res.ok || !data.ok) {
          setConnectReqError(data.error || 'Could not confirm connection.');
          return;
        }
        if (data.deviceId && data.deviceToken) {
          setPairedSelfDevice({
            deviceId: data.deviceId,
            deviceToken: data.deviceToken,
            deviceName: data.deviceName || deviceName,
          });
        }
        setIncomingConnectReq(null);
        setDeviceRefreshNonce((n) => n + 1);
        setAlertMessage(`Connected "${data.deviceName || deviceName}" to your CTRL account.`);
        appendAuditLog('Core', 'Confirmed same-account device connect', deviceName);
      } catch {
        setConnectReqError('Unable to reach CTRL server. Please try again.');
      } finally {
        setConnectReqSubmitting(false);
      }
    },
    [getAuthHeaders, detectedMode, deviceSummary, setPairedSelfDevice, appendAuditLog]
  );

  const handleDeclineConnectRequest = useCallback(
    async (request: ConnectRequestRecord) => {
      setConnectReqSubmitting(true);
      setConnectReqError('');
      try {
        const headers = await getAuthHeaders();
        await apiFetch(
          `/api/my-devices/connect-request/${encodeURIComponent(request.id)}/respond`,
          {
            method: 'POST',
            headers: {
              ...headers,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ action: 'decline' }),
          }
        );
      } catch {
        // Ignore network error on decline
      } finally {
        setIncomingConnectReq(null);
        setConnectReqSubmitting(false);
      }
    },
    [getAuthHeaders]
  );

  const handleDisconnectSelfDevice = useCallback(async () => {
    if (!pairedSelfDevice?.deviceToken) return;
    try {
      await apiFetch('/api/device/disconnect', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${pairedSelfDevice.deviceToken}`,
        },
      });
    } catch {
      // Clear local binding even if server unreachable
    }
    const name = pairedSelfDevice.deviceName;
    setPairedSelfDevice(null);
    setDeviceRefreshNonce((n) => n + 1);
    setAlertMessage(`Disconnected "${name}" from your CTRL account.`);
    appendAuditLog('Core', 'Disconnected self device companion', name);
  }, [pairedSelfDevice, setPairedSelfDevice, appendAuditLog]);

  const pinScopeKey = useMemo(
    () => getPinScopeKey(firebaseUser?.uid, firebaseUser?.email, userName),
    [firebaseUser?.uid, firebaseUser?.email, userName]
  );

  // Sync App PIN state whenever active account changes (locks on fresh open/reload)
  useEffect(() => {
    if (!userName && !firebaseUser) {
      setPinConfig(null);
      setIsPinLocked(false);
      setShowPinSetupPrompt(false);
      return;
    }
    const existing = readPinConfig(pinScopeKey);
    setPinConfig(existing);
    if (existing?.enabled) {
      setShowPinSetupPrompt(false);
      setIsPinLocked(!isPinSessionUnlocked(pinScopeKey));
    } else {
      setIsPinLocked(false);
      setShowPinSetupPrompt(!isPinPromptDismissed(pinScopeKey));
    }
  }, [pinScopeKey, userName, firebaseUser]);

  // Auto-lock when app/tab stays hidden past configured timeout
  useEffect(() => {
    if (!pinConfig?.enabled || pinConfig.autoLockMinutes <= 0) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        markPinTabHidden(pinScopeKey);
      } else if (document.visibilityState === 'visible') {
        const elapsed = consumePinHiddenElapsedMs(pinScopeKey);
        if (elapsed >= pinConfig.autoLockMinutes * 60 * 1000) {
          setPinSessionUnlocked(pinScopeKey, false);
          setIsPinLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pinScopeKey, pinConfig]);

  const handleSetAppPin = useCallback(
    async (
      pin: string,
      pinLength: 4 | 6,
      autoLockMinutes: PinAutoLockTimeout = 0
    ) => {
      const nextCfg = await createPinConfig(pin, pinLength, autoLockMinutes);
      writePinConfig(pinScopeKey, nextCfg);
      setPinPromptDismissed(pinScopeKey, true);
      setPinSessionUnlocked(pinScopeKey, true);
      setPinConfig(nextCfg);
      setIsPinLocked(false);
      setShowPinSetupPrompt(false);
      appendAuditLog(
        'Security',
        'Configured App Entry Security PIN',
        `${pinLength}-digit PIN enabled`
      );
    },
    [pinScopeKey, appendAuditLog]
  );

  const handleUpdatePinConfig = useCallback(
    (nextCfg: StoredAppPinConfig) => {
      writePinConfig(pinScopeKey, nextCfg);
      setPinConfig(nextCfg);
    },
    [pinScopeKey]
  );

  const handleUpdatePinTimeout = useCallback(
    (autoLockMinutes: PinAutoLockTimeout) => {
      if (!pinConfig) return;
      const nextCfg: StoredAppPinConfig = {
        ...pinConfig,
        autoLockMinutes,
        updatedAt: new Date().toISOString(),
      };
      writePinConfig(pinScopeKey, nextCfg);
      setPinConfig(nextCfg);
    },
    [pinScopeKey, pinConfig]
  );

  const handleRemoveAppPin = useCallback(() => {
    writePinConfig(pinScopeKey, null);
    setPinSessionUnlocked(pinScopeKey, false);
    setPinConfig(null);
    setIsPinLocked(false);
    appendAuditLog('Security', 'Removed App Entry Security PIN', 'Disabled');
  }, [pinScopeKey, appendAuditLog]);

  const handleLockAppNow = useCallback(() => {
    if (!pinConfig?.enabled) return;
    setPinSessionUnlocked(pinScopeKey, false);
    setIsPinLocked(true);
  }, [pinScopeKey, pinConfig?.enabled]);

  const visibleNavItems = useMemo(
    () =>
      isAdmin
        ? [
            ...NAV_ITEMS,
            {
              id: 'admin-panel' as NavSection,
              label: 'Admin Panel',
              icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
            },
          ]
        : [
            ...NAV_ITEMS,
            {
              id: 'membership' as NavSection,
              label: 'Membership',
              icon: <Crown className="h-4 w-4" aria-hidden="true" />,
            },
          ],
    [isAdmin]
  );

  if (showSplash) {
    return (
      <SplashScreen
        onComplete={() => {
          setShowSplash(false);
          if (typeof window !== 'undefined') {
            try {
              const url = new URL(window.location.href);
              if (url.searchParams.has('launcher')) {
                url.searchParams.delete('launcher');
                const cleanUrl =
                  url.pathname + (url.search ? url.search : '') + url.hash;
                window.history.replaceState({}, '', cleanUrl);
              }
            } catch {
              // Ignore URL/history errors in restricted WebViews
            }
          }
        }}
      />
    );
  }

  if (enrollToken) {
    return (
      <EnrollDeviceView
        token={enrollToken}
        onExitEnroll={() => {
          if (typeof window !== 'undefined') {
            try {
              window.history.replaceState({}, '', window.location.pathname);
            } catch {
              // Ignore history errors in restricted WebViews
            }
          }
          setEnrollToken(null);
        }}
      />
    );
  }

  if (!userName && !firebaseUser) {
    return (
      <LoginModal
        onLogin={handleLogin}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
        onGoogleLogin={handleGoogleLogin}
        onGoogleRedirectLogin={handleGoogleRedirectLogin}
        externalGoogleError={googleAuthError}
      />
    );
  }

  if (pinConfig?.enabled && isPinLocked) {
    return (
      <AppPinLockScreen
        mode="unlock"
        userName={userName || firebaseUser?.displayName || 'Operator'}
        userEmail={firebaseUser?.email || null}
        avatarUrl={avatarUrl}
        pinConfig={pinConfig}
        onUpdatePinConfig={handleUpdatePinConfig}
        onUnlock={() => {
          setPinSessionUnlocked(pinScopeKey, true);
          setIsPinLocked(false);
        }}
        onForgotLogout={() => {
          writePinConfig(pinScopeKey, null);
          setPinSessionUnlocked(pinScopeKey, false);
          setPinConfig(null);
          setIsPinLocked(false);
          handleLogout();
        }}
      />
    );
  }

  if (showPinSetupPrompt && !pinConfig?.enabled) {
    return (
      <AppPinLockScreen
        mode="setup"
        userName={userName || firebaseUser?.displayName || 'Operator'}
        userEmail={firebaseUser?.email || null}
        avatarUrl={avatarUrl}
        onSetupComplete={async (pin, len) => {
          await handleSetAppPin(pin, len, 0);
          setAlertMessage('App Security PIN enabled. CTRL will ask for this PIN next time you open the app.');
        }}
        onSkipSetup={() => {
          setPinPromptDismissed(pinScopeKey, true);
          setShowPinSetupPrompt(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#050B14] text-slate-100 flex flex-col relative">
      {/* Live User Wallpaper / Ambient Background Layer */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        aria-hidden="true"
        style={
          activeWallpaper.gradientCss
            ? { background: activeWallpaper.gradientCss }
            : undefined
        }
      >
        {activeWallpaper.imageUrl ? (
          <>
            <img
              src={activeWallpaper.imageUrl}
              alt=""
              className={`h-full w-full object-cover transition-all duration-500 ${
                wallpaperConfig.blurEnabled ? 'blur-sm scale-105' : ''
              }`}
            />
            <div
              className="absolute inset-0 bg-[#050B14] transition-opacity duration-300"
              style={{ opacity: wallpaperConfig.dimOpacity / 100 }}
            />
          </>
        ) : activeWallpaper.gradientCss ? (
          <div
            className="absolute inset-0 bg-[#050B14] transition-opacity duration-300"
            style={{ opacity: Math.max(0.1, (wallpaperConfig.dimOpacity - 30) / 100) }}
          />
        ) : (
          <>
            <div className="absolute -top-40 left-1/4 h-[420px] w-[420px] rounded-full bg-[#00E5FF]/[0.05] blur-[140px]" />
            <div className="absolute top-1/3 -right-24 h-[460px] w-[460px] rounded-full bg-[#7B61FF]/[0.06] blur-[160px]" />
          </>
        )}
      </div>

      {/* Top Bar */}
      <TopBar
        userName={userName || firebaseUser?.displayName || 'Operator'}
        userEmail={firebaseUser?.email || null}
        avatarUrl={avatarUrl}
        isAdmin={isAdmin}
        hasPinEnabled={Boolean(pinConfig?.enabled)}
        onLockApp={handleLockAppNow}
        modePreference={modePreference}
        detectedMode={detectedMode}
        effectiveMode={effectiveMode}
        onChangeModePreference={setModePreference}
        searchCandidates={searchCandidates}
        onCommandSearch={handleCommandSearch}
        onSelectSearchCandidate={handleSelectSearchCandidate}
        onOpenAccountInfo={() => {
          setProfileModalTab('account-info');
          setProfileModalOpen(true);
        }}
        onOpenProfileSettings={() => {
          setProfileModalTab('profile');
          setProfileModalOpen(true);
        }}
        onGoogleLogin={async () => {
          try {
            await handleGoogleLogin();
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err || '');
            if (msg.includes('unauthorized-domain')) {
              setAlertMessage(
                `Firebase Auth: Add "${window.location.hostname}" under Authentication → Settings → Authorized domains in Firebase project "${FIREBASE_PROJECT_ID}".`
              );
            } else {
              setAlertMessage(msg || 'Google sign-in was cancelled or blocked.');
            }
          }
        }}
        onLogout={handleLogout}
        onLogoClick={() => {
          setActiveSection('dashboard');
          setSelectedCourseId(null);
        }}
      />

      {/* Email Verification Notice (for Email/Password accounts until verified) */}
      {firebaseUser && !firebaseUser.emailVerified && (
        <div className="relative z-10 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-100">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>
              Verify <strong className="text-white">{firebaseUser.email}</strong> from your inbox to turn on Cloud Sync across devices.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleResendVerificationEmail()}
                className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-100 hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer"
              >
                Resend Link
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleRefreshVerification()}
                className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-semibold text-[#050B14] hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                I Verified &middot; Refresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Connected Companion Notice (with instant Disconnect button) */}
      {pairedSelfDevice && (
        <div className="relative z-10 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-100">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              This {detectedMode === 'desktop' ? 'Laptop / Desktop' : 'Mobile'} (
              <strong className="text-white">{pairedSelfDevice.deviceName}</strong>) is connected to your CTRL account.
            </span>
            <button
              type="button"
              onClick={() => void handleDisconnectSelfDevice()}
              className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
            >
              Disconnect
            </button>
          </div>
        </div>
      )}

      {/* Mobile Navigation Strip */}
      <nav
        aria-label="Mobile navigation"
        className={`${
          effectiveMode === 'mobile' ? 'block' : 'hidden'
        } relative z-10 border-b border-white/8 bg-[#050B14]/70 px-4 py-2.5 overflow-x-auto`}
      >
        <div className="flex items-center gap-2 min-w-max">
          {visibleNavItems.map((item) => {
            const isActive = activeSection === item.id;
            const itemLocked =
              proLocked && PRO_LOCKED_SECTIONS.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  if (item.id !== 'security') setSelectedCourseId(null);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#00E5FF]/20 to-[#7B61FF]/20 text-[#00E5FF] border border-[#00E5FF]/35'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {itemLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Admin Broadcast Banner */}
      {membershipStatus.siteConfig.broadcastMessage && !broadcastDismissed && (
        <div className="relative z-10 border-b border-[#7B61FF]/35 bg-[#7B61FF]/15 px-4 py-2.5 text-xs text-slate-100">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="h-4 w-4 shrink-0 text-[#00E5FF]" />
              <span className="truncate font-medium">
                {membershipStatus.siteConfig.broadcastMessage}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBroadcastDismissed(true)}
              className="text-slate-300 hover:text-white shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Workspace Body */}
      <div
        className={`relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 ${
          effectiveMode === 'desktop' ? 'gap-6 lg:gap-8 overflow-x-auto' : 'gap-4'
        } px-4 sm:px-6 py-6 sm:py-8`}
      >
        {/* Desktop Sidebar */}
        <aside
          aria-label="Primary navigation"
          className={`${
            effectiveMode === 'desktop' ? 'flex' : 'hidden'
          } w-60 shrink-0 flex-col justify-between`}
        >
          <div className="sticky top-24 space-y-6">
            <nav className="ctrl-glass rounded-2xl p-2.5 space-y-1">
              {visibleNavItems.map((item) => {
                const isActive = activeSection === item.id;
                const itemLocked =
                  proLocked && PRO_LOCKED_SECTIONS.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      if (item.id !== 'security') setSelectedCourseId(null);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-[#00E5FF]/15 to-[#7B61FF]/15 text-[#00E5FF] border border-[#00E5FF]/30'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {itemLocked && (
                      <Lock
                        className="h-3.5 w-3.5 shrink-0 text-[#7B61FF]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="ctrl-glass rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={userName || 'Profile'}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover border border-[#00E5FF]/35"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 border border-white/10 text-[#00E5FF] font-semibold text-sm">
                    {(userName || firebaseUser?.displayName || 'O')
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-slate-400">
                    {isAdmin
                      ? 'Verified Admin'
                      : effectiveTier === 'member'
                        ? 'Pro Member'
                        : 'Local Free Tier'}
                  </p>
                  <p className="text-sm font-semibold text-white truncate">
                    {userName || firebaseUser?.displayName || 'Operator'}
                  </p>
                  {firebaseUser?.email && (
                    <p className="text-[11px] text-[#00E5FF] font-mono truncate">
                      {firebaseUser.email}
                    </p>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 tabular-nums">
                {projects.length} projects · {accounts.length} accounts
              </p>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-3 py-2 text-xs font-medium text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/20 cursor-pointer whitespace-nowrap"
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Profile &amp; Wallpaper</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="min-w-0 flex-1 space-y-5">
          {/* Universal Back Button & Breadcrumb Bar on Every Page */}
          <div className="flex items-center justify-between gap-3 border-b border-white/8 pb-3">
            <button
              type="button"
              onClick={handleGoBack}
              disabled={activeSection === 'dashboard' && navHistory.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#0A1322]/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:opacity-45 disabled:cursor-default transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {navHistory.length > 0
                  ? `Back to ${
                      visibleNavItems.find(
                        (n) => n.id === navHistory[navHistory.length - 1]
                      )?.label || 'Previous'
                    }`
                  : activeSection !== 'dashboard'
                    ? 'Back to Command Center'
                    : 'Command Center'}
              </span>
            </button>

            <span className="text-[11px] font-mono text-slate-400 truncate">
              CTRL /{' '}
              <span className="text-[#00E5FF]">
                {activeSection === 'admin-panel'
                  ? 'Admin Panel'
                  : visibleNavItems.find((n) => n.id === activeSection)?.label ||
                    'Workspace'}
              </span>
            </span>
          </div>

          {membershipStatus.status === 'suspended' && !isAdmin ? (
            <div className="ctrl-glass rounded-2xl p-8 text-center border border-rose-500/40 max-w-xl mx-auto space-y-4">
              <Lock className="h-10 w-10 text-rose-400 mx-auto" />
              <h2 className="text-xl font-semibold text-white">
                Account Suspended by CTRL Admin
              </h2>
              <p className="text-sm text-slate-300">
                Your session has been paused by the platform administrator.
                Contact Admin if you believe this was done in error.
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl bg-rose-500/20 border border-rose-500/40 px-5 py-2 text-xs font-semibold text-rose-200 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : membershipStatus.siteConfig.maintenanceMode && !isAdmin ? (
            <div className="ctrl-glass rounded-2xl p-8 text-center border border-amber-500/40 max-w-xl mx-auto space-y-4">
              <ShieldCheck className="h-10 w-10 text-amber-300 mx-auto" />
              <h2 className="text-xl font-semibold text-white">
                CTRL Maintenance Mode Active
              </h2>
              <p className="text-sm text-slate-300">
                {membershipStatus.siteConfig.maintenanceMessage}
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-white/15 px-5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
              >
                Switch Account
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <CommandCenter
                  userName={userName}
                  tier={effectiveTier}
                  proLocked={proLocked}
                  tasks={tasks}
                  notes={notes}
                  alerts={analytics.alerts}
                  mindSkills={activeMindSkills}
                  workspace={workspaceContext}
                  projectsCount={projects.length}
                  accountsCount={accounts.length}
                  emailsCount={emails.length}
                  devicesCount={devices.length}
                  workflowsCount={workflows.length}
                  onNavigate={setActiveSection}
                  onExecuteInstruction={handleExecuteInstruction}
                  onExecuteMindAction={handleExecuteMindAction}
                  onLearnMindCandidate={handleLearnMindCandidate}
                  onAddTask={handleAddTask}
                  onToggleTask={handleToggleTask}
                  onDeleteTask={handleDeleteTask}
                  onAddNote={handleAddNote}
                  onDeleteNote={handleDeleteNote}
                />
              )}

              {activeSection === 'mind' &&
                (proLocked ? (
                  <MembershipLockGate
                    featureName="CTRL Mind AI"
                    description="CTRL Mind's trainable conceptual engine, workspace command AI, and skill learning require Pro Membership."
                    onUpgradeClick={() => setActiveSection('membership')}
                    onMobileControlClick={() => setActiveSection('systems')}
                  />
                ) : (
                  <CtrlMindPage
                    workspace={workspaceContext}
                    isAdmin={isAdmin}
                    getAdminToken={getAdminToken}
                    incomingPrompt={incomingMindPrompt}
                    onClearIncomingPrompt={() => setIncomingMindPrompt(null)}
                    onSkillsChanged={() => void refreshMindSkills()}
                    onExecuteMindAction={handleExecuteMindAction}
                    onAuditEvent={(action, detail) =>
                      appendAuditLog('Intelligence', action, detail)
                    }
                  />
                ))}

              {activeSection === 'projects' &&
                (proLocked ? (
                  <MembershipLockGate
                    featureName="Projects & Milestones"
                    description="Multi-project boards, milestone tracking, and web-portal runners are included in Pro Membership."
                    onUpgradeClick={() => setActiveSection('membership')}
                    onMobileControlClick={() => setActiveSection('systems')}
                  />
                ) : (
                  <ProjectsPage
                    projects={projects}
                    onAddProject={handleAddProject}
                    onUpdateStatus={handleUpdateProjectStatus}
                    onDeleteProject={handleDeleteProject}
                    onAddMilestone={handleAddMilestone}
                    onToggleMilestone={handleToggleMilestone}
                    onDeleteMilestone={handleDeleteMilestone}
                    onOpenInApp={setInAppTarget}
                  />
                ))}

              {activeSection === 'comms' &&
                (proLocked ? (
                  <MembershipLockGate
                    featureName="Accounts & CTRL Mail"
                    description="Live 2FA TOTP authenticator vault and native server-routed CTRL Mail require Pro Membership."
                    onUpgradeClick={() => setActiveSection('membership')}
                    onMobileControlClick={() => setActiveSection('systems')}
                  />
                ) : (
                  <AccountsEmailPage
                    operatorName={
                      userName || firebaseUser?.displayName || 'Operator'
                    }
                    sessionKey={sessionKey}
                    getUserToken={getUserToken}
                    accounts={accounts}
                    emails={emails}
                    mailRefreshNonce={mailRefreshNonce}
                    draftSeed={emailDraftSeed}
                    onClearDraftSeed={() => setEmailDraftSeed(null)}
                    onAddAccount={handleAddAccount}
                    onToggleAccount2FA={handleToggleAccount2FA}
                    onUpdateAccountTotp={handleUpdateAccountTotp}
                    onDeleteAccount={handleDeleteAccount}
                    onSaveEmail={handleSaveEmail}
                    onDeleteEmail={handleDeleteEmail}
                    onOpenInApp={setInAppTarget}
                  />
                ))}

              {activeSection === 'systems' && (
                <SystemsPage
                  devices={devices}
                  onAddDevice={handleAddDevice}
                  onDeleteDevice={handleDeleteDevice}
                  connectors={connectors}
                  onAddConnector={handleAddConnector}
                  onDeleteConnector={handleDeleteConnector}
                  onUpdateConnectorResult={handleUpdateConnectorResult}
                  isAdmin={isAdmin}
                  tier={effectiveTier}
                  localMobileOnlyMode={
                    membershipStatus.siteConfig.localMobileOnlyMode
                  }
                  isGoogleSignedIn={Boolean(firebaseUser)}
                  deviceRefreshNonce={deviceRefreshNonce}
                  chatRefreshNonce={chatRefreshNonce}
                  adminEmail={firebaseUser?.email || ADMIN_EMAIL}
                  sessionKey={sessionKey}
                  currentMode={detectedMode}
                  deviceSummary={deviceSummary}
                  lastConnectResolved={lastConnectResolved}
                  operatorName={
                    userName || firebaseUser?.displayName || 'Operator'
                  }
                  getAdminToken={getAdminToken}
                  getUserToken={getUserToken}
                  getAuthHeaders={getAuthHeaders}
                  onAuditEvent={(action, detail) =>
                    appendAuditLog('Core', action, detail)
                  }
                  onOpenInApp={setInAppTarget}
                  onComposeEmail={(recipient) => {
                    setEmailDraftSeed({ to: recipient, subject: '' });
                    setActiveSection('comms');
                  }}
                  onNavigateMembership={() => setActiveSection('membership')}
                />
              )}

              {activeSection === 'automation' &&
                (proLocked ? (
                  <MembershipLockGate
                    featureName="24/7 Automation & Webhooks"
                    description="Server-side 24/7 background schedules and inbound REST webhook triggers require Pro Membership."
                    onUpgradeClick={() => setActiveSection('membership')}
                    onMobileControlClick={() => setActiveSection('systems')}
                  />
                ) : (
                  <AutomationPage
                    workflows={workflows}
                    devices={devices}
                    sessionKey={sessionKey}
                    operatorName={
                      userName || firebaseUser?.displayName || 'Operator'
                    }
                    getUserToken={getUserToken}
                    scheduleRefreshNonce={scheduleRefreshNonce}
                    onAddWorkflow={handleAddWorkflow}
                    onDeleteWorkflow={handleDeleteWorkflow}
                    onExecuteWorkflow={handleExecuteWorkflow}
                  />
                ))}

              {activeSection === 'security' &&
                (proLocked ? (
                  <MembershipLockGate
                    featureName="AES-256 Vault & Cyber Academy"
                    description="Encrypted credential storage and interactive cybersecurity defense labs require Pro Membership."
                    onUpgradeClick={() => setActiveSection('membership')}
                    onMobileControlClick={() => setActiveSection('systems')}
                  />
                ) : (
                  <SecurityHubPage
                    vaultItems={vaultItems}
                    accounts={accounts}
                    devices={devices}
                    onAddVaultItem={handleAddVaultItem}
                    onDeleteVaultItem={handleDeleteVaultItem}
                    completedModuleIds={completedModuleIds}
                    onToggleCourseComplete={handleToggleCourseComplete}
                    selectedCourseId={selectedCourseId}
                    onSelectCourse={setSelectedCourseId}
                  />
                ))}

              {activeSection === 'monitoring' &&
                (proLocked ? (
                  <MembershipLockGate
                    featureName="Monitoring & Analytics"
                    description="Full workspace telemetry, backup snapshots, and audit timelines require Pro Membership."
                    onUpgradeClick={() => setActiveSection('membership')}
                    onMobileControlClick={() => setActiveSection('systems')}
                  />
                ) : (
                  <MonitoringPage
                    devices={devices}
                    logs={auditLogs}
                    analytics={analytics}
                    onClearLogs={() => setAuditLogs([])}
                    onLogPingResult={(devName, ok, detail) =>
                      appendAuditLog(
                        'Monitoring',
                        `Health check: ${devName}`,
                        detail,
                        ok ? 'Verified' : 'Warning'
                      )
                    }
                    onExportBackup={handleExportBackup}
                    onImportBackup={handleImportBackup}
                  />
                ))}

              {activeSection === 'membership' && (
                <MembershipPage
                  membership={membershipStatus}
                  getAuthHeaders={getAuthHeaders}
                  onMembershipRefresh={refreshMembershipStatus}
                  onOpenMobileRobot={() => setActiveSection('systems')}
                />
              )}

              {activeSection === 'help' && (
                <HelpCenterPage
                  isAdmin={isAdmin}
                  onNavigate={setActiveSection}
                />
              )}

              {isAdmin && activeSection === 'admin-panel' && (
                <AdminControlCenterPage
                  adminEmail={firebaseUser?.email || ADMIN_EMAIL}
                  getAdminToken={getAdminToken}
                  onOpenInApp={setInAppTarget}
                  onSiteConfigUpdated={refreshMembershipStatus}
                  onAuditEvent={(action, detail) =>
                    appendAuditLog('Security', action, detail)
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* In-App Output & Portal Viewer */}
      <InAppViewerModal
        target={inAppTarget}
        onClose={() => setInAppTarget(null)}
        getUserToken={getUserToken}
        mindSkills={activeMindSkills}
        workspace={workspaceContext}
      />

      {/* CTRL Noted Alert Dialog */}
      <CtrlAlertBanner
        message={alertMessage}
        onDismiss={() => setAlertMessage(null)}
      />

      {/* App / Web Update Popup (with Update Now, Skip & Cross buttons) */}
      <AppUpdateModal
        open={isUpdatePopupOpen}
        latestVersion={latestVersionLabel}
        releaseNotes={updateReleaseNotes}
        apkDownloadUrl={apkDownloadUrl}
        isApplying={isApplyingUpdate}
        onUpdate={() => void applyUpdate()}
        onSkip={skipUpdate}
      />

      {/* Account Info, Profile & Wallpaper Studio */}
      <ProfileSettingsModal
        open={profileModalOpen}
        initialTab={profileModalTab}
        displayName={userName || firebaseUser?.displayName || 'Operator'}
        userEmail={firebaseUser?.email || null}
        accountProviderId={normalizeProviderId(
          firebaseUser?.providerData?.[0]?.providerId,
          Boolean(firebaseUser)
        )}
        isEmailVerified={Boolean(firebaseUser?.emailVerified)}
        avatarUrl={avatarUrl}
        wallpaper={wallpaperConfig}
        modePreference={modePreference}
        detectedMode={detectedMode}
        onChangeModePreference={setModePreference}
        pinConfig={pinConfig}
        onSetPin={handleSetAppPin}
        onUpdatePinTimeout={handleUpdatePinTimeout}
        onRemovePin={handleRemoveAppPin}
        onLockNow={handleLockAppNow}
        onClose={() => setProfileModalOpen(false)}
        onSaveDisplayName={handleSaveProfileDisplayName}
        onSaveAvatarUrl={(nextUrl) => {
          setAvatarUrl(nextUrl);
          upsertSavedAccount({
            uid: firebaseUser?.uid || null,
            email: firebaseUser?.email || null,
            displayName: userName || firebaseUser?.displayName || 'Operator',
            providerId: normalizeProviderId(
              firebaseUser?.providerData?.[0]?.providerId,
              Boolean(firebaseUser)
            ),
            avatarUrl: nextUrl,
          });
          appendAuditLog(
            'Core',
            nextUrl ? 'Updated profile photo' : 'Removed profile photo',
            'Profile Studio'
          );
        }}
        onSaveWallpaper={(nextWp) => {
          setWallpaperConfig(nextWp);
        }}
        onChangeEmail={handleChangeAccountEmail}
        onChangePassword={handleChangeAccountPassword}
        onSendPasswordReset={handlePasswordReset}
        onResendVerification={handleResendVerificationEmail}
        onRefreshVerification={handleRefreshVerification}
      />

      {/* Same-Account Connection Confirmation Popup */}
      <ConnectionRequestPopup
        request={incomingConnectReq}
        currentMode={detectedMode}
        defaultDeviceName={deviceSummary}
        isSubmitting={connectReqSubmitting}
        error={connectReqError}
        onApprove={handleApproveConnectRequest}
        onDecline={handleDeclineConnectRequest}
      />

      {/* Offline Resilience Banner */}
      <OfflineIndicator />
    </div>
  );
}
