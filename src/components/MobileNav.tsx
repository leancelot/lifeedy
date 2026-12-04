import React from 'react';
import {
  CalendarDays,
  CircleDollarSign,
  LayoutGrid,
  Plus,
} from 'lucide-react';
import { usePlanner } from '../context/AppContext';
import { hapticImpactLight, hapticSelection } from '../services/hapticsService';

interface MobileNavProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  isQuickMenuOpen: boolean;
  onToggleQuickMenu: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentTab,
  setCurrentTab,
  isQuickMenuOpen,
  onToggleQuickMenu,
}) => {
  const { tasks } = usePlanner();

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const pendingToday = tasks.filter((t) => !t.completed && t.dueDate === todayStr).length;

  const handleTabClick = (tab: string) => {
    hapticSelection();
    setCurrentTab(tab);
  };

  const handleQuickButtonClick = () => {
    hapticImpactLight();
    onToggleQuickMenu();
  };

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none keyboard-hide-when-open">
      <nav
        data-tour="nav-bar"
        aria-label="Navegação principal"
        className="pointer-events-auto w-full bg-white/95 dark:bg-[#181A20]/95 backdrop-blur-xl border-t border-[#E5E7EB] dark:border-[#2A2D35] px-2 pb-[max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px),4px)]"
      >
        <div className="mx-auto max-w-lg grid grid-cols-4 items-center gap-1 h-[60px]">
          {/* 1. Início (somente ícone) */}
          <button
            type="button"
            onClick={() => handleTabClick('dashboard')}
            aria-label="Início"
            title="Início"
            aria-current={currentTab === 'dashboard' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full select-none transition-colors active:scale-95 cursor-pointer ${
              currentTab === 'dashboard'
                ? 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                : 'text-[#80868B] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
            }`}
          >
            <LayoutGrid className="w-[21px] h-[21px]" />
            {currentTab === 'dashboard' && (
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E05A47]" />
            )}
          </button>

          {/* 2. Agenda (somente ícone) */}
          <button
            type="button"
            onClick={() => handleTabClick('agenda')}
            aria-label="Agenda"
            title="Agenda"
            aria-current={currentTab === 'agenda' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full select-none transition-colors active:scale-95 cursor-pointer ${
              currentTab === 'agenda'
                ? 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                : 'text-[#80868B] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
            }`}
          >
            <div className="relative">
              <CalendarDays className="w-[21px] h-[21px]" />
              {pendingToday > 0 && (
                <span className="absolute -top-1.5 -right-2.5 bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] text-[9px] font-bold font-mono tabular-nums min-w-[15px] h-[15px] px-1 rounded-full flex items-center justify-center">
                  {pendingToday}
                </span>
              )}
            </div>
            {currentTab === 'agenda' && (
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E05A47]" />
            )}
          </button>

          {/* 3. Finanças (somente ícone) */}
          <button
            type="button"
            onClick={() => handleTabClick('financas')}
            aria-label="Finanças"
            title="Finanças"
            aria-current={currentTab === 'financas' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full select-none transition-colors active:scale-95 cursor-pointer ${
              currentTab === 'financas'
                ? 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                : 'text-[#80868B] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
            }`}
          >
            <CircleDollarSign className="w-[21px] h-[21px]" />
            {currentTab === 'financas' && (
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E05A47]" />
            )}
          </button>

          {/* 4. Ação Rápida e IA (+) */}
          <div className="flex items-center justify-center min-h-[44px] h-full">
            <button
              type="button"
              data-tour="quick-add"
              onClick={handleQuickButtonClick}
              aria-label={isQuickMenuOpen ? 'Fechar criação rápida e IA' : 'Criar ou usar IA'}
              title={isQuickMenuOpen ? 'Fechar' : 'Criar ou usar IA'}
              aria-expanded={isQuickMenuOpen}
              className={`w-11 h-10 rounded-full flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
                isQuickMenuOpen
                  ? 'bg-[#E05A47] text-white rotate-45'
                  : 'bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:hover:bg-[#E2E4E9] text-white dark:text-[#111215]'
              }`}
            >
              <Plus className="w-5 h-5 stroke-[2.25]" />
            </button>
          </div>
        </div>
      </nav>
    </div>
  );
};
