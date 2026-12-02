import React from 'react';
import { Plus } from 'lucide-react';
import { hapticImpactLight } from '../../services/hapticsService';

interface QuickActionFabProps {
  isOpen?: boolean;
  onToggle: () => void;
}

export const QuickActionFab: React.FC<QuickActionFabProps> = ({
  isOpen = false,
  onToggle,
}) => {
  return (
    <div className="hidden md:flex fixed bottom-8 right-8 z-40">
      <button
        type="button"
        data-tour="quick-add"
        onClick={() => {
          hapticImpactLight();
          onToggle();
        }}
        title="Novo registro (+)"
        aria-label="Novo registro"
        aria-expanded={isOpen}
        className={`pressable w-14 h-14 rounded-2xl flex items-center justify-center shadow-xl transition-transform duration-150 cursor-pointer ${
          isOpen
            ? 'bg-[#1D1816] dark:bg-[#F5EFE6] text-[#FAF7F2] dark:text-[#13100E] rotate-45 scale-95'
            : 'bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:hover:bg-[#E88B72] text-white dark:text-[#13100E] shadow-black/20 hover:scale-105'
        }`}
      >
        <Plus className="w-7 h-7 stroke-[2.5]" />
      </button>
    </div>
  );
};
