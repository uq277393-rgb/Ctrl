import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Building2,
  UserPlus,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { apiUrl } from '../utils/api';
import type {
  TeamMembershipSummary,
  TeamRole,
  TeamWorkspaceRecord,
} from '../types';

interface TeamWorkspacePanelProps {
  getAuthHeaders: () => Promise<Record<string, string>>;
  onAuditEvent?: (action: string, detail: string) => void;
}

export const TeamWorkspacePanel: React.FC<TeamWorkspacePanelProps> = ({
  getAuthHeaders,
  onAuditEvent,
}) => {
  const [workspace, setWorkspace] = useState<TeamWorkspaceRecord | null>(null);
  const [memberOf, setMemberOf] = useState<TeamMembershipSummary[]>([]);
  const [orgInput, setOrgInput] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('operator');
  const [loading, setLoading] = useState(true);
  const [savingOrg, setSavingOrg] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadTeam = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/team'), { headers });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        workspace?: TeamWorkspaceRecord;
        memberOf?: TeamMembershipSummary[];
      };
      if (res.ok && data.ok && data.workspace) {
        setWorkspace(data.workspace);
        setOrgInput(data.workspace.organizationName);
        setMemberOf(data.memberOf || []);
        setErrorMsg('');
      } else {
        setErrorMsg(data.error || 'Could not load team workspace.');
      }
    } catch {
      setErrorMsg('Unable to reach CTRL server for Team RBAC.');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = orgInput.trim();
    if (cleaned.length < 2) {
      setErrorMsg('Organization name must be at least 2 characters.');
      return;
    }
    setSavingOrg(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/team/organization'), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationName: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        workspace?: TeamWorkspaceRecord;
      };
      if (res.ok && data.ok && data.workspace) {
        setWorkspace(data.workspace);
        setStatusMsg(`Organization saved as "${data.workspace.organizationName}".`);
        onAuditEvent?.('Updated Company Team Organization', cleaned);
      } else {
        setErrorMsg(data.error || 'Could not save organization name.');
      }
    } catch {
      setErrorMsg('Network error saving organization.');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const handle = inviteEmail.trim();
    if (handle.length < 3) {
      setErrorMsg('Enter a teammate Google email or operator handle.');
      return;
    }
    setAddingMember(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(apiUrl('/api/team/members'), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emailOrHandle: handle,
          displayName: inviteName.trim() || handle,
          role: inviteRole,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        workspace?: TeamWorkspaceRecord;
      };
      if (res.ok && data.ok && data.workspace) {
        setWorkspace(data.workspace);
        setInviteEmail('');
        setInviteName('');
        setStatusMsg(`Added ${handle} with ${inviteRole.toUpperCase()} role.`);
        onAuditEvent?.('Added Company Team Member', `${handle} (${inviteRole})`);
      } else {
        setErrorMsg(data.error || 'Could not add team member.');
      }
    } catch {
      setErrorMsg('Network error adding teammate.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRoleChange = async (memberId: string, nextRole: TeamRole) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/team/members/${encodeURIComponent(memberId)}/role`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        workspace?: TeamWorkspaceRecord;
      };
      if (res.ok && data.ok && data.workspace) {
        setWorkspace(data.workspace);
        setStatusMsg(`Updated teammate role to ${nextRole.toUpperCase()}.`);
        onAuditEvent?.('Updated Team RBAC Role', `${memberId} -> ${nextRole}`);
      } else {
        setErrorMsg(data.error || 'Could not update role.');
      }
    } catch {
      setErrorMsg('Network error updating teammate role.');
    }
  };

  const handleRemoveMember = async (memberId: string, label: string) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/team/members/${encodeURIComponent(memberId)}`, {
        method: 'DELETE',
        headers,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        workspace?: TeamWorkspaceRecord;
      };
      if (res.ok && data.ok && data.workspace) {
        setWorkspace(data.workspace);
        setStatusMsg(`Removed ${label} from organization.`);
        onAuditEvent?.('Removed Team Member', label);
      } else {
        setErrorMsg(data.error || 'Could not remove team member.');
      }
    } catch {
      setErrorMsg('Network error removing teammate.');
    }
  };

  if (loading) {
    return (
      <div className="ctrl-glass rounded-2xl p-8 text-center text-sm text-slate-400">
        Loading Company Team RBAC workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Role Matrix */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 border border-[#00E5FF]/20 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35">
              <Users className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-white">
                Company Team Workspace &amp; Role Control (RBAC)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Assign structured Admin, Operator, or Viewer permissions across
                your organization at zero extra cost.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadTeam()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Role Legend */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] p-3.5">
            <p className="font-semibold text-[#00E5FF]">Admin Role</p>
            <p className="mt-1 text-slate-400">
              Full governance, teammate invites, device revocation, SSH/MQTT, and
              security policy changes.
            </p>
          </div>
          <div className="rounded-xl border border-[#7B61FF]/25 bg-[#07101F] p-3.5">
            <p className="font-semibold text-[#7B61FF]">Operator Role</p>
            <p className="mt-1 text-slate-400">
              Control paired devices, run 24/7 workflows, execute webhooks, and
              manage operational projects.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-[#07101F] p-3.5">
            <p className="font-semibold text-emerald-300">Viewer Role</p>
            <p className="mt-1 text-slate-400">
              Read-only access to live telemetry graphs, audit logs, and device
              health statuses.
            </p>
          </div>
        </div>

        {statusMsg && (
          <p className="flex items-center gap-2 text-xs font-mono text-emerald-300" role="status">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </p>
        )}

        {errorMsg && (
          <p className="text-xs font-mono text-rose-400" role="alert">
            {errorMsg}
          </p>
        )}

        {/* Organization Name Form */}
        <form
          onSubmit={handleSaveOrg}
          className="flex flex-col sm:flex-row gap-2.5 border-t border-white/10 pt-4"
        >
          <div className="relative flex-1">
            <Building2
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={orgInput}
              onChange={(e) => setOrgInput(e.target.value)}
              placeholder="Organization / Company Name..."
              aria-label="Organization name"
              className="w-full rounded-xl bg-[#07101F] border border-white/10 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
            />
          </div>
          <button
            type="submit"
            disabled={savingOrg}
            className="rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {savingOrg ? 'Saving...' : 'Save Organization'}
          </button>
        </form>
      </section>

      {/* Invite / Add Team Member */}
      <section className="ctrl-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
            <span>
              Team Roster ({workspace?.members.length || 0} / 50)
            </span>
          </h3>
          {workspace && (
            <span className="text-xs font-mono text-slate-400">
              {workspace.organizationName}
            </span>
          )}
        </div>

        <form
          onSubmit={handleAddMember}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <input
            type="text"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="Teammate email (e.g. ops@company.com)"
            aria-label="Teammate email or handle"
            className="sm:col-span-5 rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
          />
          <input
            type="text"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Full name / title"
            aria-label="Teammate display name"
            className="sm:col-span-3 rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as TeamRole)}
            aria-label="Assign RBAC role"
            className="sm:col-span-2 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-sm text-slate-200 outline-none focus:border-[#00E5FF]"
          >
            <option value="admin">Admin</option>
            <option value="operator">Operator</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            disabled={addingMember}
            className="sm:col-span-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {addingMember ? 'Adding...' : 'Add Member'}
          </button>
        </form>

        {!workspace || workspace.members.length === 0 ? (
          <div className="rounded-xl border border-white/8 bg-[#07101F] p-6 text-center text-xs text-slate-400">
            No teammates added yet. Add an Admin, Operator, or Viewer above to
            build your company roster.
          </div>
        ) : (
          <div className="divide-y divide-white/8 border-t border-white/8">
            {workspace.members.map((member) => (
              <div
                key={member.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {member.displayName}
                  </p>
                  <p className="text-xs font-mono text-slate-400 truncate">
                    {member.emailOrHandle} ·{' '}
                    <span className="text-emerald-400">{member.status}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={member.role}
                    onChange={(e) =>
                      void handleRoleChange(member.id, e.target.value as TeamRole)
                    }
                    aria-label={`Change role for ${member.displayName}`}
                    className="rounded-lg bg-[#07101F] border border-white/12 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-[#00E5FF]"
                  >
                    <option value="admin">Admin</option>
                    <option value="operator">Operator</option>
                    <option value="viewer">Viewer</option>
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      void handleRemoveMember(member.id, member.displayName)
                    }
                    aria-label={`Remove ${member.displayName}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Organizations I Belong To */}
      {memberOf.length > 0 && (
        <section className="ctrl-glass rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
            <span>Organizations You Belong To ({memberOf.length})</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {memberOf.map((org, idx) => (
              <div
                key={`${org.organizationName}-${idx}`}
                className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    {org.organizationName}
                  </p>
                  <p className="text-xs text-slate-400">
                    Owner: {org.ownerDisplayName}
                  </p>
                </div>
                <span className="rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-2.5 py-1 text-xs font-mono text-[#00E5FF] uppercase">
                  {org.role}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
