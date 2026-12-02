import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  Layers,
  SlidersHorizontal,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection } from '../../services/hapticsService';
import { BackupImportModal, EncryptedBackupExportModal } from '../Backup/BackupModals';
import { ModalPortal } from '../Common/ModalPortal';
import { SettingsModulesTab } from './SettingsModulesTab';
import { SettingsPreferencesTab } from './SettingsPreferencesTab';
import { SettingsVaultSystemTab } from './SettingsVaultSystemTab';

export type SettingsCategoryTab = 'preferences' | 'modules' | 'vault';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsCategoryTab;
  onOpenQuickTour?: () => void;
  onOpenBankCaptureInFinance?: () => void;
}

const CATEGORY_TABS: Array<{
  id: SettingsCategoryTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'preferences', label: 'Preferências', Icon: SlidersHorizontal },
  { id: 'modules', label: 'Módulos', Icon: Layers },
  { id: 'vault', label: 'Cofre & Sistema', Icon: HardDrive },
];

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  onClose,
  initialTab,
  onOpenQuickTour,
  onOpenBankCaptureInFinance,
}) => {
  const { userName, appUpdateResult } = useWorkspace();

  const [activeTab, setActiveTab] = useState<SettingsCategoryTab>('preferences');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isEncryptedExportOpen, setIsEncryptedExportOpen] = useState(false);
  const [pendingImportFile, setPendingImportFile] = useState<{
    name: string;
    size: number;
    content: string;
  } | null>(null);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const showTempFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const isNativeApk = Capacitor.isNativePlatform();

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            hapticSelection();
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col bg-[#FAF7F2] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden relative animate-bottom-sheet"
        >
          {/* Pinned Header + 3-Tab Editorial Underline Navigation */}
          <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-0 border-b border-[#E5DEC9] dark:border-[#2C2522] shrink-0 space-y-3 bg-[#FAF7F2] dark:bg-[#191513]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl border border-[#D8CFC0] dark:border-[#3A322D] bg-[#FFFFFF] dark:bg-[#241E1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center shrink-0">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg sm:text-xl font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    Configurações
                  </h3>
                  <p className="text-xs text-[#847870] dark:text-[#AFA69F] truncate">
                    {userName || 'Preferências, módulos e cofre'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#847870] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Categorias de configurações"
              className="flex items-center gap-5 overflow-x-auto no-scrollbar"
            >
              {CATEGORY_TABS.map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                const hasUpdateDot =
                  id === 'vault' && isNativeApk && Boolean(appUpdateResult?.hasUpdate);
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={isActive}
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setActiveTab(id);
                    }}
                    className={`relative min-h-[42px] px-0.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-2 -mb-px ${
                      isActive
                        ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#1D1816] dark:text-[#F5EFE6]'
                        : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-[#A9442E] dark:text-[#E07A5F]' : ''
                      }`}
                    />
                    <span>{label}</span>
                    {hasUpdateDot && (
                      <span
                        aria-label="Atualização disponível"
                        className="w-1.5 h-1.5 rounded-full bg-[#A9442E] dark:bg-[#E07A5F] shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Category Content */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-5 keyboard-modal-sheet">
            {feedback && (
              <div
                className={`p-3 rounded-2xl border flex items-center gap-2 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'bg-[#E5F2EC] dark:bg-[#172B22] border-[#BBE0CE] dark:border-[#284D3C] text-[#246A49] dark:text-[#4AA878]'
                    : 'bg-[#F7E5E7] dark:bg-[#2B1719] border-[#E7BFC3] dark:border-[#55262A] text-[#B93842] dark:text-[#E06A72]'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {activeTab === 'preferences' && (
              <SettingsPreferencesTab
                onClose={onClose}
                onGoToVault={() => setActiveTab('vault')}
                onOpenQuickTour={onOpenQuickTour}
                onOpenBankCaptureInFinance={onOpenBankCaptureInFinance}
                onShowFeedback={showTempFeedback}
              />
            )}

            {activeTab === 'modules' && (
              <SettingsModulesTab onShowFeedback={showTempFeedback} />
            )}

            {activeTab === 'vault' && (
              <SettingsVaultSystemTab
                isOpen={isOpen}
                onClose={onClose}
                onOpenEncryptedExport={() => setIsEncryptedExportOpen(true)}
                onSelectImportFile={(file) => setPendingImportFile(file)}
                onShowFeedback={showTempFeedback}
              />
            )}
          </div>
        </div>

        <EncryptedBackupExportModal
          isOpen={isEncryptedExportOpen}
          onClose={() => setIsEncryptedExportOpen(false)}
          onExported={() =>
            showTempFeedback('success', 'Backup cifrado (.lifeedy) salvo com sucesso!')
          }
        />

        <BackupImportModal
          pendingFile={pendingImportFile}
          onClose={() => setPendingImportFile(null)}
          onImported={() => showTempFeedback('success', 'Backup restaurado com sucesso!')}
        />
      </div>
    </ModalPortal>
  );
};
