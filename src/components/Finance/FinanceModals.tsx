import React from 'react';
import { X } from 'lucide-react';
import { hapticSelection } from '../../services/hapticsService';
import { FinanceCategory } from '../../types';
import { ModalPortal } from '../Common/ModalPortal';

interface FinanceBudgetModalProps {
  isOpen: boolean;
  budgetCategories: FinanceCategory[];
  budgetDrafts: Record<string, string>;
  setBudgetDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  getCategoryLabel: (cat: FinanceCategory) => string;
  onOpenCustomCategories: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const FinanceBudgetModal: React.FC<FinanceBudgetModalProps> = ({
  isOpen,
  budgetCategories,
  budgetDrafts,
  setBudgetDrafts,
  getCategoryLabel,
  onOpenCustomCategories,
  onClose,
  onSubmit,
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
          className="w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                  Limites de Orçamento Mensal
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCustomCategories();
                  }}
                  className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline cursor-pointer mt-0.5"
                >
                  + Gerenciar categorias próprias
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={onSubmit}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-7"
          >
            <div className="space-y-3">
              {budgetCategories.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                    {getCategoryLabel(cat)}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-[#9CA3AF]">R$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Sem limite"
                      value={budgetDrafts[cat] ?? ''}
                      onChange={(e) =>
                        setBudgetDrafts((prev) => ({ ...prev, [cat]: e.target.value }))
                      }
                      className="lifeedy-field w-28 min-h-0 h-9 px-2.5 text-xs text-right font-mono font-semibold tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-[#F3F4F6] dark:border-[#22252C] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2F333C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="pressable min-h-[44px] px-5 py-2 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] cursor-pointer"
              >
                Salvar Limites
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

interface FinanceGoalModalProps {
  isOpen: boolean;
  editingGoalId: string | null;
  goalTitle: string;
  setGoalTitle: (v: string) => void;
  goalTarget: string;
  setGoalTarget: (v: string) => void;
  goalCurrent: string;
  setGoalCurrent: (v: string) => void;
  goalDate: string;
  setGoalDate: (v: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const FinanceGoalModal: React.FC<FinanceGoalModalProps> = ({
  isOpen,
  editingGoalId,
  goalTitle,
  setGoalTitle,
  goalTarget,
  setGoalTarget,
  goalCurrent,
  setGoalCurrent,
  goalDate,
  setGoalDate,
  onClose,
  onSubmit,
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
          className="w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                {editingGoalId ? 'Editar Meta Financeira' : 'Nova Meta Financeira'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={onSubmit}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-7 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                Título da Meta *
              </label>
              <input
                type="text"
                required
                placeholder="Nome da meta"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                className="lifeedy-field"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                  Valor Alvo (R$) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  placeholder="0,00"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="lifeedy-field font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                  Já Guardado (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  className="lifeedy-field font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                Data Alvo (opcional)
              </label>
              <input
                type="date"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="lifeedy-field font-mono tabular-nums text-xs"
              />
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2F333C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="pressable min-h-[44px] px-5 py-2 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] cursor-pointer"
              >
                Salvar Meta
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

interface FinanceAddToGoalModalProps {
  addingToGoal: { id: string; title: string } | null;
  addGoalAmount: string;
  setAddGoalAmount: (v: string) => void;
  recordTransaction: boolean;
  setRecordTransaction: (v: boolean) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const FinanceAddToGoalModal: React.FC<FinanceAddToGoalModalProps> = ({
  addingToGoal,
  addGoalAmount,
  setAddGoalAmount,
  recordTransaction,
  setRecordTransaction,
  onClose,
  onSubmit,
}) => {
  if (!addingToGoal) return null;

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
          className="w-full sm:max-w-sm max-h-[90dvh] bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate pr-2">
                Adicionar à meta
              </h3>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={onSubmit}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4"
          >
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Meta: <strong className="text-[#1A1B1E] dark:text-[#F4F5F7]">{addingToGoal.title}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                Valor a adicionar (R$) *
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                autoFocus
                placeholder="0,00"
                value={addGoalAmount}
                onChange={(e) => setAddGoalAmount(e.target.value)}
                className="lifeedy-field font-mono tabular-nums font-semibold"
              />
            </div>

            <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] cursor-pointer">
              <span className="text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7]">
                Registrar também como saída (Investimentos)
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={recordTransaction}
                onChange={(e) => setRecordTransaction(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] cursor-pointer shrink-0"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2F333C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="pressable min-h-[44px] px-5 py-2 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] cursor-pointer"
              >
                Adicionar
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};
