import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useWorkspace } from '../../context/AppContext';
import { hapticImpactLight, hapticSelection } from '../../services/hapticsService';

export const ToastUndo: React.FC = () => {
  const { undoToast, clearUndoToast } = useWorkspace();

  if (!undoToast) return null;

  return (
    <div className="fixed keyboard-toast-offset left-1/2 -translate-x-1/2 z-50 animate-sheet-up">
      <div className="bg-[#1D1816] dark:bg-[#F5EFE6] text-[#FAF7F2] dark:text-[#13100E] px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 border border-[#3A322D] dark:border-[#D8CFC0]">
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
          className="pressable flex items-center gap-1 px-3 h-8 bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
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
          className="pressable text-[#AFA69F] hover:text-white dark:text-[#5C534E] dark:hover:text-[#13100E] p-1.5 rounded-lg cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
