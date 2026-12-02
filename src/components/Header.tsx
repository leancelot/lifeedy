import React from 'react';
import { Capacitor } from '@capacitor/core';
import { Bell, Search, Settings, Sparkles } from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../context/AppContext';
import { hapticSelection } from '../services/hapticsService';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  openAccountModal: () => void;
  openNotificationCenter: () => void;
  openGlobalSearch: () => void;
  openAssistantModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  openAccountModal,
  openNotificationCenter,
  openGlobalSearch,
  openAssistantModal,
}) => {
  const {
    userName,
    appUpdateResult,
    backupHealth,
    enabledModules,
  } = useWorkspace();
  const { notificationsList } = usePlanner();
  const { pendingBankNotifications } = useFinance();

  const todayStr = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date());

  const capitalizedToday = todayStr.charAt(0).toUpperCase() + todayStr.slice(1);
  const unreadBankCount = enabledModules.bankAutoCapture ? pendingBankNotifications.length : 0;
  const unreadCount =
    notificationsList.filter((n) => !n.read).length +
    unreadBankCount +
    (backupHealth.shouldRemind ? 1 : 0);
  const hasAppUpdate = Capacitor.isNativePlatform() && Boolean(appUpdateResult?.hasUpdate);

  return (
    <header className="sticky top-0 z-30 pt-[max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))] bg-[#FAF7F2]/92 dark:bg-[#13100E]/92 backdrop-blur-md border-b border-[#E5DEC9]/90 dark:border-[#2C2522] transition-colors">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 gap-3 sm:gap-8">
          {/* Zone 1: Editorial Monogram + Livedia + Date */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setCurrentTab('dashboard');
              }}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
              aria-label="Livedia — Ir para Início"
            >
              <span className="w-8 h-8 rounded-lg border border-[#D8CFC0] dark:border-[#3A322D] bg-[#FFFFFF] dark:bg-[#191513] flex items-center justify-center font-display font-semibold text-base text-[#A9442E] dark:text-[#E07A5F] shrink-0 transition-colors group-hover:border-[#A9442E] dark:group-hover:border-[#E07A5F]">
                L
              </span>
              <span className="font-display font-semibold text-[19px] leading-none text-[#1D1816] dark:text-[#F5EFE6] tracking-tight whitespace-nowrap shrink-0">
                Livedia
              </span>
            </button>
            <span className="text-xs text-[#5C534E] dark:text-[#AFA69F] hidden sm:inline whitespace-nowrap">
              · {capitalizedToday}
            </span>
          </div>

          {/* Zone 2: Editorial Underline Tabs */}
          <nav
            data-tour="nav-bar"
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 h-14"
          >
            {[
              { id: 'dashboard', label: 'Início' },
              { id: 'agenda', label: 'Agenda' },
              { id: 'financas', label: 'Finanças' },
            ].map((tab) => {
              const isActive = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCurrentTab(tab.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-full px-1 flex items-center text-[13px] tracking-tight cursor-pointer whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    isActive
                      ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#1D1816] dark:text-[#F5EFE6] font-semibold'
                      : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Minimal Right Controls (40x40 touch targets) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {enabledModules.aiAssistant && (
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  openAssistantModal?.();
                }}
                title="Assistente IA (Livedia)"
                aria-label="Assistente IA"
                className="pressable w-10 h-10 flex items-center justify-center rounded-xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] border border-[#E5CBBF] dark:border-[#4A3229] hover:bg-[#ECD7CD] dark:hover:bg-[#362722] cursor-pointer shrink-0"
              >
                <Sparkles className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                hapticSelection();
                openGlobalSearch();
              }}
              title="Busca global (Ctrl+K)"
              aria-label="Busca global"
              className="pressable w-10 h-10 flex items-center justify-center rounded-xl bg-[#FFFFFF] dark:bg-[#191513] text-[#1D1816] dark:text-[#F5EFE6] border border-[#E5DEC9] dark:border-[#2C2522] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-tour="notifications"
              onClick={() => {
                hapticSelection();
                openNotificationCenter();
              }}
              title="Notificações e Lembretes"
              aria-label="Notificações e Lembretes"
              className="pressable relative w-10 h-10 flex items-center justify-center rounded-xl bg-[#FFFFFF] dark:bg-[#191513] text-[#1D1816] dark:text-[#F5EFE6] border border-[#E5DEC9] dark:border-[#2C2522] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#A9442E] dark:bg-[#E07A5F] text-white dark:text-[#13100E] text-[10px] font-bold font-mono tabular-nums min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center ring-2 ring-[#FAF7F2] dark:ring-[#13100E]">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="settings"
              onClick={() => {
                hapticSelection();
                openAccountModal();
              }}
              title={userName ? `${userName} · Ajustes` : 'Ajustes'}
              aria-label="Ajustes"
              className={`pressable relative w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer shrink-0 overflow-visible ${
                hasAppUpdate
                  ? 'border-[#B46914] dark:border-[#E0A148] bg-[#FDF4E6] dark:bg-[#2C2214]'
                  : 'border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B]'
              }`}
            >
              <Settings className="w-4 h-4 text-[#1D1816] dark:text-[#F5EFE6]" />
              {hasAppUpdate && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#B46914] border-2 border-[#FAF7F2] dark:border-[#13100E]" />
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
