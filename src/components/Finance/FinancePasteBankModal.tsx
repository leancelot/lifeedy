import React from 'react';
import { BellRing, ClipboardPaste, X } from 'lucide-react';
import { parseBankNotificationText } from '../../services/bankNotificationParser';
import { hapticSelection } from '../../services/hapticsService';
import { FinanceCategory, Transaction } from '../../types';
import { ModalPortal } from '../Common/ModalPortal';

interface FinancePasteBankModalProps {
  isOpen: boolean;
  pasteBankText: string;
  setPasteBankText: (val: string) => void;
  pasteBankName: string;
  setPasteBankName: (val: string) => void;
  includeScheduledInPaste: boolean;
  setIncludeScheduledInPaste: (val: boolean) => void;
  pasteError: string | null;
  setPasteError: (val: string | null) => void;
  livePastePreview: ReturnType<typeof parseBankNotificationText>;
  formatMoney: (value: number) => string;
  getCategoryLabel: (cat: FinanceCategory) => string;
  paymentMethodLabels: Record<NonNullable<Transaction['paymentMethod']>, string>;
  onClose: () => void;
  onEnqueue: (e: React.FormEvent) => void;
  onEditFields: () => void;
}

export const FinancePasteBankModal: React.FC<FinancePasteBankModalProps> = ({
  isOpen,
  pasteBankText,
  setPasteBankText,
  pasteBankName,
  setPasteBankName,
  includeScheduledInPaste,
  setIncludeScheduledInPaste,
  pasteError,
  setPasteError,
  livePastePreview,
  formatMoney,
  getCategoryLabel,
  paymentMethodLabels,
  onClose,
  onEnqueue,
  onEditFields,
}) => {
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            hapticSelection();
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-lg max-h-[90dvh] bg-[#FAF7F2] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#E5DEC9] dark:border-[#2C2522]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="w-5 h-5 text-[#A9442E] dark:text-[#E07A5F]" />
                <h3 className="font-display text-lg font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                  Colar Aviso Bancário ou SMS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#8D827A] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={onEnqueue}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-7 space-y-4"
          >
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F]">
                Texto da notificação, Google Wallet ou SMS *
              </label>
              <textarea
                rows={4}
                required
                value={pasteBankText}
                onChange={(e) => {
                  setPasteBankText(e.target.value);
                  if (pasteError) setPasteError(null);
                }}
                placeholder="Ex.: Padaria Central R$ 24,50 com Visa •••• 1234 | SMS Itaú | Pix agendado..."
                className="lifeedy-field min-h-0 py-2.5 resize-none"
              />
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[#8D827A]">Exemplos:</span>
                <button
                  type="button"
                  onClick={() => {
                    setPasteBankName('Google Wallet');
                    setPasteBankText('Padaria Central R$ 24,50 com Visa •••• 1234');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EFE9DF] dark:bg-[#241E1B] hover:bg-[#E5DEC9] dark:hover:bg-[#2C2522] text-[11px] font-medium text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer"
                >
                  Google Wallet
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPasteBankName('');
                    setPasteBankText('CAIXA: Compra aprovada R$62,40 MERCADO BOM DIA 23/11 10:15');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EFE9DF] dark:bg-[#241E1B] hover:bg-[#E5DEC9] dark:hover:bg-[#2C2522] text-[11px] font-medium text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer"
                >
                  SMS Banco
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPasteBankName('');
                    setIncludeScheduledInPaste(true);
                    setPasteBankText('Nubank: Pix agendado de R$ 450,00 para Condominio para 05/12');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EFE9DF] dark:bg-[#241E1B] hover:bg-[#E5DEC9] dark:hover:bg-[#2C2522] text-[11px] font-medium text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer"
                >
                  Pix Agendado
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#13100E] border border-[#E5DEC9] dark:border-[#2C2522]">
              <label
                htmlFor="paste-include-scheduled"
                className="text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] flex items-center gap-2 cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5 text-[#B46914] dark:text-[#E0A148] shrink-0" />
                <span>Reconhecer mensagens agendadas / programadas e faturas com valor</span>
              </label>
              <input
                id="paste-include-scheduled"
                type="checkbox"
                checked={includeScheduledInPaste}
                onChange={(e) => setIncludeScheduledInPaste(e.target.checked)}
                className="w-4 h-4 accent-[#A9442E] cursor-pointer shrink-0"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
                Banco, carteira ou app manual (opcional)
              </label>
              <input
                type="text"
                value={pasteBankName}
                onChange={(e) => setPasteBankName(e.target.value)}
                placeholder="Detectado automaticamente se citado no texto"
                className="lifeedy-field"
              />
            </div>

            {livePastePreview && (
              <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#13100E] border border-[#E5DEC9] dark:border-[#2C2522] space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-[#A9442E] dark:text-[#E07A5F]">
                      {livePastePreview.bankName}
                    </span>
                    {livePastePreview.isScheduled && (
                      <span className="text-[#B46914] dark:text-[#E0A148] text-[11px] font-semibold">
                        · {livePastePreview.scheduledLabel || 'Programado'}
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-bold text-xs ${
                      livePastePreview.type === 'receita'
                        ? 'text-[#246A49] dark:text-[#4AA878]'
                        : 'text-[#B93842] dark:text-[#E06A72]'
                    }`}
                  >
                    {livePastePreview.type === 'receita' ? 'Entrada' : 'Saída'}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    {livePastePreview.title}
                  </span>
                  <span className="text-base font-bold text-[#1D1816] dark:text-[#F5EFE6] font-mono tabular-nums shrink-0">
                    {formatMoney(livePastePreview.amount)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-[#5C534E] dark:text-[#AFA69F] flex-wrap">
                  <span>{getCategoryLabel(livePastePreview.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {livePastePreview.paymentMethod
                      ? paymentMethodLabels[livePastePreview.paymentMethod]
                      : 'Transferência'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{livePastePreview.date}</span>
                </div>
              </div>
            )}

            {pasteError && (
              <p className="text-xs font-medium text-[#B93842] dark:text-[#E06A72]">{pasteError}</p>
            )}

            <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 border-t border-[#E5DEC9] dark:border-[#2C2522]">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!livePastePreview}
                onClick={onEditFields}
                className="pressable min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#13100E] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] disabled:opacity-40 cursor-pointer"
              >
                Editar campos
              </button>
              <button
                type="submit"
                disabled={!livePastePreview}
                className="pressable min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] disabled:opacity-40 cursor-pointer"
              >
                Enviar para fila
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};
