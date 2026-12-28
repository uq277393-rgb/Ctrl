import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  User,
  LogOut,
  CornerDownLeft,
  ShieldCheck,
  Brain,
  ExternalLink,
  ArrowRight,
  Palette,
  Monitor,
  Smartphone,
  Lock,
  UserPlus,
} from 'lucide-react';
import type {
  DetectedDeviceMode,
  DeviceModePreference,
  NavSection,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export interface TopSearchCandidate {
  id: string;
  label: string;
  category:
    | 'Section'
    | 'Connector'
    | 'Task'
    | 'Note'
    | 'Project'
    | 'Account'
    | 'Vault'
    | 'Device'
    | 'Workflow'
    | 'CTRL Mind';
  sublabel: string;
  targetSection?: NavSection;
  externalUrl?: string;
}

interface TopBarProps {
  userName: string;
  userEmail: string | null;
  avatarUrl: string | null;
  isAdmin: boolean;
  hasPinEnabled?: boolean;
  onLockApp?: () => void;
  modePreference: DeviceModePreference;
  detectedMode: DetectedDeviceMode;
  effectiveMode: DetectedDeviceMode;
  onChangeModePreference: (next: DeviceModePreference) => void;
  searchCandidates: TopSearchCandidate[];
  onCommandSearch: (query: string) => void;
  onSelectSearchCandidate: (candidate: TopSearchCandidate) => void;
  onGoogleLogin: () => Promise<void>;
  onOpenAccountInfo: () => void;
  onOpenProfileSettings: () => void;
  onLogout: () => void;
  onLogoClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  userName,
  userEmail,
  avatarUrl,
  isAdmin,
  hasPinEnabled = false,
  onLockApp,
  modePreference,
  detectedMode,
  effectiveMode,
  onChangeModePreference,
  searchCandidates,
  onCommandSearch,
  onSelectSearchCandidate,
  onGoogleLogin,
  onOpenAccountInfo,
  onOpenProfileSettings,
  onLogout,
  onLogoClick,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return searchCandidates
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.sublabel.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      )
      .slice(0, 7);
  }, [query, searchCandidates]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onCommandSearch(trimmed);
    setQuery('');
    setSearchFocused(false);
  };

  const handlePickCandidate = (item: TopSearchCandidate) => {
    onSelectSearchCandidate(item);
    setQuery('');
    setSearchFocused(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/8 bg-[#050B14]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6">
        {/* Zone 1: CTRL Logo Left */}
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
          aria-label="CTRL Home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 border border-[#00E5FF]/35">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z"
                stroke="#00E5FF"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="3" fill="#7B61FF" />
            </svg>
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            CTRL
          </span>
        </button>

        {/* Zone 2: Live Workspace + AI Search Bar Center */}
        <div ref={searchRef} className="relative flex-1 max-w-xl min-w-0">
          <form
            onSubmit={handleSubmit}
            role="search"
            aria-label="Search CTRL workspace or ask CTRL Mind"
          >
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchFocused(false);
                  }
                }}
                placeholder="Search projects, vault, tools, or ask CTRL Mind..."
                aria-label="Search CTRL workspace or ask CTRL Mind"
                className="w-full rounded-xl bg-[#0A1322]/90 border border-white/10 py-2 pl-10 pr-10 text-sm text-white placeholder-slate-400 outline-none transition-colors focus:border-[#00E5FF]/60 focus:ring-2 focus:ring-[#00E5FF]/15"
              />
              <button
                type="submit"
                aria-label="Run search or ask CTRL Mind"
                className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-[#00E5FF] transition-colors cursor-pointer"
              >
                <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* Live Search Results Dropdown */}
          {searchFocused && query.trim().length > 0 && (
            <div className="ctrl-glass absolute left-0 right-0 mt-2 rounded-2xl border border-[#00E5FF]/25 shadow-2xl overflow-hidden z-40">
              <ul className="divide-y divide-white/8 max-h-80 overflow-y-auto">
                {filteredMatches.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handlePickCandidate(item)}
                      className="w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {item.label}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          <span className="font-mono text-[#00E5FF] mr-2">
                            {item.category}
                          </span>
                          {item.sublabel}
                        </p>
                      </div>
                      {item.externalUrl ? (
                        <ExternalLink
                          className="h-3.5 w-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowRight
                          className="h-3.5 w-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                ))}

                <li>
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = query.trim();
                      if (!trimmed) return;
                      onCommandSearch(trimmed);
                      setQuery('');
                      setSearchFocused(false);
                    }}
                    className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 bg-[#00E5FF]/[0.07] hover:bg-[#00E5FF]/15 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Brain
                        className="h-4 w-4 text-[#00E5FF] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-xs sm:text-sm font-medium text-[#00E5FF] truncate">
                        Ask CTRL Mind / Run: &ldquo;{query.trim()}&rdquo;
                      </span>
                    </div>
                    <CornerDownLeft
                      className="h-3.5 w-3.5 text-[#00E5FF] shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Zone 3: Mode Switcher, Install App & Profile Icon Right */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next: DeviceModePreference =
                modePreference === 'auto'
                  ? detectedMode === 'desktop'
                    ? 'mobile'
                    : 'desktop'
                  : modePreference === 'desktop'
                    ? 'mobile'
                    : 'auto';
              onChangeModePreference(next);
            }}
            title={`Layout mode: ${effectiveMode === 'desktop' ? 'Desktop' : 'Mobile'} (${modePreference === 'auto' ? 'Auto' : 'Manual'}). Click to switch.`}
            aria-label={`Switch display mode. Currently ${effectiveMode} mode`}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0A1322]/80 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {effectiveMode === 'desktop' ? (
              <Monitor className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            ) : (
              <Smartphone className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">
              {effectiveMode === 'desktop' ? 'Desktop' : 'Mobile'}
              {modePreference === 'auto' ? ' · Auto' : ''}
            </span>
          </button>

          <PWAInstallButton />

          <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="User profile and logout"
            className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0A1322]/80 px-2.5 sm:px-3 py-2 text-sm text-slate-200 transition-colors hover:border-[#00E5FF]/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-lg bg-[#7B61FF]/20 text-[#00E5FF]">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={userName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
            <span className="hidden sm:inline max-w-[120px] truncate font-medium">
              {userName}
            </span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="ctrl-glass absolute right-0 mt-2 w-64 rounded-xl p-2 shadow-2xl"
            >
              <div className="px-3 py-2 border-b border-white/8 mb-1 flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#7B61FF]/20 border border-white/10 text-[#00E5FF]">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={userName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] text-slate-400">
                    {isAdmin ? 'Verified Admin' : 'Signed in as'}
                  </p>
                  <p className="text-sm font-semibold text-white truncate">
                    {userName}
                  </p>
                  {userEmail && (
                    <p className="text-[11px] text-[#00E5FF] truncate font-mono">
                      {userEmail}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-2 py-2 border-b border-white/8 mb-1">
                <p className="px-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                  Display Mode ({detectedMode === 'desktop' ? 'Desktop' : 'Mobile'} detected)
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'desktop', label: 'Desktop' },
                      { id: 'mobile', label: 'Mobile' },
                    ] as const
                  ).map((opt) => {
                    const active = modePreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeModePreference(opt.id)}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]'
                            : 'border border-white/8 bg-[#07101F] text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAccountInfo();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-white/8 hover:text-[#00E5FF] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                <span>Account Info</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenProfileSettings();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-white/8 hover:text-[#00E5FF] cursor-pointer whitespace-nowrap"
              >
                <Palette className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                <span>Profile &amp; Wallpaper Studio</span>
              </button>

              {hasPinEnabled && onLockApp && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLockApp();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-500/10 hover:text-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <Lock className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Lock App (PIN)</span>
                </button>
              )}

              {!userEmail && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void onGoogleLogin();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/10 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Sign in with Google</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-white/8 hover:text-[#00E5FF] cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                <span>Switch / Add Account</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          )}
          </div>
        </div>
      </div>
    </header>
  );
};
