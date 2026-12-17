import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  X,
  ShieldCheck,
  AlertTriangle,
  Globe,
  RefreshCw,
  Brain,
  Copy,
  Check,
  Monitor,
} from 'lucide-react';
import { inspectUrlThreat } from '../utils/cryptoVault';
import {
  reasonWithCtrlMind,
  type MindWorkspaceContext,
} from '../utils/ctrlMind';
import type { InAppViewerTarget, MindSkill } from '../types';
import { apiFetch, readApiJson } from '../utils/api';

interface InAppViewerModalProps {
  target: InAppViewerTarget | null;
  onClose: () => void;
  getUserToken: () => Promise<string | null>;
  mindSkills: MindSkill[];
  workspace: MindWorkspaceContext;
}

interface ProbeState {
  loading: boolean;
  status?: number;
  latencyMs?: number;
  pageTitle?: string;
  contentType?: string;
  preview?: string;
  error?: string;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const InAppViewerModal: React.FC<InAppViewerModalProps> = ({
  target,
  onClose,
  getUserToken,
  mindSkills,
  workspace,
}) => {
  const [activeTab, setActiveTab] = useState<'output' | 'frame' | 'mind'>(
    'output'
  );
  const [probe, setProbe] = useState<ProbeState>({ loading: false });
  const [copiedUrl, setCopiedUrl] = useState(false);

  const safeUrl = target && isSafeHttpUrl(target.url) ? target.url : '';

  const safetyAudit = useMemo(() => {
    if (!target) return null;
    return inspectUrlThreat(target.url);
  }, [target]);

  const mindBrief = useMemo(() => {
    if (!target) return null;
    return reasonWithCtrlMind({
      query: `${target.title} ${target.description || ''} ${target.category || ''}`,
      skills: mindSkills,
      workspace,
      conversationConcepts: [],
      recentLearnedKeys: [],
      captureLearning: false,
    });
  }, [target, mindSkills, workspace]);

  const runProbe = useCallback(async () => {
    if (!target || !safeUrl) return;
    setProbe({ loading: true });

    try {
      const parsed = new URL(safeUrl);
      const isLocal =
        parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';

      if (isLocal) {
        const start = performance.now();
        const res = await fetch(safeUrl, { method: 'GET' });
        const latencyMs = Math.round(performance.now() - start);
        const text = await res.text();
        setProbe({
          loading: false,
          status: res.status,
          latencyMs,
          contentType: res.headers.get('content-type') || 'text/plain',
          preview: text.slice(0, 1200),
        });
        return;
      }

      const token = await getUserToken();
      if (!token) {
        setProbe({
          loading: false,
          error:
            'Sign in with Google to fetch live server response previews inside CTRL, or switch to the Embedded View / CTRL Mind tab.',
        });
        return;
      }

      const res = await apiFetch('/api/connectors/probe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: safeUrl, method: 'GET' }),
      });

      const data = await readApiJson<{
        ok?: boolean;
        status?: number;
        latencyMs?: number;
        pageTitle?: string;
        contentType?: string;
        preview?: string;
        error?: string;
      }>(res);

      if ((!res.ok || !data.ok) && data.error) {
        setProbe({ loading: false, error: data.error });
        return;
      }

      setProbe({
        loading: false,
        status: data.status,
        latencyMs: data.latencyMs,
        pageTitle: data.pageTitle,
        contentType: data.contentType,
        preview: data.preview,
      });
    } catch {
      setProbe({
        loading: false,
        error: 'Unable to fetch remote preview from this endpoint.',
      });
    }
  }, [target, safeUrl, getUserToken]);

  useEffect(() => {
    if (!target) return;
    setActiveTab('output');
    void runProbe();
  }, [target, runProbe]);

