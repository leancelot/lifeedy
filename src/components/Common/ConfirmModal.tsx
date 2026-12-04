import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { hapticSelection } from '../../services/hapticsService';
import { useBackHandler } from '../../context/BackNavigationContext';
import { ModalPortal } from './ModalPortal';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  details?: string[];
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  isProcessing?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  details,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  isDestructive = true,
  isProcessing = false,
  onConfirm,
  onCancel,
}) => {
  useBackHandler(isOpen, () => {
    if (isProcessing) return false;
    onCancel();
    return true;
  });

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !isProcessing) {
            hapticSelection();
            onCancel();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
      <div
        className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 keyboard-modal-sheet overflow-y-auto relative animate-bottom-sheet"
        role="dialog"
        aria-modal="true"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />
        <button
          type="button"
          onClick={onCancel}
          disabled={isProcessing}
          className="pressable absolute top-4 right-4 w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              isDestructive
                ? 'bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72]'
                : 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0]'
            }`}
          >
            {isDestructive ? (
              <Trash2 className="w-6 h-6" />
            ) : (
              <AlertTriangle className="w-6 h-6" />
            )}
          </div>

          <div className="flex-1 pr-4">
            <h3 className="font-display text-lg font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
              {title}
            </h3>
            <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
              {message}
            </p>

            {details && details.length > 0 && (
              <div className="mt-3 p-2.5 rounded-lg bg-[#F7F8FA] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] text-xs text-[#6B7280] dark:text-[#A1A6B3] space-y-1">
                {details.map((detail, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#9CA3AF]"></span>
                    <span>{detail}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-[#F3F4F6] dark:border-[#22252C]">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onCancel();
            }}
            disabled={isProcessing}
            className="pressable min-h-[44px] px-4 py-2 rounded-full text-sm font-medium text-[#1A1B1E] dark:text-[#F4F5F7] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2F333C] cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className={`pressable min-h-[44px] px-5 py-2 rounded-full text-sm font-semibold shadow-xs flex items-center gap-2 cursor-pointer ${
              isDestructive
                ? 'bg-[#B93842] hover:bg-[#9C2B34] dark:bg-[#E06A72] dark:text-[#111215] text-white'
                : 'bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white'
            } ${isProcessing ? 'opacity-70 cursor-not-allowed' : ''}`}
          >
            {isProcessing ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processando...
              </>
            ) : (
              confirmText
            )}
          </button>
        </div>
        </div>
      </div>
    </ModalPortal>
  );
};
