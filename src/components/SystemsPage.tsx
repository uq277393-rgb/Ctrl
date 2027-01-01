import React, { useState } from 'react';
import {
  Smartphone,
  MessageSquare,
  Cpu,
  Wrench,
  Code2,
  Terminal,
  Lock,
  Users,
} from 'lucide-react';
import type {
  DetectedDeviceMode,
  InAppViewerTarget,
  ManagedDevice,
  MembershipTier,
  SyncedAppChannel,
  SystemConnector,
} from '../types';
import { MyMobileControlPage } from './MyMobileControlPage';
import { DeviceChatSyncPage } from './DeviceChatSyncPage';
import { SystemControlPage } from './SystemControlPage';
import { ToolsPage } from './ToolsPage';
import { DeveloperHubPage } from './DeveloperHubPage';
import { RemoteGatewayPage } from './RemoteGatewayPage';
import { TeamWorkspacePanel } from './TeamWorkspacePanel';
import { MembershipLockGate } from './MembershipLockGate';

type SystemsTab =
  | 'mobile-robot'
  | 'chat-sync'
  | 'devices'
  | 'gateway'
  | 'team'
  | 'connectors'
  | 'developer';

interface SystemsPageProps {
  devices: ManagedDevice[];
  onAddDevice: (device: Omit<ManagedDevice, 'id' | 'createdAt'>) => void;
  onDeleteDevice: (id: string) => void;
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
  isAdmin: boolean;
  tier: MembershipTier;
  localMobileOnlyMode: boolean;
  isGoogleSignedIn: boolean;
  deviceRefreshNonce: number;
  chatRefreshNonce?: number;
  adminEmail: string;
  sessionKey: string;
  currentMode?: DetectedDeviceMode;
  deviceSummary?: string;
  lastConnectResolved?: { requestId: string; status: string; deviceName?: string } | null;
  operatorName: string;
  getAdminToken: () => Promise<string | null>;
  getUserToken: () => Promise<string | null>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onAuditEvent?: (action: string, detail: string) => void;
  onOpenInApp?: (target: InAppViewerTarget) => void;
  onComposeEmail?: (recipient: string) => void;
  onNavigateMembership: () => void;
  initialTab?: SystemsTab;
}

