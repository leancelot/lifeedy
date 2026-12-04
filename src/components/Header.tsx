import React from 'react';
import { CalendarDays, CircleDollarSign, LayoutGrid } from 'lucide-react';
import { usePlanner } from '../context/AppContext';
import { hapticSelection } from '../services/hapticsService';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
}) => {
  const { tasks } = usePlanner();

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const pendingToday = tasks.filter((t) => !t.completed && t.dueDate === todayStr).length;

  const desktopTabs = [
    { id: 'dashboard', label: 'Início', Icon: LayoutGrid, badge: 0 },
    { id: 'agenda', label: 'Agenda', Icon: CalendarDays, badge: pendingToday },
    { id: 'financas', label: 'Finanças', Icon: CircleDollarSign, badge: 0 },
  ];

  return (
    <header className="hidden md:block sticky top-0 z-30 pt-[max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))] bg-white/92 dark:bg-[#111215]/92 backdrop-blur-md border-b border-[#E5E7EB]/90 dark:border-[#2A2D35] transition-colors">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex items-center justify-center h-14">
          <nav
            data-tour="nav-bar"
            aria-label="Navegação principal"
            className="flex items-center gap-4 h-14"
          >
            {desktopTabs.map(({ id, label, Icon, badge }) => {
              const isActive = currentTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCurrentTab(id);
                  }}
                  aria-label={label}
                  title={label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative min-w-[48px] min-h-[44px] px-3 flex flex-col items-center justify-center rounded-xl cursor-pointer transition-colors ${
                    isActive
                      ? 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                      : 'text-[#80868B] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5]/70 dark:hover:bg-[#1E2026]'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                    {badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] text-[9px] font-bold font-mono tabular-nums min-w-[15px] h-[15px] px-1 rounded-full flex items-center justify-center">
                        {badge}
                      </span>
                    )}
                  </div>
                  {isActive && (
                    <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#E05A47]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};
