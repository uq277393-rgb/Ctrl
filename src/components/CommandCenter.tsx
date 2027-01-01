import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Square,
  Trash2,
  Plus,
  FileText,
  ShieldCheck,
  Cpu,
  ArrowRight,
  Brain,
  CheckCircle2,
  FolderKanban,
  Mail,
  AlertTriangle,
  Sparkles,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Crown,
  Smartphone,
  BookOpen,
  BarChart3,
  Activity,
  FastForward,
} from 'lucide-react';
import {
  analyzeCtrlInstruction,
  buildMultiAiPrompts,
  type CtrlExecutionPlan,
} from '../utils/ctrlEngine';
import {
  reasonWithCtrlMind,
  type MindWorkspaceContext,
} from '../utils/ctrlMind';
import type { SystemAlert } from '../utils/dataIntel';
import { PWAInstallBanner } from './PWAInstallButton';
import type {
  TaskItem,
  QuickNote,
  NavSection,
  MindSkill,
  MindActionType,
  MembershipTier,
} from '../types';

interface CoordinatorOutputEntry {
  id: string;
  query: string;
  aiReply: string;
  thinkingSteps?: string[];
  phase: 'thinking' | 'streaming' | 'done';
  activeStepIdx: number;
  tokens: string[];
  revealedCount: number;
  matchedConcepts: string[];
  suggestedAction?: {
    label: string;
    actionType: MindActionType;
    actionTarget?: string;
  };
  learnedNote?: string;
  actionOutcome?: string;
  timestamp: string;
}

interface CommandCenterProps {
  userName: string;
  tier: MembershipTier;
  proLocked: boolean;
  tasks: TaskItem[];
  notes: QuickNote[];
  alerts: SystemAlert[];
  mindSkills: MindSkill[];
  workspace: MindWorkspaceContext;
  projectsCount: number;
  accountsCount: number;
  emailsCount: number;
  devicesCount: number;
  workflowsCount: number;
  onNavigate: (section: NavSection) => void;
  onExecuteInstruction: (plan: CtrlExecutionPlan) => string;
  onExecuteMindAction: (
    actionType: MindActionType,
    actionTarget?: string
  ) => string;
  onLearnMindCandidate: (candidate: {
    topic: string;
    insightText: string;
    concepts: string[];
    qualityReason: string;
  }) => Promise<boolean>;
  onAddTask: (text: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddNote: (title: string, text: string) => void;
  onDeleteNote: (id: string) => void;
}

export const CommandCenter: React.FC<CommandCenterProps> = ({
  userName,
  tier,
  proLocked,
  tasks,
  notes,
  alerts,
  mindSkills,
  workspace,
  projectsCount,
  accountsCount,
  emailsCount,
  devicesCount,
  workflowsCount,
  onNavigate,
  onExecuteInstruction,
  onExecuteMindAction,
  onLearnMindCandidate,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddNote,
  onDeleteNote,
}) => {
  const [instructionInput, setInstructionInput] = useState('');
  const [pendingPlan, setPendingPlan] = useState<CtrlExecutionPlan | null>(
    null
  );
  const [executionReport, setExecutionReport] = useState<string | null>(null);
  const [coordinatorOutputs, setCoordinatorOutputs] = useState<
    CoordinatorOutputEntry[]
  >([]);
  const [coordContextClusters, setCoordContextClusters] = useState<string[]>(
    []
  );
  const [recentCoordLearned, setRecentCoordLearned] = useState<string[]>([]);

  // Multi-AI Intelligence Hub
  const [multiAiOpen, setMultiAiOpen] = useState(false);
  const [multiGoal, setMultiGoal] = useState('');
  const [copiedVariantId, setCopiedVariantId] = useState<string | null>(null);
  const [ollamaEndpoint, setOllamaEndpoint] = useState('http://127.0.0.1:11434');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');
  const [ollamaOutput, setOllamaOutput] = useState('');
  const [ollamaSourceLabel, setOllamaSourceLabel] = useState('');
  const [ollamaThinkingSteps, setOllamaThinkingSteps] = useState<string[]>([]);
  const [ollamaPhase, setOllamaPhase] = useState<'idle' | 'thinking' | 'streaming' | 'done'>('idle');
  const [ollamaStepIdx, setOllamaStepIdx] = useState(0);
  const [ollamaBusy, setOllamaBusy] = useState(false);
  const [ollamaError, setOllamaError] = useState('');
  const coordTimerRef = useRef<number | null>(null);
  const multiTimerRef = useRef<number | null>(null);

  const [taskInput, setTaskInput] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteError, setNoteError] = useState('');

  useEffect(() => {
    return () => {
      if (coordTimerRef.current !== null) window.clearTimeout(coordTimerRef.current);
      if (multiTimerRef.current !== null) window.clearTimeout(multiTimerRef.current);
    };
  }, []);

