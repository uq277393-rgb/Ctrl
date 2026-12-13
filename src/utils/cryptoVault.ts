import type { AccountRecord, ManagedDevice, VaultItem } from '../types';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptAesGcm(
  plaintext: string,
  passphrase: string
): Promise<{ ciphertext: string; iv: string; salt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const enc = new TextEncoder();
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(plaintext)
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
  };
}

export async function decryptAesGcm(
  ciphertext: string,
  iv: string,
  salt: string,
  passphrase: string
): Promise<string> {
  const saltBytes = base64ToBytes(salt);
  const ivBytes = base64ToBytes(iv);
  const cipherBytes = base64ToBytes(ciphertext);
  const key = await deriveAesKey(passphrase, saltBytes);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes as BufferSource },
    key,
    cipherBytes as BufferSource
  );
  return new TextDecoder().decode(plainBuffer);
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface SecurityFinding {
  id: string;
  severity: 'High' | 'Medium' | 'Low';
  area: string;
  title: string;
  recommendation: string;
}

export interface SecurityAuditReport {
  score: number;
  findings: SecurityFinding[];
  checkedCount: number;
}

export function runSecurityAudit(
  accounts: AccountRecord[],
  vaultItems: VaultItem[],
  devices: ManagedDevice[]
): SecurityAuditReport {
  const findings: SecurityFinding[] = [];
  let deductions = 0;

  // 1. Accounts without 2FA
  const no2fa = accounts.filter((a) => !a.twoFactorEnabled);
  if (no2fa.length > 0) {
    deductions += Math.min(30, no2fa.length * 10);
    findings.push({
      id: 'acc-no-2fa',
      severity: 'High',
      area: 'Accounts',
      title: `${no2fa.length} account(s) have 2FA disabled`,
      recommendation: `Enable Two-Factor Authentication on ${no2fa
        .map((a) => a.service)
        .slice(0, 3)
        .join(', ')}.`,
    });
  }

  // 2. Weak or reused account secrets
  const secretCounts = new Map<string, string[]>();
  const weakAccounts: string[] = [];
  for (const acc of accounts) {
    if (!acc.secret) continue;
    if (acc.secret.length < 10) {
      weakAccounts.push(acc.service);
    }
    const list = secretCounts.get(acc.secret) || [];
    list.push(acc.service);
    secretCounts.set(acc.secret, list);
  }

  if (weakAccounts.length > 0) {
    deductions += Math.min(20, weakAccounts.length * 8);
    findings.push({
      id: 'acc-weak-secret',
      severity: 'Medium',
      area: 'Accounts',
      title: `${weakAccounts.length} saved credential(s) shorter than 10 characters`,
      recommendation: `Use longer unique passphrases for ${weakAccounts
        .slice(0, 3)
        .join(', ')}.`,
    });
  }

  const reusedGroups = Array.from(secretCounts.values()).filter(
    (services) => services.length > 1
  );
  if (reusedGroups.length > 0) {
    deductions += 20;
    findings.push({
      id: 'acc-reused-secret',
      severity: 'High',
      area: 'Accounts',
      title: `Reused credential detected across ${reusedGroups[0].join(' & ')}`,
      recommendation: 'Assign a unique password to every platform.',
    });
  }

  // 3. Unencrypted HTTP login URLs
  const insecureUrls = accounts.filter(
    (a) =>
      a.loginUrl &&
      /^http:\/\//i.test(a.loginUrl) &&
      !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(a.loginUrl)
  );
  if (insecureUrls.length > 0) {
    deductions += 10;
    findings.push({
      id: 'acc-http-url',
      severity: 'Medium',
      area: 'Transport',
      title: `${insecureUrls.length} account portal uses unencrypted HTTP`,
      recommendation: 'Upgrade login portal URLs to https://.',
    });
  }

  // 4. Plaintext Password items in Vault
  const plaintextVaultPasswords = vaultItems.filter(
    (v) => v.category === 'Password' && !v.encrypted
  );
  if (plaintextVaultPasswords.length > 0) {
    deductions += Math.min(20, plaintextVaultPasswords.length * 8);
    findings.push({
      id: 'vault-plaintext',
      severity: 'Medium',
      area: 'Cyber Vault',
      title: `${plaintextVaultPasswords.length} Vault password(s) are not AES-256-GCM locked`,
      recommendation:
        'Use "Encrypt with Passphrase" when saving sensitive credentials in Vault.',
    });
  }

  // 5. Remote device agent URLs over non-loopback HTTP
  const remoteHttpAgents = devices.filter(
    (d) =>
      d.agentUrl &&
      /^http:\/\//i.test(d.agentUrl) &&
      !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(d.agentUrl)
  );
  if (remoteHttpAgents.length > 0) {
    deductions += 10;
    findings.push({
      id: 'dev-http-agent',
      severity: 'Low',
      area: 'Core Systems',
      title: `${remoteHttpAgents.length} remote agent endpoint uses HTTP`,
      recommendation:
        'Wrap LAN/remote companion agents in Tailscale or HTTPS reverse proxy.',
    });
  }

  return {
    score: Math.max(0, 100 - deductions),
    findings,
    checkedCount: accounts.length + vaultItems.length + devices.length,
  };
}

