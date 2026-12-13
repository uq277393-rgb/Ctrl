import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Terminal,
  Copy,
  Check,
  ShieldCheck,
  Play,
  BookmarkPlus,
  XCircle,
  Search,
} from 'lucide-react';
import { CYBER_COURSES } from '../data/cyberCourses';
import type { CyberCourseModule, VaultCategory } from '../types';

interface CoursesPageProps {
  completedModuleIds: string[];
  onToggleComplete: (moduleId: string) => void;
  onSaveToVault: (title: string, category: VaultCategory, text: string) => void;
  selectedModuleId?: string | null;
  onSelectModule?: (moduleId: string | null) => void;
}

type LevelFilter = 'All' | 'Beginner' | 'Intermediate' | 'Advanced';

export const CoursesPage: React.FC<CoursesPageProps> = ({
  completedModuleIds,
  onToggleComplete,
  onSaveToVault,
  selectedModuleId,
  onSelectModule,
}) => {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    null
  );
  const activeModuleId =
    selectedModuleId !== undefined ? selectedModuleId : internalSelectedId;
  const setActiveModuleId = (id: string | null) => {
    if (onSelectModule) {
      onSelectModule(id);
    } else {
      setInternalSelectedId(id);
    }
  };

  const [levelFilter, setLevelFilter] = useState<LevelFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [executedCommands, setExecutedCommands] = useState<
    Record<string, boolean>
  >({});
  const [copiedCmdId, setCopiedCmdId] = useState<string | null>(null);
  const [savedCmdId, setSavedCmdId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const activeModule: CyberCourseModule | undefined = useMemo(
    () => CYBER_COURSES.find((m) => m.id === activeModuleId),
    [activeModuleId]
  );

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CYBER_COURSES.filter((mod) => {
      const matchesLevel = levelFilter === 'All' || mod.level === levelFilter;
      const matchesQuery =
        !q ||
        mod.title.toLowerCase().includes(q) ||
        mod.track.toLowerCase().includes(q) ||
        mod.summary.toLowerCase().includes(q);
      return matchesLevel && matchesQuery;
    });
  }, [levelFilter, searchQuery]);

  const completionPercent = Math.round(
    (completedModuleIds.length / CYBER_COURSES.length) * 100
  );

  const handleCopyCommand = async (id: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedCmdId(id);
      window.setTimeout(() => {
        setCopiedCmdId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveCommandToVault = (
    id: string,
    title: string,
    command: string
  ) => {
    onSaveToVault(title, 'Command', command);
    setSavedCmdId(id);
    window.setTimeout(() => {
      setSavedCmdId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  if (activeModule) {
    const isCompleted = completedModuleIds.includes(activeModule.id);

    return (
      <div className="space-y-6">
        {/* Back & Complete Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveModuleId(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-[#00E5FF] transition-colors cursor-pointer self-start whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>All Cybersecurity Modules</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleComplete(activeModule.id)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto ${
              isCompleted
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/20'
                : 'bg-[#00E5FF] text-[#050B14] hover:opacity-90'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {isCompleted ? 'Completed' : 'Mark Module Complete'}
            </span>
          </button>
        </div>

        {/* Module Overview Banner */}
        <section className="ctrl-glass rounded-2xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span className="font-mono text-[#00E5FF]">
              Module 0{activeModule.moduleNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeModule.track}</span>
            <span aria-hidden="true">·</span>
            <span>{activeModule.level}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{activeModule.duration}</span>
          </div>

          <h1 className="mt-2.5 text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
            {activeModule.title}
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
            {activeModule.summary}
          </p>
        </section>

        {/* Core Concepts + Defense Checklist */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <section className="ctrl-glass rounded-2xl p-6 lg:col-span-2 space-y-5">
            <h2 className="text-lg font-semibold text-white">Core Concepts</h2>
            <div className="divide-y divide-white/8">
              {activeModule.keyConcepts.map((concept, idx) => (
                <div key={idx} className="py-4 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-semibold text-[#00E5FF]">
                    {idx + 1}. {concept.heading}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                    {concept.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="ctrl-glass rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-5 w-5 text-emerald-400"
                aria-hidden="true"
              />
              <h2 className="text-lg font-semibold text-white">
                Defense Checklist
              </h2>
            </div>
            <ul className="space-y-3">
              {activeModule.defenseChecklist.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-slate-300 leading-relaxed"
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-400 mt-1"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Interactive Command Lab */}
        <section className="ctrl-glass rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-5 w-5 text-[#7B61FF]" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Hands-On Command Lab
                </h2>
                <p className="text-xs text-slate-400">
                  Run lab commands to inspect sample output or save them to your
                  Cyber Vault.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {activeModule.commands.map((cmd) => {
              const hasRun = !!executedCommands[cmd.id];
              const isCopied = copiedCmdId === cmd.id;
              const isSaved = savedCmdId === cmd.id;

              return (
                <div
                  key={cmd.id}
                  className="rounded-xl border border-white/10 bg-[#060E1A] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-400 mb-1">
                        {cmd.purpose}
                      </p>
                      <code className="block font-mono text-sm text-[#00E5FF] break-all">
                        $ {cmd.command}
                      </code>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExecutedCommands((prev) => ({
                            ...prev,
                            [cmd.id]: !prev[cmd.id],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{hasRun ? 'Hide Output' : 'Run Demo'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyCommand(cmd.id, cmd.command)}
                        aria-label="Copy command"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/8 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="h-3.5 w-3.5 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleSaveCommandToVault(
                            cmd.id,
                            `${activeModule.track}: ${cmd.purpose.slice(0, 42)}`,
                            cmd.command
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#7B61FF]/50 hover:text-[#7B61FF] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <BookmarkPlus
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{isSaved ? 'Saved to Vault' : 'Save'}</span>
                      </button>
                    </div>
                  </div>

                  {hasRun && (
                    <pre className="mt-2 overflow-x-auto rounded-lg border border-white/8 bg-[#040810] p-3.5 font-mono text-xs text-slate-300 leading-relaxed">
                      {cmd.sampleOutput}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Knowledge Check Quiz */}
        <section className="ctrl-glass rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Knowledge Check
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select an answer to verify your understanding.
            </p>
          </div>

          <div className="space-y-6">
            {activeModule.quiz.map((q, qIdx) => {
              const selectedOption = quizAnswers[q.id];
              const hasAnswered = selectedOption !== undefined;
              const isCorrect = selectedOption === q.correctIndex;

              return (
                <div
                  key={q.id}
                  className="border-t border-white/8 pt-5 first:border-none first:pt-0 space-y-3"
                >
                  <p className="text-sm font-semibold text-white">
                    {qIdx + 1}. {q.question}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => {
                      const isThisSelected = selectedOption === oIdx;
                      const isThisCorrect = oIdx === q.correctIndex;

                      let btnStyle =
                        'border-white/10 bg-[#07101F] text-slate-200 hover:border-[#00E5FF]/40';
                      if (hasAnswered) {
                        if (isThisCorrect) {
                          btnStyle =
                            'border-emerald-500/50 bg-emerald-500/12 text-emerald-200';
                        } else if (isThisSelected) {
                          btnStyle =
                            'border-rose-500/50 bg-rose-500/12 text-rose-200';
                        } else {
                          btnStyle =
                            'border-white/6 bg-[#07101F]/60 text-slate-400';
                        }
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() =>
                            setQuizAnswers((prev) => ({
                              ...prev,
                              [q.id]: oIdx,
                            }))
                          }
                          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer ${btnStyle}`}
                        >
                          <span>{opt}</span>
                          {hasAnswered && isThisCorrect && (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-emerald-400"
                              aria-hidden="true"
                            />
                          )}
                          {hasAnswered && isThisSelected && !isThisCorrect && (
                            <XCircle
                              className="h-4 w-4 shrink-0 text-rose-400"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {hasAnswered && (
                    <p
                      className={`text-xs leading-relaxed ${
                        isCorrect ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {isCorrect ? 'Correct: ' : 'Explanation: '}
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Course Progress */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Cybersecurity Courses
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Interactive lessons, terminal command labs, and knowledge checks.
          </p>
        </div>

        <div className="ctrl-glass rounded-xl px-4 py-3 min-w-[240px]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400">Course Progress</span>
            <span className="font-mono text-[#00E5FF] tabular-nums">
              {completedModuleIds.length}/{CYBER_COURSES.length} ({completionPercent}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-white/8 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search courses or topics..."
            aria-label="Search cybersecurity courses"
            className="w-full rounded-xl bg-[#0A1322] border border-white/10 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/15"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8"
          role="group"
          aria-label="Filter courses by difficulty"
        >
          {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map(
            (lvl) => {
              const active = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              );
            }
          )}
        </div>
      </div>

      {/* Course Grid */}
      {filteredModules.length === 0 ? (
        <div className="ctrl-glass rounded-2xl p-12 text-center">
          <p className="text-sm text-slate-300">
            No modules match your current filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredModules.map((mod) => {
            const isDone = completedModuleIds.includes(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModuleId(mod.id)}
                className="ctrl-glass ctrl-glass-hover flex flex-col justify-between rounded-2xl p-5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#00E5FF] tabular-nums">
                      Module 0{mod.moduleNumber} · {mod.track}
                    </span>
                    {isDone && (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Done</span>
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-white leading-snug">
                    {mod.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed line-clamp-3">
                    {mod.summary}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-white/8 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {mod.level} · <span className="tabular-nums">{mod.duration}</span>
                  </span>
                  <span className="font-medium text-[#00E5FF]">
                    Open Lesson →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
