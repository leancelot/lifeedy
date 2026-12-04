import React from 'react';
import { hapticSelection } from '../../services/hapticsService';
import { ModalPortal } from './ModalPortal';

export interface ConfirmDialogConfig {
  isOpen: boolean;
  title: string;
  message: string;
  details?: string[];
  confirmText?: string;
  isDestructive?: boolean;
  isProcessing?: boolean;
  onConfirm?: () => Promise<void> | void;
}

interface GlobalConfirmModalProps {
  config: ConfirmDialogConfig;
  onClose: () => void;
}

/**
 * Modal global reutilizado antes de ações importantes ou irreversíveis
 * (como apagar um evento da agenda ou reiniciar dados).
 */
export const GlobalConfirmModal: React.FC<GlobalConfirmModalProps> = ({ config, onClose }) => {
  if (!config.isOpen) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !config.isProcessing) {
            hapticSelection();
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
      <div className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 keyboard-modal-sheet overflow-y-auto relative animate-bottom-sheet">
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />
        <h3 className="font-display text-lg font-semibold text-balance text-[#1A1B1E] dark:text-[#F4F5F7]">
          {config.title}
        </h3>
        <p className="mt-2 text-sm text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
          {config.message}
        </p>
        {config.details && config.details.length > 0 && (
          <div className="mt-3 p-3 bg-[#F7F8FA] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl text-xs text-[#6B7280] dark:text-[#A1A6B3] space-y-1">
            {config.details.map((d, i) => (
              <div key={i}>• {d}</div>
            ))}
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3 pt-3 border-t border-[#F3F4F6] dark:border-[#22252C]">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onClose();
            }}
            disabled={config.isProcessing}
            className="pressable min-h-[44px] px-4 py-2 rounded-full text-sm font-medium text-[#1A1B1E] dark:text-[#F4F5F7] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2F333C] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={config.onConfirm}
            disabled={config.isProcessing}
            className={`pressable min-h-[44px] px-5 py-2 rounded-full text-sm font-semibold shadow-xs cursor-pointer ${
              config.isDestructive
                ? 'bg-[#B93842] hover:bg-[#9C2B34] dark:bg-[#E06A72] dark:text-[#111215] text-white'
                : 'bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white'
            } ${config.isProcessing ? 'opacity-70 cursor-not-allowed' : ''}`}
          >
            {config.isProcessing ? 'Processando...' : config.confirmText || 'Confirmar'}
          </button>
        </div>
        </div>
      </div>
    </ModalPortal>
  );
};
