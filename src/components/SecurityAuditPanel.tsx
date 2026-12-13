import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  KeyRound,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import type { AccountRecord, ManagedDevice, VaultItem } from '../types';
import {
  inspectUrlThreat,
  runSecurityAudit,
  sha256Hex,
} from '../utils/cryptoVault';

interface SecurityAuditPanelProps {
  accounts: AccountRecord[];
  vaultItems: VaultItem[];
  devices: ManagedDevice[];
}

export const SecurityAuditPanel: React.FC<SecurityAuditPanelProps> = ({
  accounts,
  vaultItems,
  devices,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [cryptoInput, setCryptoInput] = useState('');
  const [shaOutput, setShaOutput] = useState('');
  const [b64Output, setB64Output] = useState('');
  const [cryptoError, setCryptoError] = useState('');
  const [copiedSha, setCopiedSha] = useState(false);

  const audit = useMemo(
    () => runSecurityAudit(accounts, vaultItems, devices),
    [accounts, vaultItems, devices]
  );

  const urlInspection = useMemo(() => {
    if (!urlInput.trim()) return null;
    return inspectUrlThreat(urlInput);
  }, [urlInput]);

  const handleComputeHash = async () => {
    setCryptoError('');
    if (!cryptoInput) {
      setShaOutput('');
      setB64Output('');
      return;
    }
    const digest = await sha256Hex(cryptoInput);
    setShaOutput(digest);
    try {
      const encoded = btoa(
        new TextEncoder()
          .encode(cryptoInput)
          .reduce((acc, byte) => acc + String.fromCharCode(byte), '')
      );
      setB64Output(encoded);
    } catch {
      setB64Output('');
    }
  };

  const handleDecodeBase64 = () => {
    setCryptoError('');
    if (!cryptoInput.trim()) return;
    try {
      const bin = atob(cryptoInput.trim());
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      setB64Output(new TextDecoder().decode(bytes));
      setShaOutput('');
    } catch {
      setCryptoError('Invalid Base64 string provided.');
    }
  };

  const copySha = async () => {
    if (!shaOutput) return;
    try {
      await navigator.clipboard.writeText(shaOutput);
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Threat Analyzer &amp; Crypto Lab
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Real client-side posture auditing, URL threat inspection, and Web
          Crypto hashing without sending secrets to any external server.
        </p>
      </div>

      {/* Live Workspace Security Posture Audit */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            {audit.score >= 80 ? (
              <ShieldCheck
                className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <ShieldAlert
                className="h-6 w-6 text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <div>
              <h2 className="text-lg font-semibold text-white">
                Workspace Security Posture Audit
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Evaluated {audit.checkedCount} saved accounts, vault entries,
                and device endpoints.
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-400">Hygiene Score</p>
            <p
              className={`text-2xl sm:text-3xl font-semibold tabular-nums ${
                audit.score >= 80
                  ? 'text-emerald-400'
                  : audit.score >= 55
                    ? 'text-amber-300'
                    : 'text-rose-400'
              }`}
            >
              {audit.score}/100
            </p>
          </div>
        </div>

        {audit.findings.length === 0 ? (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 text-xs sm:text-sm text-emerald-200">
            No security posture issues detected across your current accounts,
            Vault items, and endpoints.
          </div>
        ) : (
          <ul className="divide-y divide-white/8 border-t border-white/8">
            {audit.findings.map((finding) => (
              <li
                key={finding.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 mt-0.5 ${
                      finding.severity === 'High'
                        ? 'text-rose-400'
                        : finding.severity === 'Medium'
                          ? 'text-amber-300'
                          : 'text-[#00E5FF]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">
                      <span className="font-mono text-xs text-slate-400 mr-2">
                        [{finding.severity} · {finding.area}]
                      </span>
                      {finding.title}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {finding.recommendation}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* URL Threat Inspector & Crypto Lab */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* URL Threat Inspector */}
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Search className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Suspicious URL Threat Inspector
              </h2>
              <p className="text-xs text-slate-400">
                Inspect links for XSS schemes, IP literals, punycode lookalikes,
                and open-redirect parameters before opening.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="url-threat-input" className="sr-only">
              URL to inspect
            </label>
            <input
              id="url-threat-input"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any URL (e.g. https://example.com?next=...)..."
              className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm font-mono text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>

          {urlInspection && (
            <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-slate-300 truncate">
                  {urlInspection.protocol} · {urlInspection.hostname}
                </span>
                <span
                  className={`font-semibold ${
                    urlInspection.riskLevel === 'Safe'
                      ? 'text-emerald-400'
                      : urlInspection.riskLevel === 'Caution'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {urlInspection.riskLevel}
                </span>
              </div>
              <ul className="space-y-1.5 text-slate-300 border-t border-white/8 pt-2.5">
                {urlInspection.signals.map((sig, i) => (
                  <li key={i}>• {sig}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Web Crypto SHA-256 & Base64 Lab */}
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Web Crypto SHA-256 &amp; Base64 Tool
              </h2>
              <p className="text-xs text-slate-400">
                Compute cryptographic SHA-256 file/string digests or encode &amp;
                decode Base64 payloads.
              </p>
            </div>
          </div>

          <textarea
            rows={3}
            value={cryptoInput}
            onChange={(e) => setCryptoInput(e.target.value)}
            placeholder="Enter text, token, or Base64 payload..."
            aria-label="Crypto input text"
            className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm font-mono text-white placeholder-slate-500 outline-none focus:border-[#7B61FF]"
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleComputeHash}
              className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              Compute SHA-256 + Base64
            </button>
            <button
              type="button"
              onClick={handleDecodeBase64}
              className="rounded-xl border border-white/15 bg-[#07101F] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#7B61FF] cursor-pointer whitespace-nowrap"
            >
              Decode Base64
            </button>
          </div>

          {cryptoError && (
            <p className="text-xs text-rose-400" role="alert">
              {cryptoError}
            </p>
          )}

          {shaOutput && (
            <div className="rounded-xl border border-white/10 bg-[#07101F] p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-[#00E5FF]">
                  SHA-256 Digest
                </span>
                <button
                  type="button"
                  onClick={copySha}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  {copiedSha ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedSha ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs font-mono text-slate-200 break-all">
                {shaOutput}
              </p>
            </div>
          )}

          {b64Output && (
            <div className="rounded-xl border border-white/10 bg-[#07101F] p-3 space-y-1.5">
              <span className="text-[11px] font-mono text-[#7B61FF]">
                Base64 Output
              </span>
              <p className="text-xs font-mono text-slate-200 break-all">
                {b64Output}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
