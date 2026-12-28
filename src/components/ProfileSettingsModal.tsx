import React, { useState, useRef, useMemo } from 'react';
import {
  X,
  User,
  Camera,
  Image as ImageIcon,
  Palette,
  Check,
  RotateCcw,
  Sparkles,
  Upload,
  Trash2,
  Monitor,
  Smartphone,
  Lock,
  KeyRound,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type { DetectedDeviceMode, DeviceModePreference } from '../types';
import {
  verifyPinAgainstConfig,
  type PinAutoLockTimeout,
  type StoredAppPinConfig,
} from '../utils/appPin';
import {
  DEFAULT_WALLPAPER_CONFIG,
  STOCK_WALLPAPERS,
  WALLPAPER_CATEGORIES,
  compressImageFileToDataUrl,
  resolveWallpaperVisual,
  type StockWallpaperItem,
  type UserWallpaperConfig,
  type WallpaperCategory,
} from '../data/stockWallpapers';

export type ProfileModalTab =
  | 'account-info'
  | 'profile'
  | 'security-pin'
  | 'stock'
  | 'gallery';

interface ProfileSettingsModalProps {
  open: boolean;
  initialTab?: ProfileModalTab;
  displayName: string;
  userEmail: string | null;
  accountProviderId: 'password' | 'google.com' | 'local';
  isEmailVerified: boolean;
  avatarUrl: string | null;
  wallpaper: UserWallpaperConfig;
  modePreference: DeviceModePreference;
  detectedMode: DetectedDeviceMode;
  onChangeModePreference: (next: DeviceModePreference) => void;
  pinConfig: StoredAppPinConfig | null;
  onSetPin: (pin: string, pinLength: 4 | 6, autoLockMinutes: PinAutoLockTimeout) => Promise<void>;
  onUpdatePinTimeout: (autoLockMinutes: PinAutoLockTimeout) => void;
  onRemovePin: () => void;
  onLockNow: () => void;
  onClose: () => void;
  onSaveDisplayName: (nextName: string) => void;
  onSaveAvatarUrl: (nextUrl: string | null) => void;
  onSaveWallpaper: (nextWallpaper: UserWallpaperConfig) => void;
  onChangeEmail: (currentPassword: string, newEmail: string) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  initialTab = 'account-info',
  displayName,
  userEmail,
  accountProviderId,
  isEmailVerified,
  avatarUrl,
  wallpaper,
  modePreference,
  detectedMode,
  onChangeModePreference,
  pinConfig,
  onSetPin,
  onUpdatePinTimeout,
  onRemovePin,
  onLockNow,
  onClose,
  onSaveDisplayName,
  onSaveAvatarUrl,
  onSaveWallpaper,
  onChangeEmail,
  onChangePassword,
  onSendPasswordReset,
  onResendVerification,
  onRefreshVerification,
}) => {
  const [nameDraft, setNameDraft] = useState(displayName);
  const [activeTab, setActiveTab] = useState<ProfileModalTab>(initialTab);
  const [pinLenDraft, setPinLenDraft] = useState<4 | 6>(pinConfig?.pinLength || 4);
  const [currentPinDraft, setCurrentPinDraft] = useState('');
  const [newPinDraft, setNewPinDraft] = useState('');
  const [confirmPinDraft, setConfirmPinDraft] = useState('');
  const [pinTimeoutDraft, setPinTimeoutDraft] = useState<PinAutoLockTimeout>(
    pinConfig?.autoLockMinutes ?? 0
  );
  const [savingPin, setSavingPin] = useState(false);

  // Account Info inline editors (passwords are never stored or displayed)
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmailDraft, setNewEmailDraft] = useState('');
  const [emailCurrentPw, setEmailCurrentPw] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [editingPassword, setEditingPassword] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<WallpaperCategory>('All');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingWallpaper, setUploadingWallpaper] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setNameDraft(displayName);
      setPinLenDraft(pinConfig?.pinLength || 4);
      setPinTimeoutDraft(pinConfig?.autoLockMinutes ?? 0);
      setCurrentPinDraft('');
      setNewPinDraft('');
      setConfirmPinDraft('');
      setEditingEmail(false);
      setNewEmailDraft('');
      setEmailCurrentPw('');
      setEditingPassword(false);
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      setShowPwFields(false);
      setErrorMsg('');
      setStatusMsg('');
    }
  }, [open, initialTab, displayName, pinConfig?.pinLength, pinConfig?.autoLockMinutes]);

  const filteredWallpapers = useMemo(() => {
    if (selectedCategory === 'All') return STOCK_WALLPAPERS;
    return STOCK_WALLPAPERS.filter((w) => w.category === selectedCategory);
  }, [selectedCategory]);

  const previewVisual = useMemo(() => resolveWallpaperVisual(wallpaper), [wallpaper]);

  if (!open) return null;

  const flash = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 2600);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim().slice(0, 48);
    if (!cleaned) {
      setErrorMsg('Display name cannot be empty.');
      return;
    }
    onSaveDisplayName(cleaned);
    flash('Profile display name updated.');
  };

  const handleAvatarPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 256, 256, 0.85);
      onSaveAvatarUrl(dataUrl);
      flash('Profile picture updated from gallery.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load profile image.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleGalleryWallpaperPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingWallpaper(true);
    setErrorMsg('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1600, 900, 0.78);
      onSaveWallpaper({
        ...wallpaper,
        mode: 'gallery',
        wallpaperId: undefined,
        imageUrl: dataUrl,
      });
      flash('Custom gallery wallpaper applied.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load wallpaper image.');
    } finally {
      setUploadingWallpaper(false);
    }
  };

  const handleSelectStock = (item: StockWallpaperItem) => {
    onSaveWallpaper({
      ...wallpaper,
      mode: item.id === 'ctrl-obsidian' ? 'default' : 'stock',
      wallpaperId: item.id,
      imageUrl: undefined,
    });
    flash(`Wallpaper set to "${item.name}".`);
  };

  const handleResetWallpaper = () => {
    onSaveWallpaper({ ...DEFAULT_WALLPAPER_CONFIG });
    flash('Reset to default CTRL obsidian wallpaper.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-studio-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ctrl-glass w-full max-w-4xl rounded-2xl border border-[#00E5FF]/25 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#050B14]/85 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 border border-[#00E5FF]/35 text-[#00E5FF]">
              <Palette className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="profile-studio-title"
                className="text-base sm:text-lg font-semibold text-white truncate"
              >
                Profile &amp; Wallpaper Studio
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Customize your profile photo, display name, and custom app wallpaper
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile settings"
            className="rounded-lg border border-white/12 p-2 text-slate-300 hover:border-[#00E5FF]/40 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-5 pt-3.5 pb-2 border-b border-white/8 bg-[#050B14]/50 overflow-x-auto shrink-0">
          {(
            [
              { id: 'account-info', label: 'Account Info', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
              { id: 'profile', label: 'Profile & Photo', icon: <User className="h-3.5 w-3.5" /> },
              {
                id: 'security-pin',
                label: pinConfig?.enabled ? 'Security PIN (ON)' : 'Security PIN',
                icon: <Lock className="h-3.5 w-3.5" />,
              },
              {
                id: 'stock',
                label: `Stock Wallpapers (${STOCK_WALLPAPERS.length})`,
                icon: <Sparkles className="h-3.5 w-3.5" />,
              },
              { id: 'gallery', label: 'Gallery Upload', icon: <ImageIcon className="h-3.5 w-3.5" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF]'
                  : 'border border-white/8 bg-[#07101F] text-slate-300 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Feedback Banner */}
        {(statusMsg || errorMsg) && (
          <div className="px-5 pt-3 shrink-0">
            {errorMsg ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
              >
                {errorMsg}
              </p>
            ) : (
              <p
                role="status"
                className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{statusMsg}</span>
              </p>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'account-info' && (
            <div className="space-y-4">
              {/* Photo + Display Name Overview Card */}
              <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#050B14]/75 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="relative shrink-0 self-center sm:self-auto">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-20 w-20 rounded-2xl object-cover border-2 border-[#00E5FF]/45"
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 border-2 border-white/15 text-[#00E5FF]">
                      <User className="h-9 w-9" aria-hidden="true" />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label="Change profile picture"
                    className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[#00E5FF] text-[#050B14] shadow-md hover:opacity-90 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarPicked(e)}
                    className="hidden"
                  />
                </div>

                <form onSubmit={handleSaveName} className="flex-1 space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="acct-info-name-input"
                      className="text-xs font-semibold text-slate-200"
                    >
                      Display Name
                    </label>
                    <span className="rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 text-[10px] font-mono text-[#00E5FF]">
                      {accountProviderId === 'google.com'
                        ? 'Google Sign-In'
                        : accountProviderId === 'password'
                          ? 'Email & Password'
                          : 'Local Workspace'}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="acct-info-name-input"
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={48}
                      placeholder="Enter your name"
                      className="flex-1 rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Name</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="text-[11px] font-medium text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveAvatarUrl(null);
                          flash('Profile photo removed.');
                        }}
                        className="text-[11px] text-rose-300 hover:underline cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Gmail / Email Row (Editable with Re-Authentication for Email Accounts) */}
              <div className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/12 border border-[#00E5FF]/30 text-[#00E5FF]">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">Gmail / Email Address</p>
                      <p className="text-xs font-mono text-[#00E5FF] truncate mt-0.5">
                        {userEmail || 'Not linked (Local workspace)'}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {!userEmail
                          ? 'Sign in with Gmail or create an Email/Password account to link an email.'
                          : isEmailVerified
                            ? 'Verified email · Cloud Sync enabled.'
                            : 'Pending verification · Verify inbox link to turn on Cloud Sync.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {userEmail && !isEmailVerified && (
                      <>
                        <button
                          type="button"
                          disabled={verifyBusy}
                          onClick={async () => {
                            setVerifyBusy(true);
                            setErrorMsg('');
                            try {
                              await onResendVerification();
                              flash('Verification link sent to your inbox.');
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error ? err.message : 'Could not send verification link.'
                              );
                            } finally {
                              setVerifyBusy(false);
                            }
                          }}
                          className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-medium text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                        >
                          Verify Now
                        </button>
                        <button
                          type="button"
                          disabled={verifyBusy}
                          onClick={async () => {
                            setVerifyBusy(true);
                            setErrorMsg('');
                            try {
                              await onRefreshVerification();
                            } finally {
                              setVerifyBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          <span>Refresh</span>
                        </button>
                      </>
                    )}
                    {accountProviderId === 'password' && userEmail && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEmail((v) => !v);
                          setNewEmailDraft(userEmail);
                          setEmailCurrentPw('');
                          setErrorMsg('');
                        }}
                        className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                      >
                        {editingEmail ? 'Cancel' : 'Edit Gmail'}
                      </button>
                    )}
                  </div>
                </div>

                {accountProviderId === 'google.com' && (
                  <p className="text-[11px] text-slate-400 border-t border-white/8 pt-2.5">
                    This Gmail is managed directly by your Google Sign-In account. Use Switch / Add Account in the menu to connect a different Gmail.
                  </p>
                )}

                {editingEmail && accountProviderId === 'password' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setErrorMsg('');
                      const cleanNew = newEmailDraft.trim().toLowerCase();
                      if (!cleanNew || !cleanNew.includes('@')) {
                        setErrorMsg('Please enter a valid new Gmail / email address.');
                        return;
                      }
                      if (!emailCurrentPw) {
                        setErrorMsg('Enter your current password to confirm this email change.');
                        return;
                      }
                      setSavingEmail(true);
                      try {
                        await onChangeEmail(emailCurrentPw, cleanNew);
                        setEditingEmail(false);
                        setEmailCurrentPw('');
                        flash(
                          `Confirmation link sent to ${cleanNew}. Open it to finish switching your email.`
                        );
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : String(err || '');
                        if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
                          setErrorMsg('Current password is incorrect.');
                        } else if (msg.includes('email-already-in-use')) {
                          setErrorMsg('That email is already registered to another account.');
                        } else if (msg.includes('invalid-email')) {
                          setErrorMsg('Please enter a valid email address.');
                        } else {
                          setErrorMsg(msg || 'Could not start email update.');
                        }
                      } finally {
                        setSavingEmail(false);
                      }
                    }}
                    className="border-t border-white/10 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    <div>
                      <label htmlFor="acct-new-email" className="block text-[11px] text-slate-400 mb-1">
                        New Gmail / Email
                      </label>
                      <input
                        id="acct-new-email"
                        type="email"
                        value={newEmailDraft}
                        onChange={(e) => setNewEmailDraft(e.target.value)}
                        placeholder="newemail@gmail.com"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                    <div>
                      <label htmlFor="acct-email-pw" className="block text-[11px] text-slate-400 mb-1">
                        Current Password (Required)
                      </label>
                      <input
                        id="acct-email-pw"
                        type="password"
                        value={emailCurrentPw}
                        onChange={(e) => setEmailCurrentPw(e.target.value)}
                        placeholder="Confirm current password"
                        autoComplete="current-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingEmail}
                        className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {savingEmail ? 'Sending link...' : 'Send Email Change Link'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Password Row (Never reveals plaintext — editable via re-auth or reset link) */}
              <div className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7B61FF]/15 border border-[#7B61FF]/35 text-[#a78bfa]">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-white">Account Password</p>
                      <p className="text-xs font-mono text-slate-300 mt-0.5 tracking-widest">
                        {accountProviderId === 'password'
                          ? '••••••••••'
                          : accountProviderId === 'google.com'
                            ? 'Managed by Google'
                            : 'Not set (Local mode)'}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {accountProviderId === 'password'
                          ? 'Protected & hashed by Firebase Auth — actual password cannot be displayed for security.'
                          : accountProviderId === 'google.com'
                            ? 'You sign in via Google, so CTRL never sees or stores your Google password.'
                            : 'Switch to Create Account on the login screen to protect your account with a password.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {accountProviderId === 'password' && (
                      <>
                        {userEmail && (
                          <button
                            type="button"
                            onClick={async () => {
                              setErrorMsg('');
                              try {
                                await onSendPasswordReset(userEmail);
                                flash(`Password reset link sent to ${userEmail}.`);
                              } catch (err) {
                                setErrorMsg(
                                  err instanceof Error ? err.message : 'Could not send reset email.'
                                );
                              }
                            }}
                            className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                          >
                            Reset Link
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPassword((v) => !v);
                            setPwCurrent('');
                            setPwNew('');
                            setPwConfirm('');
                            setErrorMsg('');
                          }}
                          className="rounded-xl border border-[#7B61FF]/45 bg-[#7B61FF]/15 px-3 py-1.5 text-xs font-medium text-[#c4b5fd] hover:bg-[#7B61FF]/25 cursor-pointer"
                        >
                          {editingPassword ? 'Cancel' : 'Change Password'}
                        </button>
                      </>
                    )}
                    {accountProviderId === 'google.com' && (
                      <a
                        href="https://myaccount.google.com/security"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:text-[#00E5FF]"
                      >
                        <span>Google Security</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {editingPassword && accountProviderId === 'password' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setErrorMsg('');
                      if (!pwCurrent) {
                        setErrorMsg('Enter your current password first.');
                        return;
                      }
                      if (pwNew.length < 6) {
                        setErrorMsg('New password must be at least 6 characters long.');
                        return;
                      }
                      if (pwNew !== pwConfirm) {
                        setErrorMsg('New password and confirmation do not match.');
                        return;
                      }
                      setSavingPassword(true);
                      try {
                        await onChangePassword(pwCurrent, pwNew);
                        setEditingPassword(false);
                        setPwCurrent('');
                        setPwNew('');
                        setPwConfirm('');
                        flash('Account password updated successfully.');
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : String(err || '');
                        if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
                          setErrorMsg('Current password is incorrect.');
                        } else if (msg.includes('weak-password')) {
                          setErrorMsg('New password is too weak. Choose a stronger password.');
                        } else {
                          setErrorMsg(msg || 'Could not update password.');
                        }
                      } finally {
                        setSavingPassword(false);
                      }
                    }}
                    className="border-t border-white/10 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <div>
                      <label htmlFor="acct-cur-pw" className="block text-[11px] text-slate-400 mb-1">
                        Current Password
                      </label>
                      <input
                        id="acct-cur-pw"
                        type={showPwFields ? 'text' : 'password'}
                        value={pwCurrent}
                        onChange={(e) => setPwCurrent(e.target.value)}
                        placeholder="Current password"
                        autoComplete="current-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                    <div>
                      <label htmlFor="acct-new-pw" className="block text-[11px] text-slate-400 mb-1">
                        New Password
                      </label>
                      <input
                        id="acct-new-pw"
                        type={showPwFields ? 'text' : 'password'}
                        value={pwNew}
                        onChange={(e) => setPwNew(e.target.value)}
                        placeholder="Min 6 chars"
                        autoComplete="new-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                    <div>
                      <label htmlFor="acct-cfm-pw" className="block text-[11px] text-slate-400 mb-1">
                        Confirm Password
                      </label>
                      <input
                        id="acct-cfm-pw"
                        type={showPwFields ? 'text' : 'password'}
                        value={pwConfirm}
                        onChange={(e) => setPwConfirm(e.target.value)}
                        placeholder="Repeat new password"
                        autoComplete="new-password"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                    <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPwFields((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showPwFields ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{showPwFields ? 'Hide' : 'Show'} typed passwords</span>
                      </button>
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {savingPassword ? 'Updating...' : 'Save New Password'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* App Entry Security PIN Row (Masked status — opens Security PIN tab to edit/remove) */}
              <div className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-white">App Entry Security PIN</p>
                    <p className="text-xs font-mono text-amber-200 mt-0.5 tracking-widest">
                      {pinConfig?.enabled
                        ? `${'•'.repeat(pinConfig.pinLength)} (${pinConfig.pinLength}-digit active)`
                        : 'Not set yet'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {pinConfig?.enabled
                        ? `Stored as a salted SHA-256 hash — exact digits are hidden for safety. Auto-lock: ${
                            pinConfig.autoLockMinutes === 0
                              ? 'On Re-open'
                              : `After ${pinConfig.autoLockMinutes} min`
                          }.`
                        : 'Set a 4 or 6 digit PIN so CTRL asks for it every time the app re-opens.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pinConfig?.enabled && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLockNow();
                      }}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      Lock Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('security-pin')}
                    className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                  >
                    {pinConfig?.enabled ? 'Change / Remove PIN' : 'Set Security PIN'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Avatar Card */}
              <div className="md:col-span-5 rounded-2xl border border-white/10 bg-[#050B14]/70 p-5 flex flex-col items-center text-center space-y-4">
                <div className="relative">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-28 w-28 rounded-2xl object-cover border-2 border-[#00E5FF]/40 shadow-lg"
                    />
                  ) : (
                    <div className="flex h-28 w-28 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00E5FF]/20 to-[#7B61FF]/25 border-2 border-white/15 text-[#00E5FF]">
                      <User className="h-12 w-12" aria-hidden="true" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    aria-label="Upload profile photo from gallery"
                    className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E5FF] text-[#050B14] shadow-md hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarPicked(e)}
                    className="hidden"
                  />
                </div>

                <div>
                  <p className="text-base font-semibold text-white">
                    {displayName || 'Operator'}
                  </p>
                  {userEmail && (
                    <p className="text-xs text-[#00E5FF] font-mono mt-0.5 truncate max-w-[220px]">
                      {userEmail}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3.5 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{uploadingAvatar ? 'Processing...' : 'Pick from Gallery'}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveAvatarUrl(null);
                        flash('Profile photo removed.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Name & Quick Wallpaper Controls */}
              <div className="md:col-span-7 space-y-4">
                <form
                  onSubmit={handleSaveName}
                  className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-5 space-y-3"
                >
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    Display Name
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="profile-display-name"
                      type="text"
                      maxLength={48}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder="Enter your profile name"
                      className="flex-1 rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-xs font-semibold text-[#050B14] hover:opacity-95 cursor-pointer shrink-0"
                    >
                      Save Name
                    </button>
                  </div>
                </form>

                {/* Display Mode (Desktop / Mobile / Auto) */}
                <div className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Device Layout Mode
                    </span>
                    <span className="text-[11px] font-mono text-[#00E5FF]">
                      Detected: {detectedMode === 'desktop' ? 'Desktop' : 'Mobile'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'auto',
                          label: 'Auto',
                          icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
                        },
                        {
                          id: 'desktop',
                          label: 'Desktop Mode',
                          icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" />,
                        },
                        {
                          id: 'mobile',
                          label: 'Mobile Mode',
                          icon: <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />,
                        },
                      ] as const
                    ).map((opt) => {
                      const active = modePreference === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onChangeModePreference(opt.id);
                            flash(`Layout mode set to ${opt.label}.`);
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/45 text-[#00E5FF]'
                              : 'border border-white/10 bg-[#07101F] text-slate-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {opt.icon}
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wallpaper Preview + Brightness/Blur Tuning */}
                <div className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Active App Wallpaper
                    </span>
                    <button
                      type="button"
                      onClick={handleResetWallpaper}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-[#00E5FF] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  <div
                    className="relative h-28 w-full overflow-hidden rounded-xl border border-white/12 bg-[#050B14]"
                    style={
                      previewVisual.gradientCss
                        ? { background: previewVisual.gradientCss }
                        : undefined
                    }
                  >
                    {previewVisual.imageUrl && (
                      <img
                        src={previewVisual.imageUrl}
                        alt="Active wallpaper preview"
                        className={`h-full w-full object-cover ${
                          wallpaper.blurEnabled ? 'blur-sm scale-105' : ''
                        }`}
                      />
                    )}
                    <div
                      className="absolute inset-0 bg-[#050B14]"
                      style={{ opacity: wallpaper.dimOpacity / 100 }}
                    />
                    <div className="absolute inset-0 flex items-center justify-between px-4">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          {wallpaper.mode === 'gallery'
                            ? 'Custom Gallery Photo'
                            : wallpaper.mode === 'stock'
                              ? STOCK_WALLPAPERS.find((w) => w.id === wallpaper.wallpaperId)
                                  ?.name || 'Stock Wallpaper'
                              : 'CTRL Obsidian Default'}
                        </p>
                        <p className="text-[11px] text-slate-300">
                          Dim: {wallpaper.dimOpacity}% {wallpaper.blurEnabled ? '· Soft Blur ON' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('stock')}
                        className="rounded-lg bg-[#00E5FF]/20 border border-[#00E5FF]/40 px-3 py-1.5 text-[11px] font-medium text-[#00E5FF] cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                        <span>Dark Overlay</span>
                        <span className="font-mono text-[#00E5FF]">
                          {wallpaper.dimOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={85}
                        step={5}
                        value={wallpaper.dimOpacity}
                        onChange={(e) =>
                          onSaveWallpaper({
                            ...wallpaper,
                            dimOpacity: Number(e.target.value),
                          })
                        }
                        aria-label="Wallpaper overlay darkness"
                        className="w-full accent-[#00E5FF] cursor-pointer"
                      />
                    </div>

                    <label className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#07101F] px-3 py-2 text-xs text-slate-200 cursor-pointer">
                      <span>Soft Background Blur</span>
                      <input
                        type="checkbox"
                        checked={wallpaper.blurEnabled}
                        onChange={(e) =>
                          onSaveWallpaper({
                            ...wallpaper,
                            blurEnabled: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#00E5FF]"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security-pin' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#050B14]/75 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#00E5FF]">
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      App Entry Security PIN
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      {pinConfig?.enabled
                        ? `Active (${pinConfig.pinLength}-digit PIN). Required whenever you re-open CTRL on this browser or app.`
                        : 'Protect your CTRL workspace with a 4 or 6 digit PIN required whenever you re-open the app.'}
                    </p>
                  </div>
                </div>
                {pinConfig?.enabled && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLockNow();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer shrink-0"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lock App Now</span>
                  </button>
                )}
              </div>

              {pinConfig?.enabled && (
                <div className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-200">
                    Auto-Lock When Away
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { val: 0, label: 'On Re-open' },
                        { val: 1, label: 'After 1 min' },
                        { val: 5, label: 'After 5 min' },
                        { val: 15, label: 'After 15 min' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => {
                          setPinTimeoutDraft(opt.val);
                          onUpdatePinTimeout(opt.val);
                          flash(`Auto-lock set to ${opt.label}.`);
                        }}
                        className={`rounded-xl px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                          pinConfig.autoLockMinutes === opt.val
                            ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]'
                            : 'border border-white/10 bg-[#07101F] text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg('');
                  const cleanNew = newPinDraft.replace(/\D/g, '');
                  const cleanConfirm = confirmPinDraft.replace(/\D/g, '');
                  if (cleanNew.length !== pinLenDraft) {
                    setErrorMsg(`Please enter a ${pinLenDraft}-digit numeric PIN.`);
                    return;
                  }
                  if (cleanNew !== cleanConfirm) {
                    setErrorMsg('New PIN and confirm PIN do not match.');
                    return;
                  }
                  setSavingPin(true);
                  try {
                    if (pinConfig?.enabled) {
                      const ok = await verifyPinAgainstConfig(
                        currentPinDraft.replace(/\D/g, ''),
                        pinConfig
                      );
                      if (!ok) {
                        setErrorMsg('Current PIN is incorrect.');
                        return;
                      }
                    }
                    await onSetPin(cleanNew, pinLenDraft, pinTimeoutDraft);
                    setCurrentPinDraft('');
                    setNewPinDraft('');
                    setConfirmPinDraft('');
                    flash(
                      pinConfig?.enabled
                        ? 'Security PIN updated successfully.'
                        : 'App Security PIN enabled.'
                    );
                  } finally {
                    setSavingPin(false);
                  }
                }}
                className="rounded-2xl border border-white/10 bg-[#050B14]/70 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-200">
                    {pinConfig?.enabled ? 'Change Security PIN' : 'Enable Security PIN'}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {([4, 6] as const).map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => {
                          setPinLenDraft(len);
                          setNewPinDraft('');
                          setConfirmPinDraft('');
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          pinLenDraft === len
                            ? 'bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]'
                            : 'border border-white/10 bg-[#07101F] text-slate-400 hover:text-white'
                        }`}
                      >
                        {len}-Digit
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pinConfig?.enabled && (
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="pin-current-input"
                        className="block text-[11px] text-slate-400 mb-1"
                      >
                        Current PIN
                      </label>
                      <input
                        id="pin-current-input"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={currentPinDraft}
                        onChange={(e) =>
                          setCurrentPinDraft(e.target.value.replace(/\D/g, ''))
                        }
                        placeholder="Enter current PIN"
                        className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2 text-sm font-mono tracking-[0.25em] text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="pin-new-input"
                      className="block text-[11px] text-slate-400 mb-1"
                    >
                      New {pinLenDraft}-Digit PIN
                    </label>
                    <input
                      id="pin-new-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={pinLenDraft}
                      value={newPinDraft}
                      onChange={(e) =>
                        setNewPinDraft(
                          e.target.value.replace(/\D/g, '').slice(0, pinLenDraft)
                        )
                      }
                      placeholder={pinLenDraft === 4 ? '••••' : '••••••'}
                      className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2 text-sm font-mono tracking-[0.25em] text-white outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pin-confirm-input"
                      className="block text-[11px] text-slate-400 mb-1"
                    >
                      Confirm New PIN
                    </label>
                    <input
                      id="pin-confirm-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={pinLenDraft}
                      value={confirmPinDraft}
                      onChange={(e) =>
                        setConfirmPinDraft(
                          e.target.value.replace(/\D/g, '').slice(0, pinLenDraft)
                        )
                      }
                      placeholder={pinLenDraft === 4 ? '••••' : '••••••'}
                      className="w-full rounded-xl bg-[#07101F] border border-white/12 px-3.5 py-2 text-sm font-mono tracking-[0.25em] text-white outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {pinConfig?.enabled ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg('');
                        const ok = await verifyPinAgainstConfig(
                          currentPinDraft.replace(/\D/g, ''),
                          pinConfig
                        );
                        if (!ok) {
                          setErrorMsg(
                            'Enter your current PIN above first to remove App Lock.'
                          );
                          return;
                        }
                        onRemovePin();
                        setCurrentPinDraft('');
                        setNewPinDraft('');
                        setConfirmPinDraft('');
                        flash('App Security PIN removed.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove PIN</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Stored as a salted SHA-256 hash on this device (works offline).
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={savingPin}
                    className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {savingPin
                      ? 'Saving...'
                      : pinConfig?.enabled
                        ? 'Update PIN'
                        : 'Save & Enable PIN'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'stock' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {WALLPAPER_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  const count =
                    cat === 'All'
                      ? STOCK_WALLPAPERS.length
                      : STOCK_WALLPAPERS.filter((w) => w.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#00E5FF] text-[#050B14] font-semibold'
                          : 'border border-white/10 bg-[#07101F] text-slate-300 hover:border-[#00E5FF]/40 hover:text-white'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredWallpapers.map((item) => {
                  const isSelected =
                    (wallpaper.mode === 'stock' && wallpaper.wallpaperId === item.id) ||
                    (wallpaper.mode === 'default' && item.id === 'ctrl-obsidian');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectStock(item)}
                      className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#00E5FF] ring-2 ring-[#00E5FF]/40'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div
                        className="h-32 w-full bg-[#050B14] overflow-hidden"
                        style={
                          item.type === 'gradient' && item.previewCss
                            ? { background: item.previewCss }
                            : undefined
                        }
                      >
                        {item.type === 'image' && (
                          <img
                            src={item.src}
                            alt={item.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                      </div>
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-3 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-slate-300">
                            {item.category}
                          </p>
                        </div>
                        {isSelected && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00E5FF] text-[#050B14]">
                            <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'gallery' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-dashed border-[#00E5FF]/40 bg-[#050B14]/70 p-8 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#00E5FF]">
                  <ImageIcon className="h-7 w-7" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-white">
                    Upload Custom Wallpaper from Gallery
                  </h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Choose any JPG, PNG, or WebP photo from your phone or
                    computer. It is automatically optimized and saved locally so
                    it works smoothly even when you are offline.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={uploadingWallpaper}
                    onClick={() => wallpaperInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {uploadingWallpaper ? 'Optimizing...' : 'Choose Photo from Gallery'}
                    </span>
                  </button>
                  {wallpaper.mode === 'gallery' && (
                    <button
                      type="button"
                      onClick={handleResetWallpaper}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove Custom Photo</span>
                    </button>
                  )}
                </div>
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleGalleryWallpaperPicked(e)}
                  className="hidden"
                />
              </div>

              {wallpaper.mode === 'gallery' && wallpaper.imageUrl && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-300">
                    Current Gallery Wallpaper
                  </p>
                  <div className="relative h-48 w-full overflow-hidden rounded-xl border border-[#00E5FF]/40">
                    <img
                      src={wallpaper.imageUrl}
                      alt="Custom uploaded wallpaper"
                      className={`h-full w-full object-cover ${
                        wallpaper.blurEnabled ? 'blur-sm scale-105' : ''
                      }`}
                    />
                    <div
                      className="absolute inset-0 bg-[#050B14]"
                      style={{ opacity: wallpaper.dimOpacity / 100 }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#050B14]/85 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