  if (!target) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(target.url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B14]/85 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inapp-viewer-title"
    >
      <div className="ctrl-glass w-full max-w-4xl rounded-2xl border border-[#00E5FF]/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#00E5FF] font-mono">
              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{target.category || 'CTRL In-App Viewer'}</span>
              {safetyAudit && (
                <span
                  className={
                    safetyAudit.riskLevel === 'Safe'
                      ? 'text-emerald-400'
                      : safetyAudit.riskLevel === 'Caution'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }
                >
                  · {safetyAudit.riskLevel}
                </span>
              )}
            </div>
            <h2
              id="inapp-viewer-title"
              className="mt-1 text-lg font-semibold text-white truncate"
            >
              {target.title}
            </h2>
            <p className="text-xs font-mono text-slate-400 truncate">
              {target.url}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#00E5FF]/40 cursor-pointer"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close in-app viewer"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#07101F]/70 px-5 py-2.5">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050B14] border border-white/8">
            <button
              type="button"
              onClick={() => setActiveTab('output')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTab === 'output'
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CTRL Output &amp; Inspection</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('frame')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTab === 'frame'
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Embedded View</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mind')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTab === 'mind'
                  ? 'bg-[#7B61FF]/20 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Brain className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CTRL Mind Guide</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void runProbe()}
            disabled={probe.loading || !safeUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:border-[#00E5FF]/40 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${probe.loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Output</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!safeUrl && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Blocked non-HTTP/HTTPS URL for safety.</span>
            </div>
          )}

          {activeTab === 'output' && (
            <div className="space-y-4">
              {target.description && (
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4">
                  <p className="text-xs font-mono text-slate-400 mb-1">
                    Overview
                  </p>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {target.description}
                  </p>
                </div>
              )}

              {/* URL Threat Inspection */}
              {safetyAudit && (
                <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      Security &amp; URL Inspection
                    </span>
                    <span className="font-mono text-slate-400">
                      {safetyAudit.protocol} · {safetyAudit.hostname}
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {safetyAudit.signals.map((sig: string, i: number) => (
                      <li key={i}>• {sig}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Live Server Probe Output */}
              <div className="rounded-xl border border-[#00E5FF]/20 bg-[#07101F] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-white">
                    Live Endpoint Output (Inside CTRL)
                  </span>
                  {probe.status !== undefined && (
                    <span className="font-mono text-emerald-400 tabular-nums">
                      HTTP {probe.status} · {probe.latencyMs}ms
                    </span>
                  )}
                </div>

                {probe.loading ? (
                  <p className="text-xs text-slate-400">
                    Inspecting endpoint response...
                  </p>
                ) : probe.error ? (
                  <p className="text-xs text-amber-300">{probe.error}</p>
                ) : (
                  <div className="space-y-2">
                    {probe.pageTitle && (
                      <p className="text-xs text-[#00E5FF]">
                        Title: <span className="text-white">{probe.pageTitle}</span>
                      </p>
                    )}
                    {probe.contentType && (
                      <p className="text-[11px] font-mono text-slate-400">
                        Content-Type: {probe.contentType}
                      </p>
                    )}
                    {probe.preview && (
                      <pre className="rounded-lg bg-[#050B14] border border-white/8 p-3 text-xs font-mono text-slate-300 overflow-x-auto max-h-56 whitespace-pre-wrap break-words">
                        {probe.preview}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'frame' && safeUrl && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Rendering inside CTRL. Note: some external websites restrict
                embedding inside frames via their own server headers — if a page
                appears blank below, use the{' '}
                <button
                  type="button"
                  onClick={() => setActiveTab('output')}
                  className="text-[#00E5FF] underline cursor-pointer"
                >
                  CTRL Output &amp; Inspection
                </button>{' '}
                tab to read its live output right inside CTRL.
              </p>
              <div className="rounded-xl border border-white/10 bg-[#050B14] overflow-hidden h-[460px]">
                <iframe
                  title={target.title}
                  src={safeUrl}
                  sandbox="allow-scripts allow-same-origin allow-forms"
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            </div>
          )}

          {activeTab === 'mind' && mindBrief && (
            <div className="rounded-xl border border-[#7B61FF]/30 bg-[#07101F] p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono text-[#00E5FF]">
                <Brain className="h-4 w-4" aria-hidden="true" />
                <span>CTRL Mind Conceptual Brief</span>
              </div>
              <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                {mindBrief.replyText}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
