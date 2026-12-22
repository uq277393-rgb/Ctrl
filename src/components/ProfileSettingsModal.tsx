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
} from 'lucide-react';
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

interface ProfileSettingsModalProps {
  open: boolean;
  displayName: string;
  userEmail: string | null;
  avatarUrl: string | null;
  wallpaper: UserWallpaperConfig;
  onClose: () => void;
  onSaveDisplayName: (nextName: string) => void;
  onSaveAvatarUrl: (nextUrl: string | null) => void;
  onSaveWallpaper: (nextWallpaper: UserWallpaperConfig) => void;
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  displayName,
  userEmail,
  avatarUrl,
  wallpaper,
  onClose,
  onSaveDisplayName,
  onSaveAvatarUrl,
  onSaveWallpaper,
}) => {
  const [nameDraft, setNameDraft] = useState(displayName);
  const [activeTab, setActiveTab] = useState<'profile' | 'stock' | 'gallery'>('profile');
  const [selectedCategory, setSelectedCategory] = useState<WallpaperCategory>('All');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingWallpaper, setUploadingWallpaper] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setNameDraft(displayName);
      setErrorMsg('');
      setStatusMsg('');
    }
  }, [open, displayName]);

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
              { id: 'profile', label: 'Profile & Name', icon: <User className="h-3.5 w-3.5" /> },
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
