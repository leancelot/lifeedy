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
        className={`pressable w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-transform duration-150 cursor-pointer ${
          isOpen
            ? 'bg-[#E05A47] text-white rotate-45 scale-95'
            : 'bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:hover:bg-[#E2E4E9] text-white dark:text-[#111215] shadow-black/20 hover:scale-105'
        }`}
      >
        <Plus className="w-7 h-7 stroke-[2.5]" />
      </button>
    </div>
  );
};