  // Animate Coordinator Feed thinking steps -> slow word-by-word reveal
  const activeCoordItem = coordinatorOutputs.find((c) => c.phase !== 'done');
  useEffect(() => {
    if (!activeCoordItem) return;
    if (coordTimerRef.current !== null) {
      window.clearTimeout(coordTimerRef.current);
    }

    if (activeCoordItem.phase === 'thinking') {
      coordTimerRef.current = window.setTimeout(() => {
        setCoordinatorOutputs((prev) =>
          prev.map((item) => {
            if (item.id !== activeCoordItem.id || item.phase !== 'thinking') return item;
            const totalSteps = item.thinkingSteps?.length || 0;
            if (item.activeStepIdx + 1 < totalSteps) {
              return { ...item, activeStepIdx: item.activeStepIdx + 1 };
            }
            return { ...item, phase: 'streaming', revealedCount: 1 };
          })
        );
      }, 420);
      return () => {
        if (coordTimerRef.current !== null) window.clearTimeout(coordTimerRef.current);
      };
    }

    if (activeCoordItem.revealedCount < activeCoordItem.tokens.length) {
      coordTimerRef.current = window.setTimeout(() => {
        setCoordinatorOutputs((prev) =>
          prev.map((item) =>
            item.id === activeCoordItem.id && item.phase === 'streaming'
              ? {
                  ...item,
                  revealedCount: Math.min(item.tokens.length, item.revealedCount + 1),
                }
              : item
          )
        );
      }, 38);
      return () => {
        if (coordTimerRef.current !== null) window.clearTimeout(coordTimerRef.current);
      };
    }

    coordTimerRef.current = window.setTimeout(() => {
      setCoordinatorOutputs((prev) =>
        prev.map((item) =>
          item.id === activeCoordItem.id ? { ...item, phase: 'done' } : item
        )
      );
    }, 100);
    return () => {
      if (coordTimerRef.current !== null) window.clearTimeout(coordTimerRef.current);
    };
  }, [
    activeCoordItem?.id,
    activeCoordItem?.phase,
    activeCoordItem?.activeStepIdx,
    activeCoordItem?.revealedCount,
  ]);

  const startMultiCtrlMindStream = (
    sourceLabel: string,
    fullReply: string,
    steps: string[]
  ) => {
    if (multiTimerRef.current !== null) {
      window.clearTimeout(multiTimerRef.current);
      multiTimerRef.current = null;
    }
    const tokens = fullReply.match(/\S+\s*/g) || [fullReply];
    setOllamaError('');
    setOllamaSourceLabel(sourceLabel);
    setOllamaThinkingSteps(steps);
    setOllamaStepIdx(0);
    setOllamaOutput('');
    setOllamaPhase('thinking');

    let stepIdx = 0;
    let wordIdx = 0;

    const tickThink = () => {
      if (stepIdx + 1 < steps.length) {
        stepIdx += 1;
        setOllamaStepIdx(stepIdx);
        multiTimerRef.current = window.setTimeout(tickThink, 420);
      } else {
        setOllamaPhase('streaming');
        tickStream();
      }
    };

    const tickStream = () => {
      if (wordIdx < tokens.length) {
        wordIdx += 1;
        setOllamaOutput(tokens.slice(0, wordIdx).join(''));
        multiTimerRef.current = window.setTimeout(tickStream, 38);
      } else {
        setOllamaPhase('done');
        multiTimerRef.current = null;
      }
    };

    multiTimerRef.current = window.setTimeout(tickThink, 420);
  };

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const completedTasksCount = tasks.filter((t) => t.completed).length;
  const promptVariants = buildMultiAiPrompts(multiGoal);

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = instructionInput.trim();
    if (!trimmed) return;
    setExecutionReport(null);

    const plan = analyzeCtrlInstruction(trimmed, userName);
    setPendingPlan(plan.actionKind === 'log-note' ? null : plan);

    const mindRes = reasonWithCtrlMind({
      query: trimmed,
      skills: mindSkills,
      workspace,
      conversationConcepts: coordContextClusters,
      recentLearnedKeys: recentCoordLearned,
      captureLearning: true,
    });

    if (mindRes.matchedConcepts.length > 0) {
      setCoordContextClusters(mindRes.matchedConcepts.slice(0, 4));
    }

