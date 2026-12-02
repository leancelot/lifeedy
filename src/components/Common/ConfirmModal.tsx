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
        className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 keyboard-modal-sheet overflow-y-auto relative animate-bottom-sheet"
        role="dialog"
        aria-modal="true"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
        <button
          type="button"
          onClick={onCancel}
          disabled={isProcessing}
          className="pressable absolute top-4 right-4 w-10 h-10 rounded-full text-[#847870] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              isDestructive
                ? 'bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72]'
                : 'bg-[#F8ECD9] dark:bg-[#332613] text-[#B46914] dark:text-[#E0A148]'
            }`}
          >
            {isDestructive ? (
              <Trash2 className="w-6 h-6" />
            ) : (
              <AlertTriangle className="w-6 h-6" />
            )}
          </div>

          <div className="flex-1 pr-4">
            <h3 className="font-display text-lg font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
              {title}
            </h3>
            <p className="mt-1.5 text-sm text-[#5C534E] dark:text-[#AFA69F] leading-relaxed">
              {message}
            </p>

            {details && details.length > 0 && (
              <div className="mt-3 p-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522] text-xs text-[#5C534E] dark:text-[#AFA69F] space-y-1">
                {details.map((detail, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#847870]"></span>
                    <span>{detail}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-[#EFE9DF] dark:border-[#241E1B]">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onCancel();
            }}
            disabled={isProcessing}
            className="pressable min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#1D1816] dark:text-[#F5EFE6] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className={`pressable min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold shadow-xs flex items-center gap-2 cursor-pointer ${
              isDestructive
                ? 'bg-[#B93842] hover:bg-[#9C2B34] dark:bg-[#E06A72] dark:text-[#13100E] text-white'
                : 'bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white'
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
