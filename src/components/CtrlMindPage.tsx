import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Send,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Play,
  Edit3,
  RotateCcw,
  BookOpen,
  Lightbulb,
  ChevronDown,
  ChevronUp,
  FastForward,
  Compass,
} from 'lucide-react';
import type {
  MindActionType,
  MindCandidateInsight,
  MindChatMessage,
  MindDomain,
  MindSkill,
  NavSection,
} from '../types';
import {
  BUILTIN_MIND_SKILLS,
  evaluateCtrlVisionPillars,
  reasonWithCtrlMind,
  type MindWorkspaceContext,
} from '../utils/ctrlMind';
import { apiFetch, readApiJson } from '../utils/api';

interface CtrlMindPageProps {
  workspace: MindWorkspaceContext;
  isAdmin: boolean;
  getAdminToken: () => Promise<string | null>;
  incomingPrompt?: string | null;
  onClearIncomingPrompt?: () => void;
  onSkillsChanged?: () => void;
  onExecuteMindAction: (
    actionType: MindActionType,
    actionTarget?: string
  ) => string;
  onAuditEvent: (action: string, detail: string) => void;
}

const DOMAINS: MindDomain[] = [
  'Core Platform',
  'Projects',
  'Accounts & Email',
  'Device Control',
  'Automation',
  'Security',
  'Monitoring & Data',
  'Developer APIs',
  'General Knowledge',
  'Community Learned',
];

const NAV_TARGETS: { value: NavSection; label: string }[] = [
  { value: 'dashboard', label: 'Command Center' },
  { value: 'mind', label: 'CTRL Mind' },
  { value: 'projects', label: 'Projects' },
  { value: 'comms', label: 'Accounts & Email' },
  { value: 'systems', label: 'Core Systems' },
  { value: 'automation', label: 'Automation' },
  { value: 'security', label: 'Security Hub' },
  { value: 'monitoring', label: 'Monitoring & Analytics' },
];

