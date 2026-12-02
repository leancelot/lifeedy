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
      <div className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 keyboard-modal-sheet overflow-y-auto relative animate-bottom-sheet">
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
        <h3 className="font-display text-lg font-semibold text-balance text-[#1D1816] dark:text-[#F5EFE6]">
          {config.title}
        </h3>
        <p className="mt-2 text-sm text-[#5C534E] dark:text-[#AFA69F] leading-relaxed">
          {config.message}
        </p>
        {config.details && config.details.length > 0 && (
          <div className="mt-3 p-3 bg-[#FAF7F2] dark:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl text-xs text-[#5C534E] dark:text-[#AFA69F] space-y-1">
            {config.details.map((d, i) => (
              <div key={i}>• {d}</div>
            ))}
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3 pt-3 border-t border-[#EFE9DF] dark:border-[#241E1B]">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onClose();
            }}
            disabled={config.isProcessing}
            className="pressable min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#1D1816] dark:text-[#F5EFE6] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={config.onConfirm}
            disabled={config.isProcessing}
            className={`pressable min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold shadow-xs cursor-pointer ${
              config.isDestructive
                ? 'bg-[#B93842] hover:bg-[#9C2B34] dark:bg-[#E06A72] dark:text-[#13100E] text-white'
                : 'bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white'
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
