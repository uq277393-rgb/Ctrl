export type PinAutoLockTimeout = 0 | 1 | 5 | 15; // 0 = on app re-open only

export interface StoredAppPinConfig {
  enabled: boolean;
  salt: string;
  hash: string;
  pinLength: 4 | 6;
  autoLockMinutes: PinAutoLockTimeout;
  failedAttempts: number;
  lockedUntilMs: number;
  updatedAt: string;
}

const PIN_CONFIG_PREFIX = 'ctrl_app_pin_cfg_';
const PIN_PROMPT_DISMISSED_PREFIX = 'ctrl_app_pin_prompt_skip_';
const PIN_SESSION_UNLOCK_PREFIX = 'ctrl_app_pin_unlocked_';
const PIN_LAST_HIDDEN_PREFIX = 'ctrl_app_pin_hidden_';

export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_SECONDS = 30;

export function getPinScopeKey(
  uid?: string | null,
  email?: string | null,
  userName?: string | null
): string {
  const raw = (uid || email || userName || 'local').trim().toLowerCase();
  return raw.replace(/[^a-z0-9_-]/g, '_').slice(0, 64) || 'local';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltHex(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(16);
    crypto.getRandomValues(buf);
    return bytesToHex(buf);
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 18)}`;
}

// Pure-JS fallback hash only for non-secure contexts where SubtleCrypto is absent
function fallbackDigestHex(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0')
  );
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const payload = `ctrl-pin-v1:${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    // Stretch iteratively to slow down offline brute force while staying instant on phones
    let digest = await crypto.subtle.digest('SHA-256', data);
    for (let i = 0; i < 3; i++) {
      digest = await crypto.subtle.digest('SHA-256', digest);
    }
    return bytesToHex(new Uint8Array(digest));
  }
  return fallbackDigestHex(payload);
}

function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function readPinConfig(scopeKey: string): StoredAppPinConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${PIN_CONFIG_PREFIX}${scopeKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAppPinConfig>;
    if (!parsed || !parsed.enabled || !parsed.salt || !parsed.hash) return null;
    return {
      enabled: true,
      salt: String(parsed.salt),
      hash: String(parsed.hash),
      pinLength: parsed.pinLength === 6 ? 6 : 4,
      autoLockMinutes:
        parsed.autoLockMinutes === 1 ||
        parsed.autoLockMinutes === 5 ||
        parsed.autoLockMinutes === 15
          ? parsed.autoLockMinutes
          : 0,
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockedUntilMs: Number(parsed.lockedUntilMs) || 0,
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function writePinConfig(
  scopeKey: string,
  config: StoredAppPinConfig | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${PIN_CONFIG_PREFIX}${scopeKey}`;
    if (!config) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(config));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function createPinConfig(
  pin: string,
  pinLength: 4 | 6,
  autoLockMinutes: PinAutoLockTimeout = 0
): Promise<StoredAppPinConfig> {
  const salt = generateSaltHex();
  const hash = await hashPin(pin, salt);
  return {
    enabled: true,
    salt,
    hash,
    pinLength,
    autoLockMinutes,
    failedAttempts: 0,
    lockedUntilMs: 0,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyPinAgainstConfig(
  pin: string,
  config: StoredAppPinConfig
): Promise<boolean> {
  const digest = await hashPin(pin, config.salt);
  return safeCompareHex(digest, config.hash);
}

export function isPinSessionUnlocked(scopeKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.sessionStorage.getItem(`${PIN_SESSION_UNLOCK_PREFIX}${scopeKey}`) ===
      '1'
    );
  } catch {
    return false;
  }
}

export function setPinSessionUnlocked(scopeKey: string, unlocked: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${PIN_SESSION_UNLOCK_PREFIX}${scopeKey}`;
    if (unlocked) {
      window.sessionStorage.setItem(key, '1');
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function markPinTabHidden(scopeKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${PIN_LAST_HIDDEN_PREFIX}${scopeKey}`,
      String(Date.now())
    );
  } catch {
    // Ignore storage errors
  }
}

export function consumePinHiddenElapsedMs(scopeKey: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const key = `${PIN_LAST_HIDDEN_PREFIX}${scopeKey}`;
    const raw = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    if (!raw) return 0;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return 0;
    return Math.max(0, Date.now() - ts);
  } catch {
    return 0;
  }
}

export function isPinPromptDismissed(scopeKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(`${PIN_PROMPT_DISMISSED_PREFIX}${scopeKey}`) ===
      '1'
    );
  } catch {
    return false;
  }
}

export function setPinPromptDismissed(scopeKey: string, dismissed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${PIN_PROMPT_DISMISSED_PREFIX}${scopeKey}`;
    if (dismissed) {
      window.localStorage.setItem(key, '1');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