function createMsgId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const CtrlMindPage: React.FC<CtrlMindPageProps> = ({
  workspace,
  isAdmin,
  getAdminToken,
  incomingPrompt,
  onClearIncomingPrompt,
  onSkillsChanged,
  onExecuteMindAction,
  onAuditEvent,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'train'>('chat');

  // Knowledge base merged from built-in + server-trained skills
  const [trainedSkills, setTrainedSkills] = useState<MindSkill[]>([]);
  const [disabledIds, setDisabledIds] = useState<string[]>([]);
  const [candidates, setCandidates] = useState<MindCandidateInsight[]>([]);

  // Chat state
  const [messages, setMessages] = useState<MindChatMessage[]>([
    {
      id: 'welcome-ctrl-mind',
      role: 'ctrl',
      text: `Hello ${workspace.operatorName}. I am CTRL Mind — CTRL's unified conceptual intelligence.\n\nI understand every CTRL capability (Projects, Accounts & 2FA, Cyber Vault, Automation, Mobile/PC Device Control, Monitoring, and APIs), read your live workspace status, and continuously improve from useful concepts shared in conversations.`,
      matchedConcepts: ['Core Platform', 'Conceptual Engine'],
      timestamp: new Date().toISOString(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [captureLearning, setCaptureLearning] = useState(true);
  const [conversationConcepts, setConversationConcepts] = useState<string[]>(
    []
  );
  const [recentLearnedKeys, setRecentLearnedKeys] = useState<string[]>([]);
  const [executedMsgIds, setExecutedMsgIds] = useState<Record<string, string>>(
    {}
  );
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>(
    {}
  );
  const [activeStream, setActiveStream] = useState<{
    msgId: string;
    phase: 'thinking' | 'streaming';
    thinkingSteps: string[];
    activeStepIdx: number;
    tokens: string[];
    revealedCount: number;
    fullText: string;
    matchedConcepts: string[];
    suggestedAction?: MindChatMessage['suggestedAction'];
    learnedNote?: string;
    timestamp: string;
  } | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Admin Training Studio state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [conceptTitle, setConceptTitle] = useState('');
  const [domain, setDomain] = useState<MindDomain>('General Knowledge');
  const [conceptTagsText, setConceptTagsText] = useState('');
  const [corePrinciple, setCorePrinciple] = useState('');
  const [explanation, setExplanation] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [actionType, setActionType] = useState<MindActionType>('none');
  const [actionTarget, setActionTarget] = useState('dashboard');
  const [trainNotice, setTrainNotice] = useState('');
  const [trainError, setTrainError] = useState('');
  const [trainBusy, setTrainBusy] = useState(false);
  const [skillFilter, setSkillFilter] = useState('');

  const loadPublicSkills = useCallback(async () => {
    try {
      const res = await apiFetch('/api/mind/skills');
      const data = await readApiJson<{
        ok?: boolean;
        trainedSkills?: MindSkill[];
        disabledBuiltinIds?: string[];
      }>(res);
      if (data.ok) {
        setTrainedSkills(data.trainedSkills || []);
        setDisabledIds(data.disabledBuiltinIds || []);
      }
    } catch {
      // Built-in skills still operate cleanly offline
    }
  }, []);

  const loadAdminMindState = useCallback(async () => {
    if (!isAdmin) return;
    const token = await getAdminToken();
    if (!token) return;
    try {
      const res = await apiFetch('/api/admin/mind/state', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await readApiJson<{
        ok?: boolean;
        trainedSkills?: MindSkill[];
        disabledBuiltinIds?: string[];
        candidates?: MindCandidateInsight[];
      }>(res);
      if (data.ok) {
        setTrainedSkills(data.trainedSkills || []);
        setDisabledIds(data.disabledBuiltinIds || []);
        setCandidates(data.candidates || []);
      }
    } catch {
      // Non-blocking
    }
  }, [isAdmin, getAdminToken]);

  useEffect(() => {
    void loadPublicSkills();
  }, [loadPublicSkills]);

  useEffect(() => {
    if (isAdmin) {
      void loadAdminMindState();
    } else {
      setActiveTab('chat');
      setCandidates([]);
    }
  }, [isAdmin, loadAdminMindState]);

  const activeSkills = useMemo<MindSkill[]>(() => {
    const trainedMap = new Map<string, MindSkill>();
    for (const s of trainedSkills) {
      trainedMap.set(s.id, s);
    }
    const mergedBuiltins = BUILTIN_MIND_SKILLS.filter(
      (b) => !disabledIds.includes(b.id) && !trainedMap.has(b.id)
    );
    return [...trainedSkills, ...mergedBuiltins];
  }, [trainedSkills, disabledIds]);

  const filteredAdminSkills = useMemo(() => {
    const q = skillFilter.trim().toLowerCase();
    if (!q) return activeSkills;
    return activeSkills.filter(
      (s) =>
        s.conceptTitle.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.conceptTags.some((t) => t.toLowerCase().includes(q))
    );
  }, [activeSkills, skillFilter]);

  const pendingCandidates = useMemo(
    () => candidates.filter((c) => c.status === 'pending'),
    [candidates]
  );

  const clearStreamTimer = useCallback(() => {
    if (streamTimerRef.current !== null) {
      window.clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearStreamTimer();
    };
  }, [clearStreamTimer]);

  const finalizeActiveStream = useCallback(() => {
    clearStreamTimer();
    setActiveStream((current) => {
      if (!current) return null;
      const completedMsg: MindChatMessage = {
        id: current.msgId,
        role: 'ctrl',
        text: current.fullText,
        thinkingSteps: current.thinkingSteps,
        matchedConcepts: current.matchedConcepts,
        suggestedAction: current.suggestedAction,
        learnedNote: current.learnedNote,
        timestamp: current.timestamp,
      };
      setMessages((prev) =>
        prev.some((m) => m.id === completedMsg.id)
          ? prev
          : [...prev, completedMsg]
      );
      return null;
    });
  }, [clearStreamTimer]);

  // Drive progressive thinking steps -> slow word-by-word writing animation
  useEffect(() => {
    if (!activeStream) return;

    if (activeStream.phase === 'thinking') {
      streamTimerRef.current = window.setTimeout(() => {
        setActiveStream((prev) => {
          if (!prev || prev.phase !== 'thinking') return prev;
          if (prev.activeStepIdx + 1 < prev.thinkingSteps.length) {
            return { ...prev, activeStepIdx: prev.activeStepIdx + 1 };
          }
          return { ...prev, phase: 'streaming', revealedCount: 1 };
        });
      }, 460);
      return () => clearStreamTimer();
    }

    if (activeStream.revealedCount < activeStream.tokens.length) {
      streamTimerRef.current = window.setTimeout(() => {
        setActiveStream((prev) => {
          if (!prev || prev.phase !== 'streaming') return prev;
          const nextCount = Math.min(prev.tokens.length, prev.revealedCount + 1);
          return { ...prev, revealedCount: nextCount };
        });
      }, 42);
      return () => clearStreamTimer();
    }

    // All words finished -> pause briefly then commit clean message card
    streamTimerRef.current = window.setTimeout(() => {
      finalizeActiveStream();
    }, 140);
    return () => clearStreamTimer();
  }, [activeStream, clearStreamTimer, finalizeActiveStream]);

  useEffect(() => {
    if (activeStream) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeStream?.phase, activeStream?.activeStepIdx, activeStream?.revealedCount]);

  const visionPillars = useMemo(
    () => evaluateCtrlVisionPillars(workspace),
    [workspace]
  );

  const sendPrompt = useCallback(async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    // Commit any previous unfinished stream cleanly before starting next turn
    finalizeActiveStream();

    const userMsg: MindChatMessage = {
      id: createMsgId(),
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const result = reasonWithCtrlMind({
      query: trimmed,
      skills: activeSkills,
      workspace,
      conversationConcepts,
      recentLearnedKeys,
      captureLearning,
    });

    const msgId = createMsgId();
    const tokens = result.replyText.match(/\S+\s*/g) || [result.replyText];
    const timestamp = new Date().toISOString();

    if (result.matchedConcepts.length > 0) {
      setConversationConcepts(result.matchedConcepts.slice(0, 4));
    }

    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setActiveStream({
      msgId,
      phase: 'thinking',
      thinkingSteps: result.thinkingSteps,
      activeStepIdx: 0,
      tokens,
      revealedCount: 0,
      fullText: result.replyText,
      matchedConcepts: result.matchedConcepts,
      suggestedAction: result.suggestedAction,
      timestamp,
    });

    window.setTimeout(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);

    if (result.learnedCandidate) {
      const key = result.learnedCandidate.insightText
        .toLowerCase()
        .slice(0, 60);
      setRecentLearnedKeys((prev) => [key, ...prev].slice(0, 30));
      try {
        const res = await apiFetch('/api/mind/learn-candidate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(result.learnedCandidate),
        });
        const data = await readApiJson<{
          ok?: boolean;
          deduplicated?: boolean;
        }>(res);
        if (data.ok && !data.deduplicated) {
          const note = `Learned "${result.learnedCandidate.topic}" and saved into CTRL Mind's adaptive queue.`;
          setActiveStream((prev) =>
            prev && prev.msgId === msgId ? { ...prev, learnedNote: note } : prev
          );
          setMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, learnedNote: note } : m))
          );
          if (isAdmin) {
            void loadAdminMindState();
          }
        }
      } catch {
        // Non-blocking learning submission
      }
    }
  }, [
    activeSkills,
    workspace,
    conversationConcepts,
    recentLearnedKeys,
    captureLearning,
    isAdmin,
    loadAdminMindState,
    finalizeActiveStream,
  ]);

  useEffect(() => {
    if (incomingPrompt && incomingPrompt.trim()) {
      setActiveTab('chat');
      void sendPrompt(incomingPrompt);
      onClearIncomingPrompt?.();
    }
  }, [incomingPrompt, sendPrompt, onClearIncomingPrompt]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(chatInput);
  };

  const handleRunMessageAction = (msg: MindChatMessage) => {
    if (!msg.suggestedAction) return;
    const outcome = onExecuteMindAction(
      msg.suggestedAction.actionType,
      msg.suggestedAction.actionTarget
    );
    setExecutedMsgIds((prev) => ({ ...prev, [msg.id]: outcome }));
  };

  const resetForm = () => {
    setEditingId(null);
    setConceptTitle('');
    setDomain('General Knowledge');
    setConceptTagsText('');
    setCorePrinciple('');
    setExplanation('');
    setStepsText('');
    setActionType('none');
    setActionTarget('dashboard');
    setTrainError('');
  };

  const handleEditSkill = (skill: MindSkill) => {
    setEditingId(skill.id);
    setConceptTitle(skill.conceptTitle);
    setDomain(skill.domain);
    setConceptTagsText(skill.conceptTags.join(', '));
    setCorePrinciple(skill.corePrinciple);
    setExplanation(skill.explanation);
    setStepsText(skill.howToSteps.join('\n'));
    setActionType(skill.actionType);
    setActionTarget(skill.actionTarget || 'dashboard');
    setTrainNotice('');
    setTrainError('');
    setActiveTab('train');
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrainNotice('');
    setTrainError('');

    if (
      !conceptTitle.trim() ||
      !corePrinciple.trim() ||
      !explanation.trim()
    ) {
      setTrainError(
        'Provide Concept Title, Core Principle, and Conceptual Explanation.'
      );
      return;
    }

    const token = await getAdminToken();
    if (!token) {
      setTrainError('Verified Admin sign-in is required to train CTRL Mind.');
      return;
    }

    setTrainBusy(true);
    try {
      const conceptTags = conceptTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const howToSteps = stepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiFetch('/api/admin/mind/skills', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingId || undefined,
          conceptTitle: conceptTitle.trim(),
          domain,
          conceptTags,
          corePrinciple: corePrinciple.trim(),
          explanation: explanation.trim(),
          howToSteps,
          actionType,
          actionTarget: actionType === 'none' ? undefined : actionTarget.trim(),
        }),
      });
      const data = await readApiJson<{
        ok?: boolean;
        skill?: MindSkill;
        error?: string;
      }>(res);
      if (!res.ok || !data.ok) {
        setTrainError(data.error || 'Could not save skill.');
      } else {
        setTrainNotice(
          editingId
            ? `Updated skill "${data.skill?.conceptTitle}".`
            : `CTRL Mind learned new skill "${data.skill?.conceptTitle}".`
        );
        onAuditEvent(
          'Trained CTRL Mind skill',
          data.skill?.conceptTitle || conceptTitle.trim()
        );
        resetForm();
        await loadAdminMindState();
        onSkillsChanged?.();
      }
    } catch {
      setTrainError('Unable to reach CTRL server while saving skill.');
    } finally {
      setTrainBusy(false);
    }
  };

  const handleDeleteSkill = async (skill: MindSkill) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(`/api/admin/mind/skills/${encodeURIComponent(skill.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    onAuditEvent('Removed CTRL Mind skill', skill.conceptTitle);
    await loadAdminMindState();
    onSkillsChanged?.();
  };

  const handlePromoteCandidate = async (cand: MindCandidateInsight) => {
    const token = await getAdminToken();
    if (!token) return;
    const res = await apiFetch(
      `/api/admin/mind/candidates/${encodeURIComponent(cand.id)}/promote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          conceptTitle: cand.topic,
          domain: 'Community Learned',
          corePrinciple: cand.insightText,
          explanation: cand.insightText,
          conceptTags: cand.concepts,
        }),
      }
    );
    const data = await readApiJson<{ ok?: boolean }>(res);
    if (res.ok && data.ok) {
      setTrainNotice(`Promoted "${cand.topic}" into CTRL Mind skills.`);
      onAuditEvent('Promoted chat insight to CTRL Mind', cand.topic);
      await loadAdminMindState();
      onSkillsChanged?.();
    }
  };

  const handleRejectCandidate = async (cand: MindCandidateInsight) => {
    const token = await getAdminToken();
    if (!token) return;
    await apiFetch(
      `/api/admin/mind/candidates/${encodeURIComponent(cand.id)}/reject`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    await loadAdminMindState();
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_neural_mind_1797187965248.jpg"
              alt="CTRL Mind conceptual intelligence neural core"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              CTRL Mind
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Unified conceptual intelligence ({activeSkills.length} active
              skills). Understands CTRL operations and learns from informative
              dialogue.
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'chat'
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Brain className="h-4 w-4" aria-hidden="true" />
              <span>CTRL Mind Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('train')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'train'
                  ? 'bg-[#7B61FF]/20 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                Train Mind
                {pendingCandidates.length > 0
                  ? ` (${pendingCandidates.length})`
                  : ''}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* CHAT VIEW */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Chat Thread */}
          <section className="lg:col-span-8 ctrl-glass rounded-2xl flex flex-col overflow-hidden border border-[#00E5FF]/20">
            <div className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Brain className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                <span className="text-xs font-mono text-slate-300">
                  CTRL Conceptual Reasoning Core · Active Context:{' '}
                  {conversationConcepts.length > 0
                    ? conversationConcepts.slice(0, 2).join(', ')
                    : 'General'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  clearStreamTimer();
                  setActiveStream(null);
                  setMessages((prev) => prev.slice(0, 1));
                  setConversationConcepts([]);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[540px] overflow-y-auto">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2.5 ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-[#00E5FF]/15 to-[#7B61FF]/20 border border-[#00E5FF]/30 text-white'
                        : 'bg-[#07101F] border border-white/10 text-slate-200'
                    }`}
                  >
                    {msg.role === 'ctrl' &&
                      msg.thinkingSteps &&
                      msg.thinkingSteps.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTraces((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#00E5FF]/80 hover:text-[#00E5FF] cursor-pointer"
                          >
                            <Brain className="h-3 w-3" aria-hidden="true" />
                            <span>
                              Thought through {msg.thinkingSteps.length} steps
                            </span>
                            {expandedTraces[msg.id] ? (
                              <ChevronUp className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>

                          {expandedTraces[msg.id] && (
                            <ul className="mt-2 rounded-xl border border-white/8 bg-[#050B14]/70 px-3 py-2 space-y-1 text-[11px] font-mono text-slate-400">
                              {msg.thinkingSteps.map((step, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="text-[#00E5FF]">✓</span>
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                    <p className="whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>

                    {msg.matchedConcepts && msg.matchedConcepts.length > 0 && (
                      <p className="text-[11px] font-mono text-slate-400 border-t border-white/8 pt-2">
                        Concepts: {msg.matchedConcepts.join(' · ')}
                      </p>
                    )}

                    {msg.learnedNote && (
                      <p className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                        <span>{msg.learnedNote}</span>
                      </p>
                    )}

                    {msg.suggestedAction && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRunMessageAction(msg)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#050B14] hover:opacity-90 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>{msg.suggestedAction.label}</span>
                        </button>
                        {executedMsgIds[msg.id] && (
                          <span className="text-xs font-mono text-emerald-300">
                            {executedMsgIds[msg.id]}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Active Thinking + Slow Word-by-Word Streaming Bubble */}
              {activeStream && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2.5 bg-[#07101F] border border-[#00E5FF]/35 text-slate-200 shadow-[0_0_24px_rgba(0,229,255,0.08)]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-xs font-mono text-[#00E5FF]">
                        <Brain
                          className="h-3.5 w-3.5 animate-pulse"
                          aria-hidden="true"
                        />
                        <span>
                          {activeStream.phase === 'thinking'
                            ? 'CTRL Mind is thinking...'
                            : 'CTRL Mind is writing...'}
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={finalizeActiveStream}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-0.5 text-[11px] font-mono text-slate-300 hover:border-[#00E5FF]/40 hover:text-white cursor-pointer"
                      >
                        <FastForward className="h-3 w-3" aria-hidden="true" />
                        <span>Show Full</span>
                      </button>
                    </div>

                    <ul className="rounded-xl border border-white/8 bg-[#050B14]/75 px-3 py-2 space-y-1 text-[11px] font-mono">
                      {activeStream.thinkingSteps
                        .slice(
                          0,
                          activeStream.phase === 'thinking'
                            ? activeStream.activeStepIdx + 1
                            : activeStream.thinkingSteps.length
                        )
                        .map((step, idx) => {
                          const isCurrent =
                            activeStream.phase === 'thinking' &&
                            idx === activeStream.activeStepIdx;
                          return (
                            <li
                              key={idx}
                              className={`flex items-start gap-2 ${
                                isCurrent ? 'text-[#00E5FF]' : 'text-slate-400'
                              }`}
                            >
                              <span>{isCurrent ? '◌' : '✓'}</span>
                              <span>{step}</span>
                            </li>
                          );
                        })}
                    </ul>

                    {activeStream.phase === 'streaming' && (
                      <p className="whitespace-pre-wrap break-words">
                        {activeStream.tokens
                          .slice(0, activeStream.revealedCount)
                          .join('')}
                        <span
                          className="inline-block w-1.5 h-4 ml-0.5 align-middle bg-[#00E5FF] animate-pulse"
                          aria-hidden="true"
                        />
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleChatSubmit}
              className="border-t border-white/8 p-4 space-y-3 bg-[#050B14]/60"
            >
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label htmlFor="ctrl-mind-input" className="sr-only">
                  Ask or teach CTRL Mind
                </label>
                <input
                  id="ctrl-mind-input"
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask conceptually (English / Roman Urdu), give a task, or share knowledge..."
                  className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={captureLearning}
                  onChange={(e) => setCaptureLearning(e.target.checked)}
                  className="rounded border-white/20 bg-[#07101F] text-[#00E5FF]"
                />
                <span>
                  Allow CTRL Mind to remember useful, non-sensitive concepts from
                  this conversation
                </span>
              </label>
            </form>
          </section>

          {/* Conceptual Prompts, Vision Alignment & Capabilities Sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="ctrl-glass rounded-2xl p-5 space-y-3 border border-[#7B61FF]/25">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-white font-semibold text-sm">
                  <Compass className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                  <span>CTRL 5-Pillar Vision Alignment</span>
                </div>
                <span className="text-[11px] font-mono text-[#00E5FF]">
                  Live
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Click any CTRL pillar to get live guidance from CTRL Mind.
              </p>
              <div className="space-y-2.5">
                {visionPillars.map((pillar) => (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => void sendPrompt(pillar.prompt)}
                    className="w-full text-left rounded-xl border border-white/8 bg-[#07101F] p-3 hover:border-[#00E5FF]/45 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">
                        {pillar.title}
                      </span>
                      <span className="font-mono text-[#00E5FF] tabular-nums">
                        {pillar.score}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#7B61FF]"
                        style={{ width: `${pillar.score}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 truncate">
                      {pillar.summary}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="ctrl-glass rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">
                Explore Concepts &amp; Actions
              </h2>
              <div className="space-y-2">
                {[
                  'Apne accounts, passwords aur 2FA codes CTRL me safe kaha save rakhe?',
                  'Laptop ko mobile ke saath confirmation popup aur 6-digit PIN se kaise connect kare?',
                  'App Security PIN lock kaise lagaye aur multi-account switch kaise kare?',
                  'What is my current workspace & security status?',
                  'Teach CTRL: Always use unique passwords and enable 2FA because password reuse causes cascading breaches.',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void sendPrompt(sample)}
                    className="w-full text-left rounded-xl border border-white/8 bg-[#07101F] px-3.5 py-2.5 text-xs text-slate-300 hover:border-[#00E5FF]/45 hover:text-white transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <div className="ctrl-glass rounded-2xl p-5 space-y-2 text-xs text-slate-400">
              <div className="flex items-center gap-2 text-white font-semibold">
                <BookOpen className="h-4 w-4 text-[#7B61FF]" aria-hidden="true" />
                <span>How CTRL Mind Works</span>
              </div>
              <p>
                • Thinks step-by-step first, then streams clear responses in
                English &amp; Roman Urdu across all CTRL modules.
              </p>
              <p>
                • Reads your real tasks, projects, 2FA coverage, Vault locks,
                and devices on demand.
              </p>
              <p>
                • Captures genuinely useful principles (blocking questions,
                spam, scripts, and secrets) into adaptive conceptual memory.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* ADMIN-ONLY TRAINING STUDIO */}
      {isAdmin && activeTab === 'train' && (
        <div className="space-y-8">
          {/* Teach / Edit Skill Form */}
          <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#7B61FF]/30 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  {editingId
                    ? 'Edit CTRL Mind Concept Skill'
                    : 'Teach CTRL Mind a New Skill'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Trained skills immediately power CTRL Mind&apos;s conceptual
                  reasoning across the platform.
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveSkill} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="mind-title"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Concept Title
                  </label>
                  <input
                    id="mind-title"
                    type="text"
                    value={conceptTitle}
                    onChange={(e) => setConceptTitle(e.target.value)}
                    placeholder="e.g. Zero-Trust Network Segmentation"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="mind-domain"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Domain
                  </label>
                  <select
                    id="mind-domain"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value as MindDomain)}
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="mind-tags"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Concept Tags / Synonyms (comma-separated)
                  </label>
                  <input
                    id="mind-tags"
                    type="text"
                    value={conceptTagsText}
                    onChange={(e) => setConceptTagsText(e.target.value)}
                    placeholder="firewall, vlan, zero-trust, network, isolation"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="mind-principle"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Core Principle (The &ldquo;Why&rdquo; / Mental Model)
                </label>
                <input
                  id="mind-principle"
                  type="text"
                  value={corePrinciple}
                  onChange={(e) => setCorePrinciple(e.target.value)}
                  placeholder="Why this concept matters in one clear sentence..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="mind-explanation"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Conceptual Explanation
                </label>
                <textarea
                  id="mind-explanation"
                  rows={3}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Deep explanation of how this works and connects with CTRL..."
                  className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="mind-steps"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Actionable Steps (one per line)
                  </label>
                  <textarea
                    id="mind-steps"
                    rows={3}
                    value={stepsText}
                    onChange={(e) => setStepsText(e.target.value)}
                    placeholder={'Step 1: ...\nStep 2: ...'}
                    className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="mind-action"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Linked CTRL Action
                    </label>
                    <select
                      id="mind-action"
                      value={actionType}
                      onChange={(e) =>
                        setActionType(e.target.value as MindActionType)
                      }
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                    >
                      <option value="none">Informational Only</option>
                      <option value="navigate">Open CTRL Module</option>
                      <option value="create-task">Suggest Creating Task</option>
                      <option value="create-note">Suggest Saving Note</option>
                      <option value="create-project">
                        Suggest Creating Project
                      </option>
                      <option value="run-audit">
                        Open Threat &amp; Crypto Lab
                      </option>
                    </select>
                  </div>

                  {actionType === 'navigate' && (
                    <div>
                      <label
                        htmlFor="mind-nav-target"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Target Section
                      </label>
                      <select
                        id="mind-nav-target"
                        value={actionTarget}
                        onChange={(e) => setActionTarget(e.target.value)}
                        className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                      >
                        {NAV_TARGETS.map((n) => (
                          <option key={n.value} value={n.value}>
                            {n.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {(actionType === 'create-task' ||
                    actionType === 'create-note' ||
                    actionType === 'create-project') && (
                    <div>
                      <label
                        htmlFor="mind-text-target"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Suggested Item Title / Text
                      </label>
                      <input
                        id="mind-text-target"
                        type="text"
                        value={actionTarget}
                        onChange={(e) => setActionTarget(e.target.value)}
                        placeholder="Pre-filled task, note, or project name..."
                        className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                  )}
                </div>
              </div>

              {trainError && (
                <p className="text-xs text-rose-400" role="alert">
                  {trainError}
                </p>
              )}
              {trainNotice && (
                <p className="text-xs font-mono text-emerald-400" role="status">
                  {trainNotice}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={trainBusy}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {trainBusy
                      ? 'Saving...'
                      : editingId
                        ? 'Save Skill Update'
                        : 'Teach CTRL Mind'}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* Chat-Learned Insights Queue */}
          <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Chat-Learned Insights Queue ({pendingCandidates.length} pending)
                </h2>
                <p className="text-xs text-slate-400">
                  Informative knowledge captured automatically from user
                  conversations. Approve useful insights to make them permanent
                  skills.
                </p>
              </div>
            </div>

            {pendingCandidates.length === 0 ? (
              <p className="text-sm text-slate-400 py-3 border-t border-white/8">
                No pending chat insights right now.
              </p>
            ) : (
              <ul className="divide-y divide-white/8 border-t border-white/8">
                {pendingCandidates.map((cand) => (
                  <li
                    key={cand.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-mono text-[#00E5FF]">
                        {cand.topic} · {cand.qualityReason}
                      </p>
                      <p className="text-sm text-white break-words">
                        {cand.insightText}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        Concepts: {cand.concepts.join(', ') || 'general'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handlePromoteCandidate(cand)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Promote</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRejectCandidate(cand)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-rose-300 hover:border-rose-500/35 cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Discard</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Active Trained & Built-in Skills Directory */}
          <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-base font-semibold text-white">
                CTRL Mind Knowledge Graph ({activeSkills.length} Skills)
              </h2>
              <input
                type="text"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Filter skills by concept or domain..."
                aria-label="Filter CTRL Mind skills"
                className="w-full sm:w-72 rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
              />
            </div>

            <ul className="divide-y divide-white/8 border-t border-white/8">
              {filteredAdminSkills.map((skill) => (
                <li
                  key={skill.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-white">
                      {skill.conceptTitle}{' '}
                      <span className="text-xs font-mono text-[#7B61FF] ml-2">
                        {skill.domain} · {skill.source}
                      </span>
                    </p>
                    <p className="text-xs text-slate-300">
                      {skill.corePrinciple}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      Tags: {skill.conceptTags.join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditSkill(skill)}
                      aria-label={`Edit skill ${skill.conceptTitle}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-[#00E5FF] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSkill(skill)}
                      aria-label={`Delete skill ${skill.conceptTitle}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/12 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
};
