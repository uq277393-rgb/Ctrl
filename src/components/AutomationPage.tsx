import React, { useState, useEffect, useCallback } from 'react';
import {
  Play,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Workflow,
  X,
  Clock,
  Pause,
  Server,
  Webhook,
  Copy,
  Check,
  KeyRound,
  Zap,
} from 'lucide-react';
import type {
  AutomationWorkflow,
  WorkflowStep,
  WorkflowActionType,
  WorkflowTrigger,
  ManagedDevice,
  BackgroundScheduleActionType,
  ServerBackgroundSchedule,
  WebhookTriggerActionType,
  WebhookTriggerItem,
} from '../types';

interface AutomationPageProps {
  workflows: AutomationWorkflow[];
  devices: ManagedDevice[];
  sessionKey: string;
  operatorName: string;
  getUserToken: () => Promise<string | null>;
  scheduleRefreshNonce?: number;
  onAddWorkflow: (
    name: string,
    description: string,
    steps: WorkflowStep[],
    trigger?: WorkflowTrigger,
    intervalMinutes?: number
  ) => void;
  onDeleteWorkflow: (id: string) => void;
  onExecuteWorkflow: (
    workflow: AutomationWorkflow
  ) => Promise<{ stepLabel: string; ok: boolean; detail: string }[]>;
}

const ACTION_LABELS: Record<WorkflowActionType, string> = {
  'create-task': 'Create Task in Command Center',
  'create-note': 'Save Quick Note',
  'copy-text': 'Push Command / Text to Clipboard',
  'trigger-notification': 'Send Desktop Notification',
  'open-url': 'Open Authorized Web Connector',
  'http-webhook': 'Send HTTPS GET/POST Probe',
  'ping-device': 'Ping Connected Device Agent',
};

const BG_ACTION_LABELS: Record<BackgroundScheduleActionType, string> = {
  'http-webhook': '24/7 HTTPS Endpoint Health Probe',
  'create-task': 'Auto-Queue Task on Sync',
  'create-note': 'Auto-Record Workspace Note',
  'ctrl-alert': 'Send Real-Time CTRL Alert',
};

const WEBHOOK_ACTION_LABELS: Record<WebhookTriggerActionType, string> = {
  'ctrl-alert': 'Send Real-Time CTRL Alert',
  'create-task': 'Auto-Create Task in Command Center',
  'create-note': 'Save Event Payload as Quick Note',
};

