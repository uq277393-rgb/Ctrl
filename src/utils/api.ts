const DEFAULT_REMOTE_BACKEND = 'https://ctrl.uq277393.workers.dev';
const CUSTOM_API_BASE_KEY = 'ctrl_api_base_url';

function isNativeAppOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  if (proto === 'file:' || proto === 'capacitor:' || proto === 'app:' || proto === 'ionic:') {
    return true;
  }
  if (
    proto === 'http:' &&
    window.location.hostname === 'localhost' &&
    !window.location.port
  ) {
    return true;
  }
  if (
    proto === 'https:' &&
    window.location.hostname === 'localhost' &&
    !window.location.port
  ) {
    return true;
  }
  return false;
}

export function getApiBaseUrl(): string {
  const envBase =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL)
      : '';
  const cleanedEnv = envBase.trim().replace(/\/+$/, '');
  if (cleanedEnv) return cleanedEnv;

  if (typeof window !== 'undefined') {
    try {
      const stored = (window.localStorage.getItem(CUSTOM_API_BASE_KEY) || '')
        .trim()
        .replace(/\/+$/, '');
      if (stored && /^https?:\/\//i.test(stored)) {
        return stored;
      }
    } catch {
      // Ignore storage access errors
    }
    if (isNativeAppOrigin()) {
      return DEFAULT_REMOTE_BACKEND;
    }
  }

  return '';
}

export function setCustomApiBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = url.trim().replace(/\/+$/, '');
    if (!cleaned) {
      window.localStorage.removeItem(CUSTOM_API_BASE_KEY);
    } else if (/^https?:\/\//i.test(cleaned)) {
      window.localStorage.setItem(CUSTOM_API_BASE_KEY, cleaned);
    }
  } catch {
    // Ignore storage errors
  }
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), init);
}

export async function readApiJson<T extends object = Record<string, unknown>>(
  res: Response
): Promise<T & { ok?: boolean; error?: string; _htmlFallback?: boolean }> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  const trimmed = text.trim();

  if (
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<')
  ) {
    return {
      ok: false,
      _htmlFallback: true,
      error:
        'CTRL API backend (/api/*) is not active on this host yet (it returned HTML instead of JSON). Deploy the Worker with "npm run build && npx wrangler deploy" so Cloudflare serves /api/*.',
    } as T & { ok?: boolean; error?: string; _htmlFallback?: boolean };
  }

  if (!trimmed) {
    return {
      ok: res.ok,
      error: res.ok ? undefined : `Server returned HTTP ${res.status} with an empty response.`,
    } as T & { ok?: boolean; error?: string; _htmlFallback?: boolean };
  }

  try {
    return JSON.parse(trimmed) as T & {
      ok?: boolean;
      error?: string;
      _htmlFallback?: boolean;
    };
  } catch {
    return {
      ok: false,
      error: `CTRL server returned an unexpected response (HTTP ${res.status}).`,
    } as T & { ok?: boolean; error?: string; _htmlFallback?: boolean };
  }
}

export function getWebSocketUrl(): string {
  const base = getApiBaseUrl();
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}/ws`;
    } catch {
      // Fallback to same origin below
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function installApiRouting(): void {
  // No-op: components call apiFetch/apiUrl directly so read-only window.fetch is never modified.
}
