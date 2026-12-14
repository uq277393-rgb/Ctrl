import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Trash2,
  CheckSquare,
  Square,
  ExternalLink,
  FolderKanban,
  X,
} from 'lucide-react';
import type {
  InAppViewerTarget,
  ProjectItem,
  ProjectStatus,
} from '../types';

interface ProjectsPageProps {
  projects: ProjectItem[];
  onAddProject: (
    data: Omit<ProjectItem, 'id' | 'milestones' | 'createdAt'>
  ) => void;
  onUpdateStatus: (id: string, status: ProjectStatus) => void;
  onDeleteProject: (id: string) => void;
  onAddMilestone: (projectId: string, title: string) => void;
  onToggleMilestone: (projectId: string, milestoneId: string) => void;
  onDeleteMilestone: (projectId: string, milestoneId: string) => void;
  onOpenInApp?: (target: InAppViewerTarget) => void;
}

const STATUSES: ProjectStatus[] = ['Planning', 'Active', 'Review', 'Completed'];

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  onAddProject,
  onUpdateStatus,
  onDeleteProject,
  onAddMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onOpenInApp,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Software');
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [deadline, setDeadline] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>(
    'All'
  );
  const [milestoneInputs, setMilestoneInputs] = useState<
    Record<string, string>
  >({});

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesStatus =
        statusFilter === 'All' || p.status === statusFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [projects, searchQuery, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Enter a project name.');
      return;
    }
    onAddProject({
      name: name.trim(),
      category: category.trim() || 'General',
      status,
      deadline,
      url: url.trim(),
      description: description.trim(),
    });
    setName('');
    setCategory('Software');
    setStatus('Active');
    setDeadline('');
    setUrl('');
    setDescription('');
    setFormError('');
    setShowForm(false);
  };

  const handleAddMilestoneSubmit = (
    e: React.FormEvent,
    projectId: string
  ) => {
    e.preventDefault();
    const val = (milestoneInputs[projectId] || '').trim();
    if (!val) return;
    onAddMilestone(projectId, val);
    setMilestoneInputs((prev) => ({ ...prev, [projectId]: '' }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_projects_blueprint_1797273650079.jpg"
              alt="CTRL futuristic holographic projects architecture blueprint"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Projects Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Manage active projects, track milestones, monitor completion, and
              launch linked repositories.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-5 py-2.5 text-sm font-semibold text-[#050B14] transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          {showForm ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Project</span>
            </>
          )}
        </button>
      </div>

      {/* Add Project Form */}
      {showForm && (
        <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/25">
          <h2 className="text-lg font-semibold text-white mb-4">
            Create Project
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="proj-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Project Name
                </label>
                <input
                  id="proj-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="e.g. CTRL Mobile Companion, Client Website..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-category"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Category
                </label>
                <input
                  id="proj-category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Software, Security, Business..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-status"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Status
                </label>
                <select
                  id="proj-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="proj-deadline"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Target Date (Optional)
                </label>
                <input
                  id="proj-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-url"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Repository / Live URL (Optional)
                </label>
                <input
                  id="proj-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="proj-desc"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Scope &amp; Notes
              </label>
              <textarea
                id="proj-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key goals, deliverables, or client requirements..."
                className="w-full resize-y rounded-xl bg-[#07101F] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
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
                className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#00E5FF] px-5 py-2 text-sm font-semibold text-[#050B14] hover:opacity-90 cursor-pointer"
              >
                Save Project
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Filter */}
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
            placeholder="Search projects..."
            aria-label="Search projects"
            className="w-full rounded-xl bg-[#0A1322] border border-white/10 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8"
          role="group"
          aria-label="Filter projects by status"
        >
          {(['All', ...STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === s
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Projects List */}
      {filteredProjects.length === 0 ? (
        <div className="ctrl-glass rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-full max-w-xs overflow-hidden rounded-xl border border-[#00E5FF]/20 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_projects_blueprint_1797273650079.jpg"
              alt="Future project blueprint visualization"
              referrerPolicy="no-referrer"
              className="h-36 w-full object-cover opacity-90"
            />
          </div>
          <div className="space-y-1.5">
            <FolderKanban
              className="h-6 w-6 text-[#00E5FF] mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-200">
              {projects.length === 0
                ? 'No projects created yet.'
                : 'No projects match your filter.'}
            </p>
            <p className="text-xs text-slate-400">
              Click &quot;New Project&quot; above or type{' '}
              <code className="text-[#00E5FF]">project App Launch</code> in the
              Command Center.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {filteredProjects.map((project) => {
            const totalM = project.milestones.length;
            const doneM = project.milestones.filter((m) => m.done).length;
            const pct = totalM > 0 ? Math.round((doneM / totalM) * 100) : 0;

            return (
              <article
                key={project.id}
                className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span className="font-mono text-[#00E5FF]">
                        {project.category}
                      </span>
                      {project.deadline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Due {project.deadline}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-white break-words">
                      {project.name}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={project.status}
                      onChange={(e) =>
                        onUpdateStatus(
                          project.id,
                          e.target.value as ProjectStatus
                        )
                      }
                      aria-label={`Status for ${project.name}`}
                      className="rounded-lg bg-[#07101F] border border-white/12 px-2.5 py-1.5 text-xs font-medium text-slate-200 outline-none focus:border-[#00E5FF]"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    {project.url && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInApp?.({
                            title: project.name,
                            url: project.url,
                            category: project.category || 'Project Workspace',
                            description: project.description,
                          })
                        }
                        aria-label={`Open ${project.name} inside CTRL`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteProject(project.id)}
                      aria-label={`Delete project ${project.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/12 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {project.description && (
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {project.description}
                  </p>
                )}

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Milestones</span>
                    <span className="font-mono text-[#00E5FF] tabular-nums">
                      {doneM}/{totalM} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Milestones List & Add */}
                <div className="pt-2 border-t border-white/8 space-y-3">
                  <form
                    onSubmit={(e) => handleAddMilestoneSubmit(e, project.id)}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={milestoneInputs[project.id] || ''}
                      onChange={(e) =>
                        setMilestoneInputs((prev) => ({
                          ...prev,
                          [project.id]: e.target.value,
                        }))
                      }
                      placeholder="Add milestone..."
                      aria-label={`Add milestone to ${project.name}`}
                      className="flex-1 min-w-0 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-2 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer whitespace-nowrap"
                    >
                      Add
                    </button>
                  </form>

                  {project.milestones.length > 0 && (
                    <ul className="divide-y divide-white/6">
                      {project.milestones.map((ms) => (
                        <li
                          key={ms.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={ms.done}
                            onClick={() =>
                              onToggleMilestone(project.id, ms.id)
                            }
                            className="flex flex-1 min-w-0 items-center gap-2.5 text-left text-xs cursor-pointer"
                          >
                            {ms.done ? (
                              <CheckSquare
                                className="h-4 w-4 shrink-0 text-[#00E5FF]"
                                aria-hidden="true"
                              />
                            ) : (
                              <Square
                                className="h-4 w-4 shrink-0 text-slate-500"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className={
                                ms.done
                                  ? 'line-through text-slate-500'
                                  : 'text-slate-200'
                              }
                            >
                              {ms.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDeleteMilestone(project.id, ms.id)
                            }
                            aria-label={`Delete milestone ${ms.title}`}
                            className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