export interface UrlThreatInspection {
  validSyntax: boolean;
  protocol: string;
  hostname: string;
  riskLevel: 'Safe' | 'Caution' | 'Dangerous';
  signals: string[];
}

export function inspectUrlThreat(raw: string): UrlThreatInspection {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      validSyntax: false,
      protocol: '—',
      hostname: '—',
      riskLevel: 'Caution',
      signals: ['Enter a URL to inspect.'],
    };
  }

  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return {
      validSyntax: false,
      protocol: trimmed.split(':')[0] + ':',
      hostname: 'Blocked script scheme',
      riskLevel: 'Dangerous',
      signals: [
        'Active script URI scheme detected (XSS risk). Never open untrusted javascript: or data: links.',
      ],
    };
  }

  try {
    const parsed = new URL(trimmed);
    const signals: string[] = [];
    let risk: 'Safe' | 'Caution' | 'Dangerous' = 'Safe';

    if (parsed.protocol === 'http:') {
      signals.push('Unencrypted HTTP transport (no TLS).');
      risk = 'Caution';
    } else if (parsed.protocol !== 'https:') {
      signals.push(`Non-web scheme "${parsed.protocol}" detected.`);
      risk = 'Caution';
    }

    if (parsed.username || parsed.password) {
      signals.push('Embedded credentials in URL authority (phishing/spoof pattern).');
      risk = 'Dangerous';
    }

    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(parsed.hostname)) {
      signals.push('Raw IPv4 host instead of verified domain name.');
      if (risk === 'Safe') risk = 'Caution';
    }

    if (parsed.hostname.includes('xn--')) {
      signals.push('Punycode IDN domain (xn--) — inspect carefully for lookalike homographs.');
      risk = 'Dangerous';
    }

    const suspiciousParams = ['redirect', 'next', 'url', 'return', 'target'];
    const foundParams = suspiciousParams.filter((p) =>
      parsed.searchParams.has(p)
    );
    if (foundParams.length > 0) {
      signals.push(
        `Redirect query parameters present (${foundParams.join(', ')}). Verify final destination.`
      );
      if (risk === 'Safe') risk = 'Caution';
    }

    if (signals.length === 0) {
      signals.push('HTTPS transport with clean hostname structure and no suspicious parameters.');
    }

    return {
      validSyntax: true,
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      riskLevel: risk,
      signals,
    };
  } catch {
    return {
      validSyntax: false,
      protocol: 'Invalid',
      hostname: 'Parse failed',
      riskLevel: 'Caution',
      signals: ['Could not parse URL syntax. Include https:// prefix.'],
    };
  }
}
