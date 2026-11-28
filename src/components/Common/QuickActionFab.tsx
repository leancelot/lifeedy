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
        title="Criar Rápido (+)"
        aria-label="Criar Rápido"
        aria-expanded={isOpen}
        className={`pressable w-14 h-14 rounded-2xl flex items-center justify-center shadow-xl transition-transform duration-150 cursor-pointer ${
          isOpen
            ? 'bg-zinc-800 dark:bg-zinc-100 text-white dark:text-zinc-950 rotate-45 scale-95'
            : 'bg-gradient-to-br from-[#DC7B62] to-[#BE6272] dark:from-[#F2A68E] dark:to-[#E69BA7] text-white dark:text-[#24120E] shadow-indigo-600/25 hover:scale-105'
        }`}
      >
        <Plus className="w-7 h-7 stroke-[2.5]" />
      </button>
    </div>
  );
};
