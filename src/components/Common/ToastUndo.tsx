import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useWorkspace } from '../../context/AppContext';
import { hapticImpactLight, hapticSelection } from '../../services/hapticsService';

export const ToastUndo: React.FC = () => {
  const { undoToast, clearUndoToast } = useWorkspace();

  if (!undoToast) return null;

  return (
    <div className="fixed keyboard-toast-offset left-1/2 -translate-x-1/2 z-50 animate-sheet-up">
      <div className="bg-[#1A1B1E] dark:bg-[#F4F5F7] text-[#F4F5F7] dark:text-[#111215] px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 border border-[#363A45] dark:border-[#E5E7EB]">
        <span className="text-xs font-medium max-w-[210px] sm:max-w-xs truncate">
          {undoToast.message}
        </span>
        <button
          type="button"
          onClick={() => {
            hapticImpactLight();
            undoToast.onUndo();
            clearUndoToast();
          }}
          className="pressable flex items-center gap-1 px-3.5 h-8 bg-[#FAF2E4] hover:bg-[#F3E5CE] text-[#1A1B1E] dark:bg-[#1A1B1E] dark:hover:bg-[#2C2E33] dark:text-[#F4F5F7] rounded-full text-xs font-bold cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Desfazer</span>
        </button>
        <button
          type="button"
          onClick={() => {
            hapticSelection();
            clearUndoToast();
          }}
          aria-label="Fechar aviso"
          className="pressable text-[#9CA3AF] hover:text-white dark:text-[#6B7280] dark:hover:text-[#111215] p-1.5 rounded-full cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
