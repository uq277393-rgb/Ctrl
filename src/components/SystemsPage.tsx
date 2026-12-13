import React, { useState } from 'react';
import { Cpu, Wrench, Code2, Terminal } from 'lucide-react';
import type {
  InAppViewerTarget,
  ManagedDevice,
  SystemConnector,
} from '../types';
import { SystemControlPage } from './SystemControlPage';
import { ToolsPage } from './ToolsPage';
import { DeveloperHubPage } from './DeveloperHubPage';
import { RemoteGatewayPage } from './RemoteGatewayPage';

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
  adminEmail: string;
  sessionKey: string;
  operatorName: string;
  getAdminToken: () => Promise<string | null>;
  getUserToken: () => Promise<string | null>;
  onAuditEvent?: (action: string, detail: string) => void;
  onOpenInApp?: (target: InAppViewerTarget) => void;
  onComposeEmail?: (recipient: string) => void;
  initialTab?: 'devices' | 'gateway' | 'connectors' | 'developer';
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
  adminEmail,
  sessionKey,
  operatorName,
  getAdminToken,
  getUserToken,
  onAuditEvent,
  onOpenInApp,
  onComposeEmail,
  initialTab = 'devices',
}) => {
  const [tab, setTab] = useState<'devices' | 'gateway' | 'connectors' | 'developer'>(
    initialTab
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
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
          <span>Device Control</span>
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
        </button>
      </div>

      {tab === 'devices' ? (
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
        <RemoteGatewayPage
          sessionKey={sessionKey}
          operatorName={operatorName}
          getUserToken={getUserToken}
          onAuditEvent={onAuditEvent}
        />
      ) : tab === 'connectors' ? (
        <ToolsPage onOpenInApp={onOpenInApp} />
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
