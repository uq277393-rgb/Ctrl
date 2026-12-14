import React, { useState, useEffect } from 'react';
import { Shield, GraduationCap, ShieldAlert } from 'lucide-react';
import type {
  AccountRecord,
  ManagedDevice,
  VaultItem,
  VaultCategory,
} from '../types';
import { VaultPage } from './VaultPage';
import { CoursesPage } from './CoursesPage';
import { SecurityAuditPanel } from './SecurityAuditPanel';

interface SecurityHubPageProps {
  vaultItems: VaultItem[];
  accounts: AccountRecord[];
  devices: ManagedDevice[];
  onAddVaultItem: (
    title: string,
    category: VaultCategory,
    text: string,
    cryptoMeta?: { encrypted: boolean; iv: string; salt: string }
  ) => void;
  onDeleteVaultItem: (id: string) => void;
  completedModuleIds: string[];
  onToggleCourseComplete: (moduleId: string) => void;
  selectedCourseId: string | null;
  onSelectCourse: (moduleId: string | null) => void;
  initialTab?: 'vault' | 'audit' | 'training';
}

export const SecurityHubPage: React.FC<SecurityHubPageProps> = ({
  vaultItems,
  accounts,
  devices,
  onAddVaultItem,
  onDeleteVaultItem,
  completedModuleIds,
  onToggleCourseComplete,
  selectedCourseId,
  onSelectCourse,
  initialTab = 'vault',
}) => {
  const [tab, setTab] = useState<'vault' | 'audit' | 'training'>(initialTab);

  useEffect(() => {
    if (selectedCourseId) {
      setTab('training');
    }
  }, [selectedCourseId]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
          <img
            src="/src/assets/images/ctrl_security_vault_1797273652319.jpg"
            alt="CTRL zero-knowledge security shield and cryptographic vault"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Security &amp; Defense Hub
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Zero-knowledge AES-256 vault, cryptographic analyzer, and defensive
            cyber labs.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
        <button
          type="button"
          onClick={() => setTab('vault')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'vault'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Shield className="h-4 w-4" aria-hidden="true" />
          <span>Security Vault</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'audit'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          <span>Threat &amp; Crypto Lab</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('training')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'training'
              ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <GraduationCap className="h-4 w-4" aria-hidden="true" />
          <span>Cyber Defense Labs</span>
        </button>
      </div>

      {tab === 'vault' ? (
        <VaultPage
          items={vaultItems}
          onAddItem={onAddVaultItem}
          onDeleteItem={onDeleteVaultItem}
        />
      ) : tab === 'audit' ? (
        <SecurityAuditPanel
          accounts={accounts}
          vaultItems={vaultItems}
          devices={devices}
        />
      ) : (
        <CoursesPage
          completedModuleIds={completedModuleIds}
          onToggleComplete={onToggleCourseComplete}
          onSaveToVault={onAddVaultItem}
          selectedModuleId={selectedCourseId}
          onSelectModule={onSelectCourse}
        />
      )}
    </div>
  );
};