export const SystemsPage: React.FC<SystemsPageProps> = ({
  devices,
  onAddDevice,
  onDeleteDevice,
  connectors,
  onAddConnector,
  onDeleteConnector,
  onUpdateConnectorResult,
  isAdmin,
  tier,
  localMobileOnlyMode,
  isGoogleSignedIn,
  deviceRefreshNonce,
  chatRefreshNonce = 0,
  adminEmail,
  sessionKey,
  currentMode = 'desktop',
  deviceSummary = 'Web Browser',
  lastConnectResolved = null,
  operatorName,
  getAdminToken,
  getUserToken,
  getAuthHeaders,
  onAuditEvent,
  onOpenInApp,
  onComposeEmail,
  onNavigateMembership,
  initialTab = 'mobile-robot',
}) => {
  const [tab, setTab] = useState<SystemsTab>(initialTab);
  const [chatAppSeed, setChatAppSeed] = useState<SyncedAppChannel | 'all'>('all');
  const proLocked = localMobileOnlyMode && !isAdmin && tier === 'local';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
          <img
            src="/src/assets/images/ctrl_universal_nexus_1797187966460.jpg"
            alt="CTRL universal systems nexus connecting mobile, desktop, servers, and APIs"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Mobile Robot &amp; Core Systems
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Pair and operate your personal mobile robot &amp; apps, manage local
            devices, and access SSH, MQTT, and REST API gateways.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
        <button
          type="button"
          onClick={() => setTab('mobile-robot')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'mobile-robot'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          <span>My Mobile Robot</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setChatAppSeed('all');
            setTab('chat-sync');
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'chat-sync'
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          <span>App &amp; Chat Sync</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('devices')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'devices'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Cpu className="h-4 w-4" aria-hidden="true" />
          <span>Local Device Control</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('gateway')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'gateway'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Terminal className="h-4 w-4" aria-hidden="true" />
          <span>SSH &amp; IoT Gateway</span>
          {proLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
        </button>

        <button
          type="button"
          onClick={() => setTab('team')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'team'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Company Team (RBAC)</span>
          {proLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
        </button>

        <button
          type="button"
          onClick={() => setTab('connectors')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'connectors'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Wrench className="h-4 w-4" aria-hidden="true" />
          <span>Connectors &amp; Tools</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('developer')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'developer'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Code2 className="h-4 w-4" aria-hidden="true" />
          <span>Developer &amp; APIs</span>
          {proLocked && <Lock className="h-3 w-3 text-[#7B61FF]" />}
        </button>
      </div>

      {tab === 'mobile-robot' ? (
        <MyMobileControlPage
          tier={tier}
          isGoogleSignedIn={isGoogleSignedIn}
          deviceRefreshNonce={deviceRefreshNonce}
          sessionKey={sessionKey}
          currentMode={currentMode}
          deviceSummary={deviceSummary}
          lastConnectResolved={lastConnectResolved}
          getAuthHeaders={getAuthHeaders}
          onAuditEvent={onAuditEvent}
          onUpgradeClick={onNavigateMembership}
          onOpenChatSync={(appKey) => {
            setChatAppSeed(appKey || 'all');
            setTab('chat-sync');
          }}
        />
      ) : tab === 'chat-sync' ? (
        <DeviceChatSyncPage
          key={chatAppSeed}
          deviceRefreshNonce={deviceRefreshNonce}
          chatRefreshNonce={chatRefreshNonce}
          getAuthHeaders={getAuthHeaders}
          onAuditEvent={onAuditEvent}
          onGoToMobilePairing={() => setTab('mobile-robot')}
          initialAppFilter={chatAppSeed}
        />
      ) : tab === 'devices' ? (
        <SystemControlPage
          devices={devices}
          onAddDevice={onAddDevice}
          onDeleteDevice={onDeleteDevice}
          isAdmin={isAdmin}
          adminEmail={adminEmail}
          getAdminToken={getAdminToken}
          onAuditEvent={onAuditEvent}
          onOpenInApp={onOpenInApp}
          onComposeEmail={onComposeEmail}
        />
      ) : tab === 'gateway' ? (
        proLocked ? (
          <MembershipLockGate
            featureName="SSH & IoT Gateway"
            description="Live Web-SSH remote Linux server shells and MQTT IoT device bridges require Pro Membership or Admin approval."
            onUpgradeClick={onNavigateMembership}
            onMobileControlClick={() => setTab('mobile-robot')}
          />
        ) : (
          <RemoteGatewayPage
            sessionKey={sessionKey}
            operatorName={operatorName}
            getUserToken={getUserToken}
            onAuditEvent={onAuditEvent}
          />
        )
      ) : tab === 'team' ? (
        proLocked ? (
          <MembershipLockGate
            featureName="Company Team Workspace & RBAC"
            description="Multi-role Company Team access (Admin, Operator, Viewer) for organizations is unlocked with Personal Pro, Company Enterprise, or Admin."
            onUpgradeClick={onNavigateMembership}
            onMobileControlClick={() => setTab('mobile-robot')}
          />
        ) : (
          <TeamWorkspacePanel
            getAuthHeaders={getAuthHeaders}
            onAuditEvent={onAuditEvent}
          />
        )
      ) : tab === 'connectors' ? (
        <ToolsPage
          onOpenInApp={onOpenInApp}
          onSwitchSystemsTab={setTab}
        />
      ) : proLocked ? (
        <MembershipLockGate
          featureName="Developer & REST APIs"
          description="Live server-side HTTPS API probing and developer endpoint connectors require Pro Membership."
          onUpgradeClick={onNavigateMembership}
          onMobileControlClick={() => setTab('mobile-robot')}
        />
      ) : (
        <DeveloperHubPage
          connectors={connectors}
          onAddConnector={onAddConnector}
          onDeleteConnector={onDeleteConnector}
          onUpdateConnectorResult={onUpdateConnectorResult}
          getUserToken={getUserToken}
          onAuditEvent={onAuditEvent}
        />
      )}
    </div>
  );
};
