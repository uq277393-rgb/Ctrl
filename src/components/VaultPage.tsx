import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Copy,
  Check,
  Eye,
  EyeOff,
  X,
  Lock,
  Unlock,
} from 'lucide-react';
import type { VaultItem, VaultCategory } from '../types';
import { decryptAesGcm, encryptAesGcm } from '../utils/cryptoVault';

interface VaultPageProps {
  items: VaultItem[];
  onAddItem: (
    title: string,
    category: VaultCategory,
    text: string,
    cryptoMeta?: { encrypted: boolean; iv: string; salt: string }
  ) => void;
  onDeleteItem: (id: string) => void;
}

const CATEGORIES: VaultCategory[] = [
  'Command',
  'Password',
  'Note',
  'Link',
  'Idea',
];

export const VaultPage: React.FC<VaultPageProps> = ({
  items,
  onAddItem,
  onDeleteItem,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<VaultCategory>('Command');
  const [text, setText] = useState('');
  const [encryptPassphrase, setEncryptPassphrase] = useState('');
  const [formError, setFormError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<VaultCategory | 'All'>(
    'All'
  );
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [unlockedText, setUnlockedText] = useState<Record<string, string>>({});
  const [unlockInputs, setUnlockInputs] = useState<Record<string, string>>({});
  const [unlockErrors, setUnlockErrors] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat =
        activeCategory === 'All' || item.category === activeCategory;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (!item.encrypted && item.text.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
  }, [items, searchQuery, activeCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanText = text.trim();
    const cleanPass = encryptPassphrase.trim();
    if (!cleanTitle || !cleanText) {
      setFormError('Please provide both a title and text content.');
      return;
    }

    if (cleanPass) {
      try {
        const enc = await encryptAesGcm(cleanText, cleanPass);
        onAddItem(cleanTitle, category, enc.ciphertext, {
          encrypted: true,
          iv: enc.iv,
          salt: enc.salt,
        });
      } catch {
        setFormError('Browser encryption failed. Check Web Crypto support.');
        return;
      }
    } else {
      onAddItem(cleanTitle, category, cleanText);
    }

    setTitle('');
    setCategory('Command');
    setText('');
    setEncryptPassphrase('');
    setFormError('');
    setIsFormOpen(false);
  };

  const handleDecryptItem = async (item: VaultItem) => {
    const pass = (unlockInputs[item.id] || '').trim();
    if (!pass || !item.iv || !item.salt) {
      setUnlockErrors((prev) => ({
        ...prev,
        [item.id]: 'Enter your encryption passphrase.',
      }));
      return;
    }
    try {
      const plain = await decryptAesGcm(item.text, item.iv, item.salt, pass);
      setUnlockedText((prev) => ({ ...prev, [item.id]: plain }));
      setUnlockInputs((prev) => ({ ...prev, [item.id]: '' }));
      setUnlockErrors((prev) => ({ ...prev, [item.id]: '' }));
    } catch {
      setUnlockErrors((prev) => ({
        ...prev,
        [item.id]: 'Incorrect passphrase.',
      }));
    }
  };

  const handleLockItem = (id: string) => {
    setUnlockedText((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Cyber Vault
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Store terminal cheat sheets, credentials, security notes, and links
            with optional client-side AES-256-GCM encryption.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsFormOpen((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          {isFormOpen ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add New Item</span>
            </>
          )}
        </button>
      </div>

      {/* Add New Item Form */}
      {isFormOpen && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25">
          <h2 className="text-lg font-semibold text-white mb-4">
            New Vault Entry
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="vault-title"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Title
                </label>
                <input
                  id="vault-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="e.g. Nmap Full TCP Scan, Lab VPN Creds..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="vault-category"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="vault-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VaultCategory)}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="vault-text"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Text
              </label>
              <textarea
                id="vault-text"
                rows={3}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Enter CLI command, credential, security note, or URL..."
                className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
              />
            </div>

            <div>
              <label
                htmlFor="vault-passphrase"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Optional AES-256-GCM Passphrase (encrypts content locally before saving)
              </label>
              <input
                id="vault-passphrase"
                type="password"
                value={encryptPassphrase}
                onChange={(e) => setEncryptPassphrase(e.target.value)}
                placeholder="Leave blank to store unencrypted, or enter passphrase to lock..."
                className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#7B61FF]"
              />
            </div>

            {formError && (
              <p className="text-xs text-rose-400" role="alert">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setFormError('');
                }}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                Save to Vault
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search commands, notes, or vault items..."
            aria-label="Search vault items"
            className="w-full rounded-xl bg-[#0A1322] border border-white/10 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
          />
        </div>

        {/* Category Filter Segmented Buttons */}
        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8"
          role="group"
          aria-label="Filter by category"
        >
          {(['All', ...CATEGORIES] as const).map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Vault List */}
      <section className="ctrl-glass rounded-2xl overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-300">
              {items.length === 0
                ? 'Your Cyber Vault is empty.'
                : 'No matching items found.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {items.length === 0
                ? 'Save commands from Courses or click "Add New Item" above.'
                : 'Try clearing your search filter or selecting another category.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/8">
            {filteredItems.map((item) => {
              const isPassword = item.category === 'Password';
              const isCommand = item.category === 'Command';
              const isRevealed = !!revealedIds[item.id];
              const isCopied = copiedId === item.id;
              const isEncrypted = Boolean(item.encrypted);
              const decryptedVal = unlockedText[item.id];
              const effectiveText = isEncrypted ? decryptedVal : item.text;

              return (
                <li
                  key={item.id}
                  className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <h3 className="text-base font-semibold text-white break-words">
                        {item.title}
                      </h3>
                      <span className="text-xs text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          item.category === 'Command'
                            ? 'text-[#00E5FF]'
                            : item.category === 'Password'
                              ? 'text-amber-300'
                              : item.category === 'Idea'
                                ? 'text-[#7B61FF]'
                                : item.category === 'Link'
                                  ? 'text-emerald-400'
                                  : 'text-slate-300'
                        }`}
                      >
                        {item.category}
                      </span>
                      {isEncrypted && (
                        <>
                          <span className="text-xs text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-mono text-emerald-400">
                            AES-256-GCM
                          </span>
                        </>
                      )}
                      <span className="text-xs text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <time className="text-xs text-slate-400 tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </time>
                    </div>

                    {isEncrypted && decryptedVal === undefined ? (
                      <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 max-w-md">
                        <input
                          type="password"
                          value={unlockInputs[item.id] || ''}
                          onChange={(e) =>
                            setUnlockInputs((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Enter passphrase to decrypt..."
                          aria-label={`Passphrase for ${item.title}`}
                          className="flex-1 rounded-lg bg-[#07101F] border border-white/10 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                        />
                        <button
                          type="button"
                          onClick={() => handleDecryptItem(item)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap"
                        >
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Decrypt</span>
                        </button>
                      </div>
                    ) : (
                      <p
                        className={`mt-2 text-sm break-words whitespace-pre-wrap leading-relaxed ${
                          isPassword || isCommand
                            ? 'font-mono text-[#00E5FF]/90'
                            : 'text-slate-300'
                        }`}
                      >
                        {isPassword && !isRevealed && effectiveText
                          ? '•'.repeat(
                              Math.min(Math.max(effectiveText.length, 8), 20)
                            )
                          : effectiveText}
                      </p>
                    )}

                    {unlockErrors[item.id] && (
                      <p className="mt-1.5 text-xs text-rose-400" role="alert">
                        {unlockErrors[item.id]}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    {isEncrypted && decryptedVal !== undefined && (
                      <button
                        type="button"
                        onClick={() => handleLockItem(item.id)}
                        aria-label={`Lock ${item.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-emerald-400 hover:bg-white/8 transition-colors cursor-pointer"
                      >
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}

                    {isPassword && (!isEncrypted || decryptedVal !== undefined) && (
                      <button
                        type="button"
                        onClick={() => toggleReveal(item.id)}
                        aria-label={isRevealed ? 'Hide secret' : 'Show secret'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white transition-colors cursor-pointer"
                      >
                        {isRevealed ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    )}

                    {effectiveText !== undefined && (
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, effectiveText)}
                        aria-label={`Copy ${item.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-[#00E5FF] transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <Check
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/12 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
