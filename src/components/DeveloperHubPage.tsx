import React, { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  Plus,
  Trash2,
  Play,
  RefreshCw,
  Server,
  Globe,
} from 'lucide-react';
import { apiFetch, readApiJson } from '../utils/api';
import type { ConnectorKind, SystemConnector } from '../types';

interface SystemCapabilities {
  nodeVersion: string;
  platform: string;
  arch: string;
  uptimeSec: number;
  totalMemMB: number;
  freeMemMB: number;
  activeInvites: number;
  enrolledDevices: number;
  onlineDevices: number;
}

interface DeveloperHubPageProps {
  connectors: SystemConnector[];
  onAddConnector: (
    data: Omit<SystemConnector, 'id' | 'createdAt'>
  ) => void;
  onDeleteConnector: (id: string) => void;
  onUpdateConnectorResult: (
    id: string,
    status: number,
    latencyMs: number
  ) => void;
  getUserToken: () => Promise<string | null>;
  onAuditEvent?: (action: string, detail: string) => void;
}

const CONNECTOR_KINDS: ConnectorKind[] = [
  'REST API',
  'Webhook',
  'Local AI',
  'Cloud Service',
];

export const DeveloperHubPage: React.FC<DeveloperHubPageProps> = ({
  connectors,
  onAddConnector,
  onDeleteConnector,
  onUpdateConnectorResult,
  getUserToken,
  onAuditEvent,
}) => {
  const [caps, setCaps] = useState<SystemCapabilities | null>(null);
  const [capsLoading, setCapsLoading] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ConnectorKind>('REST API');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [method, setMethod] = useState<'GET' | 'POST'>('GET');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; summary: string; preview?: string }>
  >({});

  const loadCapabilities = useCallback(async () => {
    setCapsLoading(true);
    try {
      const res = await apiFetch('/api/system/capabilities');
      const data = await readApiJson<SystemCapabilities>(res);
      if (res.ok && data.ok) {
        setCaps(data);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setCapsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCapabilities();
  }, [loadCapabilities]);

  const handleSaveConnector = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUrl = endpointUrl.trim();
    if (!cleanName || !cleanUrl) {
      setFormError('Enter both a connector name and endpoint URL.');
      return;
    }
    if (!/^https?:\/\//i.test(cleanUrl)) {
      setFormError('Endpoint URL must start with https:// or http://127.0.0.1.');
      return;
    }

    onAddConnector({
      name: cleanName,
      kind,
      endpointUrl: cleanUrl,
      method,
      description: description.trim() || `${kind} integration`,
    });

    setName('');
    setKind('REST API');
    setEndpointUrl('');
    setMethod('GET');
    setDescription('');
    setFormError('');
    setShowForm(false);
  };

  const handleTestConnector = async (conn: SystemConnector) => {
    setTestingId(conn.id);
    try {
      const parsed = new URL(conn.endpointUrl);
      const isLocal =
        parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';

      if (isLocal) {
        const start = performance.now();
        const res = await fetch(conn.endpointUrl, { method: conn.method });
        const latencyMs = Math.round(performance.now() - start);
        const text = await res.text();
        onUpdateConnectorResult(conn.id, res.status, latencyMs);
        setTestResults((prev) => ({
          ...prev,
          [conn.id]: {
            ok: res.ok,
            summary: `Browser local probe HTTP ${res.status} (${latencyMs}ms)`,
            preview: text.slice(0, 400),
          },
        }));
        onAuditEvent?.(
          `Tested local connector: ${conn.name}`,
          `HTTP ${res.status} (${latencyMs}ms)`
        );
      } else {
        const token = await getUserToken();
        if (!token) {
          setTestResults((prev) => ({
            ...prev,
            [conn.id]: {
              ok: false,
              summary:
                'Sign in with Google from the Top Bar to probe external HTTPS endpoints via CTRL server.',
            },
          }));
          setTestingId(null);
          return;
        }

        const res = await apiFetch('/api/connectors/probe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            url: conn.endpointUrl,
            method: conn.method,
          }),
        });
        const data = await readApiJson<{
          status?: number;
          latencyMs?: number;
          preview?: string;
        }>(res);

        if (!res.ok && data.error) {
          setTestResults((prev) => ({
            ...prev,
            [conn.id]: { ok: false, summary: data.error || 'Probe failed' },
          }));
        } else {
          const status = data.status || res.status;
          const latencyMs = data.latencyMs || 0;
          onUpdateConnectorResult(conn.id, status, latencyMs);
          setTestResults((prev) => ({
            ...prev,
            [conn.id]: {
              ok: Boolean(data.ok),
              summary: `Server HTTPS probe HTTP ${status} (${latencyMs}ms)`,
              preview: data.preview?.slice(0, 400),
            },
          }));
          onAuditEvent?.(
            `Tested HTTPS connector: ${conn.name}`,
            `HTTP ${status} (${latencyMs}ms)`
          );
        }
      }
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [conn.id]: {
          ok: false,
          summary: 'Endpoint unreachable or invalid URL.',
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Developer Ecosystem &amp; APIs
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect live CTRL backend capabilities, register REST/webhook
            connectors, and test public HTTPS or local endpoints.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showForm ? 'Close Form' : 'Add API Connector'}</span>
        </button>
      </div>

      {/* Live Server Capabilities */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                CTRL Backend Runtime Capabilities
              </h2>
              <p className="text-xs text-slate-400">
                Live telemetry from Node.js orchestration runtime
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadCapabilities}
            disabled={capsLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${capsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>

        {caps ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-white/8 pt-4 text-xs">
            <div>
              <span className="text-slate-400">Runtime</span>
              <p className="mt-1 font-mono text-white">
                Node {caps.nodeVersion} ({caps.platform}/{caps.arch})
              </p>
            </div>
            <div>
              <span className="text-slate-400">Server Uptime</span>
              <p className="mt-1 font-mono text-[#00E5FF] tabular-nums">
                {caps.uptimeSec}s
              </p>
            </div>
            <div>
              <span className="text-slate-400">Host Memory Free</span>
              <p className="mt-1 font-mono text-white tabular-nums">
                {caps.freeMemMB} / {caps.totalMemMB} MB
              </p>
            </div>
            <div>
              <span className="text-slate-400">Fleet &amp; Invites</span>
              <p className="mt-1 font-mono text-emerald-400 tabular-nums">
                {caps.onlineDevices}/{caps.enrolledDevices} online ·{' '}
                {caps.activeInvites} invites
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Loading runtime status...</p>
        )}
      </section>

      {/* Add Connector Form */}
      {showForm && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25 space-y-4">
          <h2 className="text-lg font-semibold text-white">
            Register API or Webhook Connector
          </h2>

          <form onSubmit={handleSaveConnector} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="conn-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Connector Name
                </label>
                <input
                  id="conn-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="e.g. GitHub API, Local Ollama..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="conn-kind"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Type
                </label>
                <select
                  id="conn-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as ConnectorKind)}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  {CONNECTOR_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="conn-method"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  HTTP Method
                </label>
                <select
                  id="conn-method"
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as 'GET' | 'POST')
                  }
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="conn-desc"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Purpose
                </label>
                <input
                  id="conn-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Health check or automation hook"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="conn-url"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Endpoint URL (https:// for public APIs, or http://127.0.0.1 for local runtimes)
              </label>
              <input
                id="conn-url"
                type="url"
                value={endpointUrl}
                onChange={(e) => {
                  setEndpointUrl(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="https://api.github.com/zen or http://127.0.0.1:11434/api/tags"
                className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm font-mono text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />
            </div>

            {formError && (
              <p className="text-xs text-rose-400" role="alert">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Save Connector
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Registered Connectors List */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Globe className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">
            Configured API &amp; Webhook Connectors ({connectors.length})
          </h2>
        </div>

        {connectors.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 border-t border-white/8">
            No custom API connectors added yet. Click &ldquo;Add API Connector&rdquo;
            above to test public HTTPS endpoints (e.g. GitHub API, webhooks) or
            local endpoints (e.g. Ollama).
          </p>
        ) : (
          <ul className="divide-y divide-white/8 border-t border-white/8">
            {connectors.map((conn) => {
              const res = testResults[conn.id];
              const isTesting = testingId === conn.id;

              return (
                <li key={conn.id} className="py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {conn.name}{' '}
                        <span className="font-mono text-xs text-[#7B61FF] ml-2">
                          {conn.method} · {conn.kind}
                        </span>
                      </p>
                      <p className="text-xs font-mono text-slate-400 truncate mt-0.5">
                        {conn.endpointUrl}
                      </p>
                      {conn.lastCheckedAt && (
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                          Last status: HTTP {conn.lastStatus} ·{' '}
                          {conn.lastLatencyMs}ms
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isTesting}
                        onClick={() => handleTestConnector(conn)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3.5 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isTesting ? 'Probing...' : 'Test Connection'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteConnector(conn.id)}
                        aria-label={`Delete connector ${conn.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {res && (
                    <div className="rounded-xl border border-white/10 bg-[#07101F] p-3 text-xs space-y-1.5">
                      <p
                        className={
                          res.ok ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        {res.summary}
                      </p>
                      {res.preview && (
                        <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-all">
                          {res.preview}
                        </pre>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* CTRL Built-in API Reference */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Code2 className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">
            CTRL Platform API Reference
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-t border-white/8">
            <thead>
              <tr className="text-slate-400 border-b border-white/8">
                <th className="py-2.5 pr-4 font-medium">Endpoint</th>
                <th className="py-2.5 pr-4 font-medium">Auth</th>
                <th className="py-2.5 font-medium">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-slate-300">
              <tr>
                <td className="py-2.5 pr-4 font-mono text-[#00E5FF]">
                  GET /api/system/capabilities
                </td>
                <td className="py-2.5 pr-4">Public</td>
                <td className="py-2.5">
                  Node.js runtime, host memory, active invites &amp; device count
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-[#00E5FF]">
                  POST /api/connectors/probe
                </td>
                <td className="py-2.5 pr-4">Firebase Bearer</td>
                <td className="py-2.5">
                  SSRF-hardened HTTPS endpoint latency &amp; payload test
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-[#00E5FF]">
                  POST /api/device/heartbeat
                </td>
                <td className="py-2.5 pr-4">Device Token</td>
                <td className="py-2.5">
                  Enrolled device check-in &amp; queued command delivery
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
