import React, { useState, useMemo, useRef } from 'react';
import {
  Activity,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  RefreshCw,
  Monitor,
  Smartphone,
  Laptop,
  Server,
  BarChart3,
  Download,
  Upload,
} from 'lucide-react';
import type {
  AuditLogEntry,
  AuditPillar,
  ManagedDevice,
  ProjectStatus,
} from '../types';
import type { WorkspaceAnalytics } from '../utils/dataIntel';

interface MonitoringPageProps {
  devices: ManagedDevice[];
  logs: AuditLogEntry[];
  analytics: WorkspaceAnalytics;
  onClearLogs: () => void;
  onLogPingResult: (deviceName: string, ok: boolean, detail: string) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
}

const PILLARS: ('All' | AuditPillar)[] = [
  'All',
  'Intelligence',
  'Core',
  'Automation',
  'Security',
  'Monitoring',
];

const PROJECT_STATUSES: ProjectStatus[] = [
  'Planning',
  'Active',
  'Review',
  'Completed',
];

const AUDIT_PILLARS: AuditPillar[] = [
  'Intelligence',
  'Core',
  'Automation',
  'Security',
  'Monitoring',
];

export const MonitoringPage: React.FC<MonitoringPageProps> = ({
  devices,
  logs,
  analytics,
  onClearLogs,
  onLogPingResult,
  onExportBackup,
  onImportBackup,
}) => {
  const [pillarFilter, setPillarFilter] = useState<'All' | AuditPillar>('All');
  const [checkingAll, setCheckingAll] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [deviceStatuses, setDeviceStatuses] = useState<
    Record<
      string,
      { state: 'online' | 'unreachable' | 'unconfigured'; note: string }
    >
  >({});

  const filteredLogs = useMemo(
    () =>
      logs.filter(
        (entry) => pillarFilter === 'All' || entry.pillar === pillarFilter
      ),
    [logs, pillarFilter]
  );

  const maxProjectCount = Math.max(
    1,
    ...PROJECT_STATUSES.map((s) => analytics.projectStatusCounts[s])
  );
  const maxPillarCount = Math.max(
    1,
    ...AUDIT_PILLARS.map((p) => analytics.pillarCounts[p])
  );

  const runFleetHealthSweep = async () => {
    setCheckingAll(true);
    for (const device of devices) {
      if (!device.agentUrl) {
        setDeviceStatuses((prev) => ({
          ...prev,
          [device.id]: {
            state: 'unconfigured',
            note: 'No Agent URL configured (Portal only)',
          },
        }));
        continue;
      }

      const start = performance.now();
      try {
        const res = await fetch(`${device.agentUrl}/health`, {
          headers: device.authToken
            ? { Authorization: `Bearer ${device.authToken}` }
            : undefined,
        });
        const ms = Math.round(performance.now() - start);
        if (res.ok) {
          const msg = `Online (${ms}ms)`;
          setDeviceStatuses((prev) => ({
            ...prev,
            [device.id]: { state: 'online', note: msg },
          }));
          onLogPingResult(device.name, true, msg);
        } else {
          const msg = `HTTP ${res.status} (${ms}ms)`;
          setDeviceStatuses((prev) => ({
            ...prev,
            [device.id]: { state: 'unreachable', note: msg },
          }));
          onLogPingResult(device.name, false, msg);
        }
      } catch {
        const msg = 'Endpoint unreachable from browser';
        setDeviceStatuses((prev) => ({
          ...prev,
          [device.id]: { state: 'unreachable', note: msg },
        }));
        onLogPingResult(device.name, false, msg);
      }
    }
    setCheckingAll(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const res = onImportBackup(reader.result);
        setBackupNotice(res.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_monitoring_radar_1797273650386.jpg"
              alt="CTRL holographic telemetry and resilience observatory"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              CTRL Monitoring &amp; Data Intelligence
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Workspace analytics, real-time alerts, backup export/restore, and
              verified execution logs across all CTRL pillars.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#07101F] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#07101F] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#7B61FF] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-[#7B61FF]" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={runFleetHealthSweep}
            disabled={checkingAll || devices.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingAll ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {checkingAll ? 'Checking...' : 'Fleet Health Check'}
            </span>
          </button>
        </div>
      </div>

      {backupNotice && (
        <p className="text-xs font-mono text-[#00E5FF]" role="status">
          {backupNotice}
        </p>
      )}

      {/* Data Intelligence Metrics & SVG Visualizations */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">
            Data Intelligence (Collect · Analyze · Visualize)
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ctrl-glass rounded-2xl p-4">
            <p className="text-xs text-slate-400">Task Completion</p>
            <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
              {analytics.taskCompletionPct}%
            </p>
          </div>
          <div className="ctrl-glass rounded-2xl p-4">
            <p className="text-xs text-slate-400">Project Milestones</p>
            <p className="mt-2 text-2xl font-semibold text-[#00E5FF] tabular-nums">
              {analytics.milestoneCompletionPct}%
            </p>
          </div>
          <div className="ctrl-glass rounded-2xl p-4">
            <p className="text-xs text-slate-400">2FA Account Coverage</p>
            <p className="mt-2 text-2xl font-semibold text-[#7B61FF] tabular-nums">
              {analytics.twoFactorCoveragePct}%
            </p>
          </div>
          <div className="ctrl-glass rounded-2xl p-4">
            <p className="text-xs text-slate-400">Security Posture Score</p>
            <p
              className={`mt-2 text-2xl font-semibold tabular-nums ${
                analytics.securityScore >= 80
                  ? 'text-emerald-400'
                  : 'text-amber-300'
              }`}
            >
              {analytics.securityScore}/100
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Project Distribution SVG Chart */}
          <div className="ctrl-glass rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Projects by Lifecycle Stage
            </h3>
            <div className="space-y-3">
              {PROJECT_STATUSES.map((status) => {
                const count = analytics.projectStatusCounts[status];
                const pct = Math.round((count / maxProjectCount) * 100);
                return (
                  <div key={status} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{status}</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {count}
                      </span>
                    </div>
                    <svg
                      className="w-full h-2.5 rounded-full overflow-hidden bg-white/8"
                      viewBox="0 0 100 10"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="0"
                        y="0"
                        width={pct}
                        height="10"
                        rx="5"
                        fill={status === 'Completed' ? '#34d399' : '#00E5FF'}
                      />
                    </svg>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5-Pillar Activity Distribution SVG Chart */}
          <div className="ctrl-glass rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Audit Events Across 5 CTRL Pillars
            </h3>
            <div className="space-y-3">
              {AUDIT_PILLARS.map((pillar) => {
                const count = analytics.pillarCounts[pillar];
                const pct = Math.round((count / maxPillarCount) * 100);
                return (
                  <div key={pillar} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{pillar}</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {count}
                      </span>
                    </div>
                    <svg
                      className="w-full h-2.5 rounded-full overflow-hidden bg-white/8"
                      viewBox="0 0 100 10"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="0"
                        y="0"
                        width={pct}
                        height="10"
                        rx="5"
                        fill="#7B61FF"
                      />
                    </svg>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Active System Alerts */}
      {analytics.alerts.length > 0 && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-3 border border-amber-500/25">
          <div className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">
              Active System Alerts ({analytics.alerts.length})
            </h2>
          </div>
          <ul className="divide-y divide-white/8 border-t border-white/8">
            {analytics.alerts.map((al) => (
              <li
                key={al.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-slate-200">
                  <span className="font-mono text-[#00E5FF] mr-2">
                    [{al.source}]
                  </span>
                  {al.message}
                </span>
                <span
                  className={
                    al.level === 'Warning'
                      ? 'font-mono text-amber-300'
                      : 'font-mono text-slate-400'
                  }
                >
                  {al.level}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Connected Systems Health Overview */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            System &amp; Fleet Health
          </h2>
          <span className="text-xs font-mono text-emerald-400">
            Local Browser Client: {navigator.onLine ? 'Online' : 'Offline'}
          </span>
        </div>

        {devices.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 border-t border-white/8">
            No remote systems registered yet. Add devices under Core Systems to
            monitor live agent health checks here.
          </p>
        ) : (
          <div className="divide-y divide-white/8 border-t border-white/8">
            {devices.map((dev) => {
              const st = deviceStatuses[dev.id];
              const Icon =
                dev.kind === 'Mobile'
                  ? Smartphone
                  : dev.kind === 'Laptop'
                    ? Laptop
                    : dev.kind === 'Server'
                      ? Server
                      : Monitor;
              return (
                <div
                  key={dev.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className="h-4 w-4 shrink-0 text-[#00E5FF]"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-white truncate">
                      {dev.name}
                    </span>
                    <span className="text-xs text-slate-400">
                      {dev.kind} · {dev.os}
                    </span>
                  </div>

                  <span
                    className={`text-xs font-mono ${
                      st?.state === 'online'
                        ? 'text-emerald-400'
                        : st?.state === 'unreachable'
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }`}
                  >
                    {st
                      ? st.note
                      : dev.agentUrl
                        ? 'Ready for health check'
                        : 'Portal link only'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Activity & Audit Log */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white">
              Verified Activity &amp; Audit Log
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8"
              role="group"
              aria-label="Filter logs by pillar"
            >
              {PILLARS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPillarFilter(p)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    pillarFilter === p
                      ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {logs.length > 0 && (
              <button
                type="button"
                onClick={onClearLogs}
                aria-label="Clear audit logs"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-400 hover:border-rose-500/40 hover:text-rose-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="ctrl-glass rounded-2xl overflow-hidden">
          {filteredLogs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-300">
                No audit events recorded yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Actions across Command Center, Systems, Automation, and Security
                are logged here automatically.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/8">
              {filteredLogs.map((entry) => (
                <li
                  key={entry.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {entry.status === 'Verified' ? (
                      <ShieldCheck
                        className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-amber-400 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm text-white break-words">
                        <span className="font-mono text-xs text-[#00E5FF] mr-2">
                          {entry.pillar}
                        </span>
                        {entry.action}
                      </p>
                      <p className="text-xs text-slate-400 break-words mt-0.5">
                        {entry.detail}
                      </p>
                    </div>
                  </div>

                  <time className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