    const entryId = `coord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tokens = mindRes.replyText.match(/\S+\s*/g) || [mindRes.replyText];
    setCoordinatorOutputs((prev) =>
      [
        {
          id: entryId,
          query: trimmed,
          aiReply: mindRes.replyText,
          thinkingSteps: mindRes.thinkingSteps,
          phase: 'thinking' as const,
          activeStepIdx: 0,
          tokens,
          revealedCount: 0,
          matchedConcepts: mindRes.matchedConcepts,
          suggestedAction: mindRes.suggestedAction,
          timestamp: new Date().toISOString(),
        },
        ...prev.map((p) => ({ ...p, phase: 'done' as const, revealedCount: p.tokens.length })),
      ].slice(0, 4)
    );
    setInstructionInput('');

    if (mindRes.learnedCandidate) {
      const key = mindRes.learnedCandidate.insightText
        .toLowerCase()
        .slice(0, 60);
      setRecentCoordLearned((prev) => [key, ...prev].slice(0, 20));
      const queued = await onLearnMindCandidate(mindRes.learnedCandidate);
      if (queued) {
        const note = `Insight "${mindRes.learnedCandidate.topic}" saved to CTRL Mind learning memory.`;
        setCoordinatorOutputs((prev) =>
          prev.map((item) =>
            item.id === entryId ? { ...item, learnedNote: note } : item
          )
        );
      }
    }
  };

  const handleApprovePlan = () => {
    if (!pendingPlan) return;
    const report = onExecuteInstruction(pendingPlan);
    setExecutionReport(report);
    setPendingPlan(null);
    setInstructionInput('');
  };

  const handleRunCoordinatorMindAction = (entry: CoordinatorOutputEntry) => {
    if (!entry.suggestedAction) return;
    const outcome = onExecuteMindAction(
      entry.suggestedAction.actionType,
      entry.suggestedAction.actionTarget
    );
    setCoordinatorOutputs((prev) =>
      prev.map((item) =>
        item.id === entry.id ? { ...item, actionOutcome: outcome } : item
      )
    );
  };

  const handleCopyPrompt = async (id: string, promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedVariantId(id);
      window.setTimeout(() => {
        setCopiedVariantId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleRunMultiCtrlMind = () => {
    const clean = multiGoal.trim();
    if (!clean) return;
    const result = reasonWithCtrlMind({
      query: clean,
      skills: mindSkills,
      workspace,
      conversationConcepts: coordContextClusters,
      recentLearnedKeys: recentCoordLearned,
      captureLearning: false,
    });
    startMultiCtrlMindStream('CTRL Mind', result.replyText, result.thinkingSteps);
  };

  const handleRunLocalOllama = async () => {
    const clean = multiGoal.trim();
    if (!clean) return;
    if (multiTimerRef.current !== null) {
      window.clearTimeout(multiTimerRef.current);
      multiTimerRef.current = null;
    }
    const baseUrl = (ollamaEndpoint.trim() || 'http://127.0.0.1:11434').replace(
      /\/+$/,
      ''
    );
    const modelName = ollamaModel.trim() || 'llama3.2';
    setOllamaBusy(true);
    setOllamaError('');
    setOllamaThinkingSteps([]);
    setOllamaPhase('idle');
    setOllamaOutput('');
    setOllamaSourceLabel('');
    try {
      const res = await fetch(`${baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelName,
          prompt: clean,
          stream: false,
        }),
      });
      if (!res.ok) {
        setOllamaError(`Ollama (${modelName}) returned HTTP ${res.status}.`);
      } else {
        const data = (await res.json()) as { response?: string };
        setOllamaSourceLabel(`Ollama (${modelName})`);
        setOllamaOutput(data.response || 'Empty response from Ollama.');
      }
    } catch {
      const isHttps =
        typeof window !== 'undefined' &&
        window.location.protocol === 'https:' &&
        baseUrl.startsWith('http://');
      setOllamaError(
        isHttps
          ? `Could not connect to ${baseUrl}. Because this site runs over HTTPS, browsers block http:// calls unless you use an HTTPS tunnel URL for Ollama (and OLLAMA_ORIGINS=*), or click "Run CTRL Mind" instead.`
          : `Could not connect to Ollama at ${baseUrl}. Make sure Ollama is running on your device (ollama run ${modelName} with OLLAMA_ORIGINS=*), or click "Run CTRL Mind" instead.`
      );
    } finally {
      setOllamaBusy(false);
    }
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskInput.trim();
    if (!trimmed) return;
    onAddTask(trimmed);
    setTaskInput('');
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = noteTitle.trim();
    const text = noteText.trim();
    if (!title && !text) {
      setNoteError('Enter a note title or content before saving.');
      return;
    }
    onAddNote(title || 'Operator Note', text || title);
    setNoteTitle('');
    setNoteText('');
    setNoteError('');
  };

  const currentHour = new Date().getHours();
  const greeting =
    currentHour < 12
      ? 'Good Morning'
      : currentHour < 17
        ? 'Good Afternoon'
        : 'Good Evening';

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
            {greeting}, {userName}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            CTRL Unified Workspace · {formattedDate} ·{' '}
            <span className="font-mono text-[#00E5FF]">
              {tier === 'admin'
                ? 'Verified Admin'
                : tier === 'member'
                  ? 'Pro Member'
                  : 'Local Free (Mobile Mode)'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('systems')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-4 py-2 text-xs sm:text-sm font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>My Mobile Robot</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('membership')}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs sm:text-sm font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
            <span>{tier === 'local' ? 'Upgrade to Pro' : 'Membership'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('mind')}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#07101F] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#00E5FF]/50 hover:text-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Brain className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
            <span>CTRL Mind</span>
            {proLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('comms')}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#07101F] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#7B61FF]/50 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mail className="h-4 w-4 text-[#7B61FF]" aria-hidden="true" />
            <span>Accounts &amp; Email</span>
            {proLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('help')}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#07101F] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#00E5FF]/50 hover:text-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
            <span>Help Center</span>
          </button>
        </div>
      </section>

      {/* 4 Summary Cards */}
      <section
        aria-label="Workspace overview"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="ctrl-glass ctrl-glass-hover rounded-2xl p-4 sm:p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Projects</span>
            <FolderKanban
              className="h-4 w-4 text-[#00E5FF]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-semibold text-white tabular-nums">
            {projectsCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Active &amp; planned</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('comms')}
          className="ctrl-glass ctrl-glass-hover rounded-2xl p-4 sm:p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Accounts &amp; Emails</span>
            <Mail className="h-4 w-4 text-[#7B61FF]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-semibold text-white tabular-nums">
            {accountsCount} / {emailsCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Accounts · Saved emails
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('systems')}
          className="ctrl-glass ctrl-glass-hover rounded-2xl p-4 sm:p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Systems &amp; Flows</span>
            <Cpu className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-semibold text-white tabular-nums">
            {devicesCount} / {workflowsCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Devices · Workflows
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="ctrl-glass ctrl-glass-hover rounded-2xl p-4 sm:p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">System Status</span>
            <ShieldCheck
              className="h-4 w-4 text-emerald-400"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-semibold text-emerald-400">
            Online
          </p>
          <p className="mt-1 text-xs text-slate-400">
            All modules active
          </p>
        </button>
      </section>

      {/* Live Visual Telemetry & System Graphs (Available for All Users) */}
      <section
        aria-label="Live telemetry graphs"
        className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/20 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-white">
                Live Workspace Telemetry &amp; System Graphs
              </h2>
              <p className="text-xs text-slate-400">
                Real-time SVG metrics across tasks, module load, security, and
                device readiness.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('monitoring')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#00E5FF] hover:underline cursor-pointer self-start sm:self-auto"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Full Analytics &amp; Backups</span>
            {proLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {/* Chart 1: Radial Task & Readiness Ring */}
          {(() => {
            const pct =
              tasks.length > 0
                ? Math.round((completedTasksCount / tasks.length) * 100)
                : 100;
            const r = 44;
            const circ = 2 * Math.PI * r;
            const dashOffset = circ - (pct / 100) * circ;
            return (
              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex items-center gap-4">
                <svg
                  width="112"
                  height="112"
                  viewBox="0 0 112 112"
                  className="shrink-0"
                  role="img"
                  aria-label={`Task completion gauge: ${pct}%`}
                >
                  <defs>
                    <linearGradient
                      id="ctrlRingGrad"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#00E5FF" />
                      <stop offset="100%" stopColor="#7B61FF" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="56"
                    cy="56"
                    r={r}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={r}
                    fill="none"
                    stroke="url(#ctrlRingGrad)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90 56 56)"
                  />
                  <text
                    x="56"
                    y="54"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="20"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {pct}%
                  </text>
                  <text
                    x="56"
                    y="71"
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10"
                  >
                    {tasks.length > 0 ? 'TASKS' : 'READY'}
                  </text>
                </svg>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-mono text-[#00E5FF]">
                    EXECUTION PULSE
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {tasks.length > 0
                      ? `${completedTasksCount} of ${tasks.length} tasks done`
                      : 'Workspace Ready'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {notes.length} quick notes · {alerts.length} alerts
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Chart 2: 5-Pillar SVG Bar Chart */}
          {(() => {
            const pillars = [
              {
                key: 'Intel',
                val: Math.max(1, workspace.analytics.pillarCounts.Intelligence),
                color: '#00E5FF',
              },
              {
                key: 'Core',
                val: Math.max(1, workspace.analytics.pillarCounts.Core + devicesCount),
                color: '#38BDF8',
              },
              {
                key: 'Auto',
                val: Math.max(1, workspace.analytics.pillarCounts.Automation + workflowsCount),
                color: '#7B61FF',
              },
              {
                key: 'Sec',
                val: Math.max(1, workspace.analytics.pillarCounts.Security + accountsCount),
                color: '#34D399',
              },
              {
                key: 'Mon',
                val: Math.max(1, workspace.analytics.pillarCounts.Monitoring + projectsCount),
                color: '#A78BFA',
              },
            ];
            const maxVal = Math.max(1, ...pillars.map((p) => p.val));
            return (
              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#00E5FF]">
                    5-PILLAR ACTIVITY GRAPH
                  </span>
                  <span className="text-slate-400 font-mono">LIVE</span>
                </div>
                <svg
                  viewBox="0 0 260 92"
                  className="w-full h-24"
                  role="img"
                  aria-label="Five-pillar CTRL module activity bar chart"
                >
                  {pillars.map((p, idx) => {
                    const barH = Math.max(12, Math.round((p.val / maxVal) * 56));
                    const x = 14 + idx * 50;
                    const y = 66 - barH;
                    return (
                      <g key={p.key}>
                        <rect
                          x={x}
                          y={10}
                          width="28"
                          height="56"
                          rx="6"
                          fill="rgba(255,255,255,0.04)"
                        />
                        <rect
                          x={x}
                          y={y}
                          width="28"
                          height={barH}
                          rx="6"
                          fill={p.color}
                        />
                        <text
                          x={x + 14}
                          y="82"
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {p.key}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            );
          })()}

          {/* Chart 3: System Module Footprint Sparkline & Distribution */}
          {(() => {
            const bars = [
              { label: 'Projects', count: projectsCount, pct: Math.min(100, Math.max(12, projectsCount * 20)) },
              { label: 'Accounts & Mail', count: accountsCount + emailsCount, pct: Math.min(100, Math.max(12, (accountsCount + emailsCount) * 15)) },
              { label: 'Devices & Flows', count: devicesCount + workflowsCount, pct: Math.min(100, Math.max(15, (devicesCount + workflowsCount) * 20)) },
            ];
            return (
              <div className="rounded-xl border border-white/10 bg-[#07101F] p-4 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#7B61FF]">
                    SYSTEM UTILIZATION
                  </span>
                  <span className="text-emerald-400 font-mono">100% HEALTH</span>
                </div>
                <div className="space-y-2.5">
                  {bars.map((b) => (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">{b.label}</span>
                        <span className="font-mono text-[#00E5FF] tabular-nums">
                          {b.count}
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 200 8"
                        className="w-full h-2"
                        aria-hidden="true"
                      >
                        <rect
                          x="0"
                          y="0"
                          width="200"
                          height="8"
                          rx="4"
                          fill="rgba(255,255,255,0.07)"
                        />
                        <rect
                          x="0"
                          y="0"
                          width={Math.round((b.pct / 100) * 200)}
                          height="8"
                          rx="4"
                          fill="#00E5FF"
                        />
                      </svg>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Prominent Download App Banner */}
      <PWAInstallBanner />

      {/* Active Workspace Alerts (real findings only) */}
      {alerts.length > 0 && (
        <section
          aria-label="Active alerts"
          className="ctrl-glass rounded-2xl p-4 sm:px-5 border border-amber-500/25 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Workspace Attention ({alerts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="text-xs text-[#00E5FF] hover:underline cursor-pointer"
            >
              Inspect in Monitoring
            </button>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {alerts.slice(0, 3).map((al) => (
              <li key={al.id} className="flex items-center justify-between gap-3">
                <span className="truncate">
                  <span className="font-mono text-[#00E5FF] mr-2">
                    {al.source}
                  </span>
                  {al.message}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      al.source === 'Security'
                        ? 'security'
                        : al.source === 'Automation'
                          ? 'automation'
                          : 'projects'
                    )
                  }
                  className="text-[11px] text-slate-400 hover:text-white shrink-0 cursor-pointer"
                >
                  Open
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* CTRL Intelligence — Self-Contained Instruction Coordinator + CTRL Mind AI */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4 border border-[#00E5FF]/20">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Brain className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-white">
                CTRL Instruction Coordinator &amp; CTRL Mind AI
              </h2>
              <p className="text-xs text-slate-400">
                Ask any question conceptually or run commands like{' '}
                <code className="text-[#00E5FF]">project Website</code>,{' '}
                <code className="text-[#00E5FF]">security scan</code>, or{' '}
                <code className="text-[#00E5FF]">task Audit logs</code> — output
                appears immediately below.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMultiAiOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#7B61FF]/35 bg-[#7B61FF]/10 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#7B61FF] cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#7B61FF]" aria-hidden="true" />
            <span>Multi-AI Switcher</span>
            {multiAiOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <form
          onSubmit={handleAnalyzeSubmit}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <label htmlFor="ctrl-instruction-input" className="sr-only">
            Ask CTRL Mind AI or give an instruction
          </label>
          <input
            id="ctrl-instruction-input"
            type="text"
            value={instructionInput}
            onChange={(e) => setInstructionInput(e.target.value)}
            placeholder="Ask CTRL AI anything or give a command to execute..."
            className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Run / Ask CTRL AI</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        {pendingPlan && (
          <div className="rounded-xl border border-[#00E5FF]/30 bg-[#07101F] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-[#00E5FF]">
                  Execution Plan Ready · {pendingPlan.permissionStatus} · Risk:{' '}
                  {pendingPlan.riskLevel}
                </p>
                <h3 className="text-sm sm:text-base font-semibold text-white mt-0.5">
                  {pendingPlan.objective}
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {pendingPlan.technologies.join(' · ')}
              </span>
            </div>

            <ol className="space-y-1.5 text-xs text-slate-300 border-t border-white/8 pt-3">
              {pendingPlan.steps.map((step, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="font-mono text-[#7B61FF] tabular-nums">
                    0{i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingPlan(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApprovePlan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Approve &amp; Execute</span>
              </button>
            </div>
          </div>
        )}

        {executionReport && (
          <p
            className="flex items-center gap-2 text-xs font-mono text-emerald-300"
            role="status"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{executionReport}</span>
          </p>
        )}

        {/* Immediate CTRL Mind AI & Coordinator Output Feed */}
        {coordinatorOutputs.length > 0 && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-[#00E5FF]">
                CTRL Mind Output ({coordinatorOutputs.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  if (coordTimerRef.current !== null) {
                    window.clearTimeout(coordTimerRef.current);
                    coordTimerRef.current = null;
                  }
                  setCoordinatorOutputs([]);
                }}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Clear Output
              </button>
            </div>

            <div className="space-y-3">
              {coordinatorOutputs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-[#07101F] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      &gt; {item.query}
                    </span>
                    <div className="flex items-center gap-2">
                      {item.phase !== 'done' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (coordTimerRef.current !== null) {
                              window.clearTimeout(coordTimerRef.current);
                              coordTimerRef.current = null;
                            }
                            setCoordinatorOutputs((prev) =>
                              prev.map((c) =>
                                c.id === item.id
                                  ? {
                                      ...c,
                                      phase: 'done',
                                      revealedCount: c.tokens.length,
                                    }
                                  : c
                              )
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-0.5 text-[11px] font-mono text-slate-300 hover:border-[#00E5FF]/40 hover:text-white cursor-pointer"
                        >
                          <FastForward className="h-3 w-3" aria-hidden="true" />
                          <span>Show Full</span>
                        </button>
                      )}
                      <span className="font-mono text-slate-500 tabular-nums">
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  {item.phase !== 'done' && item.thinkingSteps && (
                    <div className="space-y-1.5 rounded-lg border border-white/8 bg-[#050B14]/75 px-3 py-2">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#00E5FF]">
                        <Brain className="h-3 w-3 animate-pulse" aria-hidden="true" />
                        <span>
                          {item.phase === 'thinking'
                            ? 'CTRL Mind is thinking...'
                            : 'CTRL Mind is writing...'}
                        </span>
                      </p>
                      <ul className="space-y-0.5 text-[11px] font-mono">
                        {item.thinkingSteps
                          .slice(
                            0,
                            item.phase === 'thinking'
                              ? item.activeStepIdx + 1
                              : item.thinkingSteps.length
                          )
                          .map((step, i) => {
                            const isCurrent =
                              item.phase === 'thinking' && i === item.activeStepIdx;
                            return (
                              <li
                                key={i}
                                className={
                                  isCurrent ? 'text-[#00E5FF]' : 'text-slate-400'
                                }
                              >
                                {isCurrent ? '◌ ' : '✓ '}
                                {step}
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  )}

                  {item.phase !== 'thinking' && (
                    <p className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {item.phase === 'done'
                        ? item.aiReply
                        : item.tokens.slice(0, item.revealedCount).join('')}
                      {item.phase === 'streaming' && (
                        <span
                          className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#00E5FF] animate-pulse"
                          aria-hidden="true"
                        />
                      )}
                    </p>
                  )}

                  {item.phase === 'done' && item.matchedConcepts.length > 0 && (
                    <p className="text-[11px] font-mono text-slate-400">
                      Concepts: {item.matchedConcepts.join(' · ')}
                    </p>
                  )}

                  {item.phase === 'done' && item.learnedNote && (
                    <p className="text-[11px] font-mono text-emerald-400">
                      {item.learnedNote}
                    </p>
                  )}

                  {item.phase === 'done' && item.suggestedAction && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleRunCoordinatorMindAction(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                      >
                        <span>{item.suggestedAction.label}</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                      {item.actionOutcome && (
                        <span className="text-xs font-mono text-emerald-300">
                          {item.actionOutcome}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Expandable Multi-AI Prompt Optimizer & Ollama Switcher */}
        {multiAiOpen && (
          <div className="border-t border-white/10 pt-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Multi-AI Prompt Optimizer &amp; Model Switcher
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Structure any objective into specialized prompts for ChatGPT,
                Claude, Gemini, or your connected Ollama runtime.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={multiGoal}
                  onChange={(e) => setMultiGoal(e.target.value)}
                  placeholder="Describe what you want an AI model to help design, debug, or secure..."
                  aria-label="Multi-AI prompt objective"
                  className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#7B61FF]"
                />
                <button
                  type="button"
                  onClick={handleRunMultiCtrlMind}
                  disabled={!multiGoal.trim()}
                  className="rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Run CTRL Mind
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="url"
                  value={ollamaEndpoint}
                  onChange={(e) => setOllamaEndpoint(e.target.value)}
                  aria-label="Ollama endpoint URL"
                  placeholder="http://127.0.0.1:11434 or https://tunnel-url"
                  className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <input
                  type="text"
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  aria-label="Ollama model"
                  placeholder="llama3.2"
                  className="w-full sm:w-28 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs font-mono text-slate-200 outline-none focus:border-[#00E5FF]"
                />
                <button
                  type="button"
                  onClick={handleRunLocalOllama}
                  disabled={!multiGoal.trim() || ollamaBusy}
                  className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3.5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {ollamaBusy ? 'Running...' : 'Run Ollama'}
                </button>
              </div>
            </div>

            {ollamaError && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <p className="text-xs text-amber-300" role="status">
                  {ollamaError}
                </p>
                <button
                  type="button"
                  onClick={handleRunMultiCtrlMind}
                  disabled={!multiGoal.trim()}
                  className="shrink-0 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap"
                >
                  Run with CTRL Mind
                </button>
              </div>
            )}

            {(ollamaOutput || ollamaPhase === 'thinking') && (
              <div className="rounded-xl border border-emerald-500/25 bg-[#07101F] p-4 space-y-2">
                <span className="text-[11px] font-mono text-emerald-400">
                  {ollamaSourceLabel || `Ollama (${ollamaModel})`} Response
                </span>

                {(ollamaPhase === 'thinking' || ollamaPhase === 'streaming') &&
                  ollamaThinkingSteps.length > 0 && (
                    <ul className="rounded-lg border border-white/8 bg-[#050B14]/75 px-3 py-2 space-y-0.5 text-[11px] font-mono">
                      {ollamaThinkingSteps
                        .slice(
                          0,
                          ollamaPhase === 'thinking'
                            ? ollamaStepIdx + 1
                            : ollamaThinkingSteps.length
                        )
                        .map((s, i) => {
                          const isCurrent =
                            ollamaPhase === 'thinking' && i === ollamaStepIdx;
                          return (
                            <li
                              key={i}
                              className={
                                isCurrent ? 'text-[#00E5FF]' : 'text-slate-400'
                              }
                            >
                              {isCurrent ? '◌ ' : '✓ '}
                              {s}
                            </li>
                          );
                        })}
                    </ul>
                  )}

                {ollamaOutput && (
                  <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {ollamaOutput}
                    {ollamaPhase === 'streaming' && (
                      <span
                        className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#00E5FF] animate-pulse"
                        aria-hidden="true"
                      />
                    )}
                  </p>
                )}
              </div>
            )}

            {promptVariants.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {promptVariants.map((variant) => (
                  <div
                    key={variant.id}
                    className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <h4 className="text-xs font-semibold text-white">
                        {variant.target}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {variant.focus}
                      </p>
                      <p className="mt-2 text-xs font-mono text-slate-300 whitespace-pre-wrap line-clamp-4">
                        {variant.prompt}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyPrompt(variant.id, variant.prompt)
                        }
                        className="inline-flex items-center gap-1.5 text-xs text-[#00E5FF] hover:underline cursor-pointer"
                      >
                        {copiedVariantId === variant.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedVariantId === variant.id
                            ? 'Copied'
                            : 'Copy Prompt'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const result = reasonWithCtrlMind({
                            query: variant.prompt,
                            skills: mindSkills,
                            workspace,
                            conversationConcepts: coordContextClusters,
                            recentLearnedKeys: recentCoordLearned,
                            captureLearning: false,
                          });
                          startMultiCtrlMindStream(
                            `CTRL Mind · ${variant.target}`,
                            result.replyText,
                            result.thinkingSteps
                          );
                        }}
                        className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-[#00E5FF] cursor-pointer"
                      >
                        <span>Run Inside CTRL</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main 2-Column Workspace: Today's Tasks + Quick Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Today's Tasks Section */}
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Today&apos;s Tasks
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Track daily execution items
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {completedTasksCount}/{tasks.length}
            </span>
          </div>

          <form
            onSubmit={handleTaskSubmit}
            className="flex flex-col sm:flex-row gap-2.5 mb-5"
          >
            <label htmlFor="new-task-input" className="sr-only">
              New task
            </label>
            <input
              id="new-task-input"
              type="text"
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              placeholder="Add a task for today..."
              className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Task</span>
            </button>
          </form>

          {tasks.length === 0 ? (
            <div className="py-10 text-center border-t border-white/8">
              <p className="text-sm text-slate-400">
                No tasks scheduled yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Add your first task above or via the Instruction Coordinator.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/8 border-t border-white/8">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-3 py-3 group"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={task.completed}
                    onClick={() => onToggleTask(task.id)}
                    className="flex flex-1 min-w-0 items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] rounded-lg py-0.5"
                  >
                    {task.completed ? (
                      <CheckSquare
                        className="h-5 w-5 shrink-0 text-[#00E5FF]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="h-5 w-5 shrink-0 text-slate-500 group-hover:text-slate-300 transition-colors"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`text-sm break-words transition-colors ${
                        task.completed
                          ? 'line-through text-slate-500'
                          : 'text-slate-100'
                      }`}
                    >
                      {task.text}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task: ${task.text}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Quick Notes Section */}
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Quick Notes
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Capture system notes, briefs, and commands
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {notes.length} saved
            </span>
          </div>

          <form onSubmit={handleNoteSubmit} className="space-y-3 mb-6">
            <div>
              <label htmlFor="quick-note-title" className="sr-only">
                Note Title
              </label>
              <input
                id="quick-note-title"
                type="text"
                value={noteTitle}
                onChange={(e) => {
                  setNoteTitle(e.target.value);
                  if (noteError) setNoteError('');
                }}
                placeholder="Note title..."
                className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/15"
              />
            </div>

            <div>
              <label htmlFor="quick-note-text" className="sr-only">
                Note Text
              </label>
              <textarea
                id="quick-note-text"
                rows={3}
                value={noteText}
                onChange={(e) => {
                  setNoteText(e.target.value);
                  if (noteError) setNoteError('');
                }}
                placeholder="Write your note..."
                className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/15"
              />
            </div>

            {noteError && (
              <p className="text-xs text-rose-400" role="alert">
                {noteError}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7B61FF] to-[#00E5FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Save Note</span>
              </button>
            </div>
          </form>

          {notes.length === 0 ? (
            <div className="py-8 text-center border-t border-white/8">
              <p className="text-sm text-slate-400">No notes saved yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Record your first note above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8 border-t border-white/8">
              {notes.map((note) => (
                <article
                  key={note.id}
                  className="py-4 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h3 className="text-sm font-semibold text-white break-words">
                        {note.title}
                      </h3>
                      <span className="text-xs text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <time className="text-xs text-slate-400 tabular-nums">
                        {new Date(note.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </time>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                      {note.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    aria-label={`Delete note: ${note.title}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </article>
              ))}
              </div>
            )}
          </section>
        </div>

        {/* Universal Capabilities Visual Showcase */}
        <section aria-label="Universal platform modules" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Universal Technology Architecture
              </h2>
              <p className="text-xs text-slate-400">
                Visual overview of CTRL&apos;s connected intelligence, remote
                gateways, and automation pipelines.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                title: 'Universal Nexus',
                subtitle: 'Devices, REST APIs & Core Systems',
                image: '/src/assets/images/ctrl_universal_nexus_1797187966460.jpg',
                alt: 'CTRL Universal Nexus connecting cloud servers, laptops, phones, and sensors',
                target: 'systems' as NavSection,
              },
              {
                title: 'CTRL Mind AI',
                subtitle: 'Trainable Conceptual Engine',
                image: '/src/assets/images/ctrl_neural_mind_1797187965248.jpg',
                alt: 'CTRL Mind luminous neural intelligence core',
                target: 'mind' as NavSection,
              },
              {
                title: 'SSH & IoT Gateway',
                subtitle: 'Web-SSH Shells & MQTT Devices',
                image: '/src/assets/images/ctrl_remote_gateway_1797187967152.jpg',
                alt: 'CTRL holographic SSH terminal and IoT microchip bridge',
                target: 'systems' as NavSection,
              },
              {
                title: '24/7 Webhooks & Flows',
                subtitle: 'Schedules & Incoming Event Triggers',
                image: '/src/assets/images/ctrl_webhook_automation_1797187966289.jpg',
                alt: 'CTRL modular automated webhook and workflow nodes',
                target: 'automation' as NavSection,
              },
            ].map((card) => (
              <button
                key={card.title}
                type="button"
                onClick={() => onNavigate(card.target)}
                className="group ctrl-glass ctrl-glass-hover rounded-2xl overflow-hidden text-left border border-white/10 hover:border-[#00E5FF]/40 transition-all cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#050B14]">
                  <img
                    src={card.image}
                    alt={card.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/og-card.jpg';
                    }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050B14] via-[#050B14]/25 to-transparent" />
                </div>
                <div className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate group-hover:text-[#00E5FF] transition-colors">
                      {card.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400 truncate">
                      {card.subtitle}
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-[#00E5FF] group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  };