function makeStepId(): string {
  return `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const AutomationPage: React.FC<AutomationPageProps> = ({
  workflows,
  devices,
  sessionKey,
  operatorName,
  getUserToken,
  scheduleRefreshNonce = 0,
  onAddWorkflow,
  onDeleteWorkflow,
  onExecuteWorkflow,
}) => {
  const [showBuilder, setShowBuilder] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [trigger, setTrigger] = useState<WorkflowTrigger>('manual');
  const [intervalMinutes, setIntervalMinutes] = useState<number>(15);
  const [steps, setSteps] = useState<WorkflowStep[]>([
    {
      id: makeStepId(),
      label: 'Create daily audit task',
      actionType: 'create-task',
      target: 'Review connected system logs and security status',
    },
  ]);
  const [formError, setFormError] = useState('');

  const [runningId, setRunningId] = useState<string | null>(null);
  const [runReports, setRunReports] = useState<
    Record<string, { stepLabel: string; ok: boolean; detail: string }[]>
  >({});

  // Server-Side 24/7 Background Schedules state
  const [bgSchedules, setBgSchedules] = useState<ServerBackgroundSchedule[]>(
    []
  );
  const [showBgBuilder, setShowBgBuilder] = useState(false);
  const [bgName, setBgName] = useState('');
  const [bgAction, setBgAction] =
    useState<BackgroundScheduleActionType>('http-webhook');
  const [bgTarget, setBgTarget] = useState('');
  const [bgInterval, setBgInterval] = useState(15);
  const [bgError, setBgError] = useState('');
  const [bgBusyId, setBgBusyId] = useState<string | null>(null);

  // Incoming Webhook Trigger Gateway state
  const [hooks, setHooks] = useState<WebhookTriggerItem[]>([]);
  const [showHookBuilder, setShowHookBuilder] = useState(false);
  const [hookName, setHookName] = useState('');
  const [hookAction, setHookAction] =
    useState<WebhookTriggerActionType>('ctrl-alert');
  const [hookError, setHookError] = useState('');
  const [hookBusyId, setHookBusyId] = useState<string | null>(null);
  const [revealedHookSecret, setRevealedHookSecret] = useState<{
    hookId: string;
    name: string;
    secret: string;
  } | null>(null);
  const [copiedHookId, setCopiedHookId] = useState<string | null>(null);

  const buildCallerHeaders = useCallback(async () => {
    const token = await getUserToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-CTRL-Session': sessionKey,
      'X-CTRL-Name': operatorName || 'Operator',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [getUserToken, sessionKey, operatorName]);

  const loadBgSchedules = useCallback(async () => {
    try {
      const headers = await buildCallerHeaders();
      const [schedRes, hookRes] = await Promise.all([
        fetch('/api/automation/schedules', { headers }),
        fetch('/api/automation/hooks', { headers }),
      ]);
      if (schedRes.ok) {
        const data = (await schedRes.json()) as {
          ok?: boolean;
          schedules?: ServerBackgroundSchedule[];
        };
        if (data.ok && Array.isArray(data.schedules)) {
          setBgSchedules(data.schedules);
        }
      }
      if (hookRes.ok) {
        const hookData = (await hookRes.json()) as {
          ok?: boolean;
          hooks?: WebhookTriggerItem[];
        };
        if (hookData.ok && Array.isArray(hookData.hooks)) {
          setHooks(hookData.hooks);
        }
      }
    } catch {
      // Offline mode keeps browser workflows available
    }
  }, [buildCallerHeaders]);

  useEffect(() => {
    void loadBgSchedules();
  }, [loadBgSchedules, scheduleRefreshNonce]);

  const addDraftStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        id: makeStepId(),
        label: '',
        actionType: 'open-url',
        target: '',
      },
    ]);
  };

  const updateDraftStep = (
    id: string,
    patch: Partial<Omit<WorkflowStep, 'id'>>
  ) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const removeDraftStep = (id: string) => {
    if (steps.length <= 1) return;
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Enter a workflow name.');
      return;
    }
    const validSteps = steps.filter(
      (s) => s.label.trim() && s.target.trim()
    );
    if (validSteps.length === 0) {
      setFormError('Add at least one complete step with a label and target.');
      return;
    }
    onAddWorkflow(
      name.trim(),
      description.trim() || 'Multi-step authorized CTRL coordination flow.',
      validSteps.map((s) => ({
        ...s,
        label: s.label.trim(),
        target: s.target.trim(),
      })),
      trigger,
      trigger === 'interval' ? intervalMinutes : undefined
    );
    setName('');
    setDescription('');
    setTrigger('manual');
    setIntervalMinutes(15);
    setSteps([
      {
        id: makeStepId(),
        label: '',
        actionType: 'create-task',
        target: '',
      },
    ]);
    setFormError('');
    setShowBuilder(false);
  };

  const handleCreateBgSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bgName.trim() || !bgTarget.trim()) {
      setBgError('Enter both a schedule name and a target URL or payload.');
      return;
    }
    setBgError('');
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch('/api/automation/schedules', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: bgName.trim(),
          actionType: bgAction,
          target: bgTarget.trim(),
          intervalMinutes: bgInterval,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        schedule?: ServerBackgroundSchedule;
      };
      if (!res.ok || !data.ok || !data.schedule) {
        setBgError(data.error || 'Unable to save background schedule.');
        return;
      }
      setBgSchedules((prev) => [data.schedule!, ...prev]);
      setBgName('');
      setBgTarget('');
      setBgInterval(15);
      setShowBgBuilder(false);
    } catch {
      setBgError('Network error while saving background schedule.');
    }
  };

  const handleToggleBgSchedule = async (id: string) => {
    setBgBusyId(id);
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch(
        `/api/automation/schedules/${encodeURIComponent(id)}/toggle`,
        { method: 'POST', headers }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        schedule?: ServerBackgroundSchedule;
      };
      if (res.ok && data.ok && data.schedule) {
        setBgSchedules((prev) =>
          prev.map((s) => (s.id === id ? data.schedule! : s))
        );
      }
    } finally {
      setBgBusyId(null);
    }
  };

  const handleRunBgNow = async (id: string) => {
    setBgBusyId(id);
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch(
        `/api/automation/schedules/${encodeURIComponent(id)}/run`,
        { method: 'POST', headers }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        schedule?: ServerBackgroundSchedule;
      };
      if (res.ok && data.ok && data.schedule) {
        setBgSchedules((prev) =>
          prev.map((s) => (s.id === id ? data.schedule! : s))
        );
      }
    } finally {
      setBgBusyId(null);
    }
  };

  const handleDeleteBgSchedule = async (id: string) => {
    setBgSchedules((prev) => prev.filter((s) => s.id !== id));
    try {
      const headers = await buildCallerHeaders();
      await fetch(`/api/automation/schedules/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
    } catch {
      // Ignore
    }
  };

  // --- INCOMING WEBHOOK HANDLERS ---
  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hookName.trim()) {
      setHookError('Enter a name for this incoming webhook trigger.');
      return;
    }
    setHookError('');
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch('/api/automation/hooks', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: hookName.trim(),
          actionType: hookAction,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        hook?: WebhookTriggerItem;
        secret?: string;
      };
      if (!res.ok || !data.ok || !data.hook) {
        setHookError(data.error || 'Unable to create webhook endpoint.');
        return;
      }
      setHooks((prev) => [data.hook!, ...prev]);
      if (data.secret) {
        setRevealedHookSecret({
          hookId: data.hook.id,
          name: data.hook.name,
          secret: data.secret,
        });
      }
      setHookName('');
      setShowHookBuilder(false);
    } catch {
      setHookError('Network error while creating webhook endpoint.');
    }
  };

  const handleTestWebhook = async (id: string) => {
    setHookBusyId(id);
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch(
        `/api/automation/hooks/${encodeURIComponent(id)}/test`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        hook?: WebhookTriggerItem;
      };
      if (res.ok && data.ok && data.hook) {
        setHooks((prev) => prev.map((h) => (h.id === id ? data.hook! : h)));
      }
    } finally {
      setHookBusyId(null);
    }
  };

  const handleRotateWebhookSecret = async (hook: WebhookTriggerItem) => {
    setHookBusyId(hook.id);
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch(
        `/api/automation/hooks/${encodeURIComponent(hook.id)}/rotate`,
        { method: 'POST', headers }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        hook?: WebhookTriggerItem;
        secret?: string;
      };
      if (res.ok && data.ok && data.hook) {
        setHooks((prev) => prev.map((h) => (h.id === hook.id ? data.hook! : h)));
        if (data.secret) {
          setRevealedHookSecret({
            hookId: hook.id,
            name: hook.name,
            secret: data.secret,
          });
        }
      }
    } finally {
      setHookBusyId(null);
    }
  };

  const handleToggleWebhook = async (id: string) => {
    setHookBusyId(id);
    try {
      const headers = await buildCallerHeaders();
      const res = await fetch(
        `/api/automation/hooks/${encodeURIComponent(id)}/toggle`,
        { method: 'POST', headers }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        hook?: WebhookTriggerItem;
      };
      if (res.ok && data.ok && data.hook) {
        setHooks((prev) => prev.map((h) => (h.id === id ? data.hook! : h)));
      }
    } finally {
      setHookBusyId(null);
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    setHooks((prev) => prev.filter((h) => h.id !== id));
    if (revealedHookSecret?.hookId === id) {
      setRevealedHookSecret(null);
    }
    try {
      const headers = await buildCallerHeaders();
      await fetch(`/api/automation/hooks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
    } catch {
      // Ignore
    }
  };

  const handleCopyCurlSnippet = async (hookId: string, secret: string) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://ctrl.app';
    const cmd = `curl -X POST "${origin}/api/hooks/${hookId}" -H "Content-Type: application/json" -H "X-CTRL-Hook-Secret: ${secret}" -d '{"message":"Deploy finished successfully"}'`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedHookId(hookId);
      window.setTimeout(() => setCopiedHookId(null), 1800);
    } catch {
      // Clipboard fallback
    }
  };

  const handleRun = async (wf: AutomationWorkflow) => {
    setRunningId(wf.id);
    const results = await onExecuteWorkflow(wf);
    setRunReports((prev) => ({ ...prev, [wf.id]: results }));
    setRunningId(null);
  };

  const loadStarterWorkflows = () => {
    onAddWorkflow(
      'Morning System & Security Check',
      'Prepares daily security review task, copies Nmap baseline command, and opens VirusTotal.',
      [
        {
          id: makeStepId(),
          label: 'Schedule security review task',
          actionType: 'create-task',
          target: 'Verify device health & review Vault alerts',
        },
        {
          id: makeStepId(),
          label: 'Copy listening-ports check command',
          actionType: 'copy-text',
          target: 'ss -tulnp',
        },
        {
          id: makeStepId(),
          label: 'Launch VirusTotal threat lookup',
          actionType: 'open-url',
          target: 'https://www.virustotal.com',
        },
      ],
      'manual'
    );
    onAddWorkflow(
      'Remote Desktop Quick Launch',
      'Opens Chrome Remote Desktop and Tailscale network dashboard together.',
      [
        {
          id: makeStepId(),
          label: 'Open Tailscale Machines',
          actionType: 'open-url',
          target: 'https://login.tailscale.com/admin/machines',
        },
        {
          id: makeStepId(),
          label: 'Open Chrome Remote Desktop',
          actionType: 'open-url',
          target: 'https://remotedesktop.google.com/access',
        },
      ],
      'manual'
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_webhook_automation_1797187966289.jpg"
              alt="CTRL 24/7 automation and webhook trigger pipelines"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              CTRL Automation
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Coordinate 24/7 server-side schedules, incoming webhooks from external
              apps/sensors, and multi-step workflows.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowHookBuilder((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#7B61FF]/40 bg-[#7B61FF]/15 px-4 py-2.5 text-sm font-medium text-indigo-200 hover:bg-[#7B61FF]/25 cursor-pointer whitespace-nowrap"
          >
            <Webhook className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
            <span>
              {showHookBuilder ? 'Close Webhook' : 'New Webhook'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowBgBuilder((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-4 py-2.5 text-sm font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer whitespace-nowrap"
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>
              {showBgBuilder ? 'Close 24/7 Task' : 'New 24/7 Schedule'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            {showBuilder ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close Builder</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Workflow</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Incoming Webhook Builder */}
      {showHookBuilder && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#7B61FF]/35 space-y-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white">
              New Incoming Webhook Receiver
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Let external services (GitHub, Home Assistant, Raspberry Pi, scripts,
            or CI pipelines) push live signals straight into CTRL via HTTPS POST.
          </p>

          <form onSubmit={handleCreateWebhook} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="hook-name"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Trigger Name
                </label>
                <input
                  id="hook-name"
                  type="text"
                  value={hookName}
                  onChange={(e) => {
                    setHookName(e.target.value);
                    if (hookError) setHookError('');
                  }}
                  placeholder="e.g. GitHub Deploy Alert or Lab Motion Sensor"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="hook-action"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  CTRL Action on Trigger
                </label>
                <select
                  id="hook-action"
                  value={hookAction}
                  onChange={(e) =>
                    setHookAction(e.target.value as WebhookTriggerActionType)
                  }
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  {(
                    Object.keys(
                      WEBHOOK_ACTION_LABELS
                    ) as WebhookTriggerActionType[]
                  ).map((k) => (
                    <option key={k} value={k}>
                      {WEBHOOK_ACTION_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {hookError && (
              <p className="text-xs text-rose-400" role="alert">
                {hookError}
              </p>
            )}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowHookBuilder(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
              >
                Generate Webhook Endpoint
              </button>
            </div>
          </form>
        </section>
      )}

      {/* One-time Revealed Webhook Secret */}
      {revealedHookSecret && (
        <section
          aria-label="Webhook secret created"
          className="ctrl-glass rounded-2xl p-5 border border-emerald-500/35 bg-emerald-500/5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>
                  Webhook Secret Ready — {revealedHookSecret.name}
                </span>
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                Copy this command or secret now. For security, the raw secret is
                hashed on the server and will not be shown again unless rotated.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRevealedHookSecret(null)}
              aria-label="Dismiss secret banner"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-xl bg-[#050B14] border border-white/10 p-3 font-mono text-xs text-cyan-200 break-all space-y-1">
            <div>
              URL: {typeof window !== 'undefined' ? window.location.origin : ''}/api/hooks/
              {revealedHookSecret.hookId}
            </div>
            <div>Header: X-CTRL-Hook-Secret: {revealedHookSecret.secret}</div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void handleCopyCurlSnippet(
                  revealedHookSecret.hookId,
                  revealedHookSecret.secret
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] cursor-pointer"
            >
              {copiedHookId === revealedHookSecret.hookId ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {copiedHookId === revealedHookSecret.hookId
                  ? 'cURL Copied'
                  : 'Copy cURL Command'}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* 24/7 Background Schedule Builder */}
      {showBgBuilder && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#7B61FF]/35 space-y-4">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white">
              New 24/7 Background Server Schedule
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Executes automatically on the CTRL backend server on your chosen
            interval even when your browser tab is closed.
          </p>

          <form onSubmit={handleCreateBgSchedule} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label
                  htmlFor="bg-name"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Schedule Name
                </label>
                <input
                  id="bg-name"
                  type="text"
                  value={bgName}
                  onChange={(e) => {
                    setBgName(e.target.value);
                    if (bgError) setBgError('');
                  }}
                  placeholder="e.g. API Uptime Monitor"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="bg-action"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Background Action
                </label>
                <select
                  id="bg-action"
                  value={bgAction}
                  onChange={(e) =>
                    setBgAction(e.target.value as BackgroundScheduleActionType)
                  }
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  {(
                    Object.keys(
                      BG_ACTION_LABELS
                    ) as BackgroundScheduleActionType[]
                  ).map((k) => (
                    <option key={k} value={k}>
                      {BG_ACTION_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="bg-target"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  {bgAction === 'http-webhook'
                    ? 'HTTPS Endpoint URL'
                    : 'Task / Note / Alert Text'}
                </label>
                <input
                  id="bg-target"
                  type="text"
                  value={bgTarget}
                  onChange={(e) => {
                    setBgTarget(e.target.value);
                    if (bgError) setBgError('');
                  }}
                  placeholder={
                    bgAction === 'http-webhook'
                      ? 'https://api.example.com/health'
                      : 'Check deployment metrics'
                  }
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="bg-interval"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Run Interval
                </label>
                <select
                  id="bg-interval"
                  value={bgInterval}
                  onChange={(e) => setBgInterval(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  <option value={1}>Every 1 min</option>
                  <option value={5}>Every 5 min</option>
                  <option value={15}>Every 15 min</option>
                  <option value={30}>Every 30 min</option>
                  <option value={60}>Every 60 min</option>
                  <option value={360}>Every 6 hours</option>
                </select>
              </div>
            </div>

            {bgError && (
              <p className="text-xs text-rose-400" role="alert">
                {bgError}
              </p>
            )}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowBgBuilder(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
              >
                Activate 24/7 Schedule
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Active Server Background Schedules */}
      {bgSchedules.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Server className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
              <span>24/7 Background Schedules ({bgSchedules.length})</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {bgSchedules.map((sched) => (
              <article
                key={sched.id}
                className="ctrl-glass rounded-2xl p-5 space-y-3 border border-white/10"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-mono ${
                          sched.enabled ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {sched.enabled ? 'ACTIVE' : 'PAUSED'}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="font-mono text-[#00E5FF]">
                        Every {sched.intervalMinutes}m
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-white truncate">
                      {sched.name}
                    </h3>
                    <p className="text-xs font-mono text-slate-400 truncate mt-0.5">
                      {sched.actionType}: {sched.target}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={bgBusyId === sched.id}
                      onClick={() => void handleRunBgNow(sched.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-2.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Run Now</span>
                    </button>
                    <button
                      type="button"
                      disabled={bgBusyId === sched.id}
                      onClick={() => void handleToggleBgSchedule(sched.id)}
                      aria-label={
                        sched.enabled ? 'Pause schedule' : 'Resume schedule'
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-[#00E5FF]/40 cursor-pointer"
                    >
                      {sched.enabled ? (
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBgSchedule(sched.id)}
                      aria-label={`Delete schedule ${sched.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-white/8 pt-2.5 tabular-nums">
                  <span>
                    Last run:{' '}
                    {sched.lastRunAt
                      ? new Date(sched.lastRunAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Pending'}
                  </span>
                  <span>
                    Next run:{' '}
                    {new Date(sched.nextRunAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                {sched.runHistory.length > 0 && (
                  <ul className="space-y-1 rounded-xl border border-white/8 bg-[#050B14]/70 p-2.5 text-xs max-h-28 overflow-y-auto">
                    {sched.runHistory.slice(0, 4).map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-start justify-between gap-2 text-slate-300"
                      >
                        <span className="flex items-start gap-1.5 min-w-0">
                          {entry.ok ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{entry.detail}</span>
                        </span>
                        <time className="text-[11px] text-slate-500 tabular-nums shrink-0">
                          {new Date(entry.ranAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Active Incoming Webhook Endpoints */}
      {hooks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Webhook className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
              <span>Incoming Webhook Triggers ({hooks.length})</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {hooks.map((hook) => (
              <article
                key={hook.id}
                className="ctrl-glass rounded-2xl p-5 space-y-3 border border-white/10"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-mono ${
                          hook.enabled ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {hook.enabled ? 'LISTENING' : 'PAUSED'}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="font-mono text-[#7B61FF] tabular-nums">
                        {hook.triggerCount} hits
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-white truncate">
                      {hook.name}
                    </h3>
                    <p className="text-xs font-mono text-slate-400 truncate mt-0.5">
                      POST /api/hooks/{hook.id} · {hook.actionType}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={hookBusyId === hook.id}
                      onClick={() => void handleTestWebhook(hook.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-2.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Zap className="h-3 w-3" aria-hidden="true" />
                      <span>Test Fire</span>
                    </button>
                    <button
                      type="button"
                      disabled={hookBusyId === hook.id}
                      onClick={() => void handleRotateWebhookSecret(hook)}
                      aria-label={`Rotate secret for ${hook.name}`}
                      title="Rotate Secret"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-[#00E5FF]/40 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={hookBusyId === hook.id}
                      onClick={() => void handleToggleWebhook(hook.id)}
                      aria-label={hook.enabled ? 'Pause webhook' : 'Resume webhook'}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-[#00E5FF]/40 cursor-pointer"
                    >
                      {hook.enabled ? (
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWebhook(hook.id)}
                      aria-label={`Delete webhook ${hook.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {hook.recentEvents.length > 0 && (
                  <ul className="space-y-1 rounded-xl border border-white/8 bg-[#050B14]/70 p-2.5 text-xs max-h-28 overflow-y-auto">
                    {hook.recentEvents.slice(0, 4).map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-start justify-between gap-2 text-slate-300"
                      >
                        <span className="truncate">{ev.summary}</span>
                        <time className="text-[11px] text-slate-500 tabular-nums shrink-0">
                          {new Date(ev.receivedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Workflow Builder */}
      {showBuilder && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25 space-y-5">
          <h2 className="text-lg font-semibold text-white">
            New Automation Workflow
          </h2>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="lg:col-span-2">
                <label
                  htmlFor="wf-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Workflow Name
                </label>
                <input
                  id="wf-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="e.g. Lab Startup Sequence"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="wf-trigger"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Trigger Mode
                </label>
                <select
                  id="wf-trigger"
                  value={trigger}
                  onChange={(e) =>
                    setTrigger(e.target.value as WorkflowTrigger)
                  }
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  <option value="manual">Manual Approval</option>
                  <option value="interval">Interval Schedule</option>
                  <option value="on-login">On Session Start</option>
                </select>
              </div>

              {trigger === 'interval' ? (
                <div>
                  <label
                    htmlFor="wf-interval"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Every (Minutes)
                  </label>
                  <select
                    id="wf-interval"
                    value={intervalMinutes}
                    onChange={(e) =>
                      setIntervalMinutes(Number(e.target.value))
                    }
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                  >
                    <option value={5}>Every 5 min</option>
                    <option value={15}>Every 15 min</option>
                    <option value={30}>Every 30 min</option>
                    <option value={60}>Every 60 min</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="wf-desc"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Objective
                  </label>
                  <input
                    id="wf-desc"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What does it coordinate?"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              )}
            </div>

            {trigger === 'interval' && (
              <div>
                <label
                  htmlFor="wf-desc-interval"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Objective Description
                </label>
                <input
                  id="wf-desc-interval"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Runs automatically while CTRL tab is open..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-white/8">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">
                  Execution Steps
                </span>
                <button
                  type="button"
                  onClick={addDraftStep}
                  className="text-xs font-medium text-[#00E5FF] hover:underline cursor-pointer"
                >
                  + Add Step
                </button>
              </div>

              {steps.map((step, index) => (
                <div
                  key={step.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl border border-white/8 bg-[#07101F] p-3"
                >
                  <span className="md:col-span-1 text-xs font-mono text-slate-400 tabular-nums">
                    0{index + 1}
                  </span>

                  <input
                    type="text"
                    value={step.label}
                    onChange={(e) =>
                      updateDraftStep(step.id, { label: e.target.value })
                    }
                    placeholder="Step label..."
                    aria-label={`Step ${index + 1} label`}
                    className="md:col-span-4 rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />

                  <select
                    value={step.actionType}
                    onChange={(e) =>
                      updateDraftStep(step.id, {
                        actionType: e.target.value as WorkflowActionType,
                      })
                    }
                    aria-label={`Step ${index + 1} action type`}
                    className="md:col-span-3 rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                  >
                    {(
                      Object.keys(ACTION_LABELS) as WorkflowActionType[]
                    ).map((type) => (
                      <option key={type} value={type}>
                        {ACTION_LABELS[type]}
                      </option>
                    ))}
                  </select>

                  {step.actionType === 'ping-device' ? (
                    <select
                      value={step.target}
                      onChange={(e) =>
                        updateDraftStep(step.id, { target: e.target.value })
                      }
                      aria-label={`Step ${index + 1} device target`}
                      className="md:col-span-3 rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                    >
                      <option value="">Select registered device...</option>
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.kind})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={step.target}
                      onChange={(e) =>
                        updateDraftStep(step.id, { target: e.target.value })
                      }
                      placeholder={
                        step.actionType === 'open-url' ||
                        step.actionType === 'http-webhook'
                          ? 'https://...'
                          : step.actionType === 'copy-text'
                            ? 'Command or snippet...'
                            : step.actionType === 'trigger-notification'
                              ? 'Notification message...'
                              : step.actionType === 'create-note'
                                ? 'Quick note content...'
                                : 'Task text...'
                      }
                      aria-label={`Step ${index + 1} target`}
                      className="md:col-span-3 rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  )}

                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeDraftStep(step.id)}
                      disabled={steps.length <= 1}
                      aria-label={`Remove step ${index + 1}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {formError && (
              <p className="text-xs text-rose-400" role="alert">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Save Workflow
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Workflow List */}
      {workflows.length === 0 ? (
        <div className="ctrl-glass rounded-2xl p-12 text-center space-y-4">
          <Workflow
            className="h-8 w-8 text-[#00E5FF] mx-auto"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-medium text-slate-200">
              No automation workflows configured yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Create your own multi-step workflow or load ready-to-use CTRL
              templates.
            </p>
          </div>
          <button
            type="button"
            onClick={loadStarterWorkflows}
            className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors cursor-pointer"
          >
            Load Starter Workflows
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {workflows.map((wf) => {
            const isRunning = runningId === wf.id;
            const report = runReports[wf.id];
            const triggerLabel =
              wf.trigger === 'interval'
                ? `Schedule: every ${wf.intervalMinutes || 15}m`
                : wf.trigger === 'on-login'
                  ? 'Trigger: on session start'
                  : 'Manual approval';

            return (
              <article
                key={wf.id}
                className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-semibold text-white">
                      {wf.name}
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-400">
                      {wf.description}
                    </p>
                    <p className="mt-1 text-[11px] font-mono text-[#7B61FF]">
                      {triggerLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteWorkflow(wf.id)}
                    aria-label={`Delete workflow ${wf.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <ol className="space-y-2 border-t border-white/8 pt-4">
                  {wf.steps.map((step, idx) => (
                    <li
                      key={step.id}
                      className="flex items-baseline justify-between gap-3 text-xs"
                    >
                      <span className="text-slate-200 truncate">
                        <span className="font-mono text-[#00E5FF] mr-2 tabular-nums">
                          0{idx + 1}
                        </span>
                        {step.label}
                      </span>
                      <span className="font-mono text-slate-500 shrink-0">
                        {step.actionType}
                      </span>
                    </li>
                  ))}
                </ol>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/8">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {wf.lastRunAt
                      ? `Last run ${new Date(wf.lastRunAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : `${wf.steps.length} steps ready`}
                  </span>

                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => handleRun(wf)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isRunning ? 'Executing...' : 'Approve & Run'}</span>
                  </button>
                </div>

                {report && (
                  <ul className="space-y-1.5 rounded-xl border border-white/8 bg-[#050B14]/70 p-3 text-xs">
                    {report.map((entry, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-slate-300"
                      >
                        {entry.ok ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          <strong className="text-white">
                            {entry.stepLabel}:
                          </strong>{' '}
                          {entry.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
