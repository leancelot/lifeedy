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
        className="pointer-events-auto w-full bg-[#FAF7F2]/95 dark:bg-[#13100E]/95 backdrop-blur-xl border-t border-[#E5DEC9] dark:border-[#2C2522] px-2 pb-[max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px),4px)]"
      >
        <div className="mx-auto max-w-lg grid grid-cols-4 items-center gap-1 h-[58px]">
          {/* 1. Início */}
          <button
            type="button"
            onClick={() => handleTabClick('dashboard')}
            aria-current={currentTab === 'dashboard' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full select-none transition-colors active:scale-95 cursor-pointer ${
              currentTab === 'dashboard'
                ? 'text-[#A9442E] dark:text-[#E07A5F]'
                : 'text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
            }`}
          >
            {currentTab === 'dashboard' && (
              <span className="absolute top-0 w-8 h-0.5 rounded-b-full bg-[#A9442E] dark:bg-[#E07A5F]" />
            )}
            <LayoutGrid className="w-[18px] h-[18px]" />
            <span
              className={`text-[10px] mt-1 leading-none tracking-tight whitespace-nowrap ${
                currentTab === 'dashboard' ? 'font-bold' : 'font-medium'
              }`}
            >
              Início
            </span>
          </button>

          {/* 2. Agenda */}
          <button
            type="button"
            onClick={() => handleTabClick('agenda')}
            aria-current={currentTab === 'agenda' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full select-none transition-colors active:scale-95 cursor-pointer ${
              currentTab === 'agenda'
                ? 'text-[#A9442E] dark:text-[#E07A5F]'
                : 'text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
            }`}
          >
            {currentTab === 'agenda' && (
              <span className="absolute top-0 w-8 h-0.5 rounded-b-full bg-[#A9442E] dark:bg-[#E07A5F]" />
            )}
            <div className="relative">
              <CalendarDays className="w-[18px] h-[18px]" />
              {pendingToday > 0 && (
                <span className="absolute -top-1.5 -right-2.5 bg-[#A9442E] dark:bg-[#E07A5F] text-white dark:text-[#13100E] text-[9px] font-bold font-mono tabular-nums min-w-[15px] h-[15px] px-1 rounded-full flex items-center justify-center">
                  {pendingToday}
                </span>
              )}
            </div>
            <span
              className={`text-[10px] mt-1 leading-none tracking-tight whitespace-nowrap ${
                currentTab === 'agenda' ? 'font-bold' : 'font-medium'
              }`}
            >
              Agenda
            </span>
          </button>

          {/* 3. Finanças */}
          <button
            type="button"
            onClick={() => handleTabClick('financas')}
            aria-current={currentTab === 'financas' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full select-none transition-colors active:scale-95 cursor-pointer ${
              currentTab === 'financas'
                ? 'text-[#A9442E] dark:text-[#E07A5F]'
                : 'text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
            }`}
          >
            {currentTab === 'financas' && (
              <span className="absolute top-0 w-8 h-0.5 rounded-b-full bg-[#A9442E] dark:bg-[#E07A5F]" />
            )}
            <CircleDollarSign className="w-[18px] h-[18px]" />
            <span
              className={`text-[10px] mt-1 leading-none tracking-tight whitespace-nowrap ${
                currentTab === 'financas' ? 'font-bold' : 'font-medium'
              }`}
            >
              Finanças
            </span>
          </button>

          {/* 4. Ação Rápida (+) */}
          <div className="flex items-center justify-center min-h-[44px] h-full">
            <button
              type="button"
              data-tour="quick-add"
              onClick={handleQuickButtonClick}
              aria-label={isQuickMenuOpen ? 'Fechar novo registro' : 'Novo registro'}
              aria-expanded={isQuickMenuOpen}
              className={`w-11 h-10 rounded-xl flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
                isQuickMenuOpen
                  ? 'bg-[#1D1816] dark:bg-[#F5EFE6] text-[#FAF7F2] dark:text-[#13100E] rotate-45'
                  : 'bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:hover:bg-[#E88B72] text-white dark:text-[#13100E]'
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
