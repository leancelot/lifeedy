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
          className="w-full sm:max-w-md max-h-[90dvh] bg-[#FAF7F2] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#E5DEC9] dark:border-[#2C2522]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                  Limites de Orçamento Mensal
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCustomCategories();
                  }}
                  className="text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:underline cursor-pointer mt-0.5"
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
                className="pressable w-10 h-10 rounded-full text-[#8D827A] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer"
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
                  <span className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    {getCategoryLabel(cat)}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-[#8D827A]">R$</span>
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

            <div className="mt-6 pt-4 border-t border-[#E5DEC9] dark:border-[#2C2522] flex justify-end gap-2">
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
                type="submit"
                className="pressable min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] cursor-pointer"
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
          className="w-full sm:max-w-md max-h-[90dvh] bg-[#FAF7F2] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#E5DEC9] dark:border-[#2C2522]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                {editingGoalId ? 'Editar Meta Financeira' : 'Nova Meta Financeira'}
              </h3>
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
            onSubmit={onSubmit}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-7 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
              <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
                Data Alvo (opcional)
              </label>
              <input
                type="date"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="lifeedy-field font-mono tabular-nums text-xs"
              />
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-[#E5DEC9] dark:border-[#2C2522]">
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
                type="submit"
                className="pressable min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] cursor-pointer"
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
          className="w-full sm:max-w-sm max-h-[90dvh] bg-[#FAF7F2] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#E5DEC9] dark:border-[#2C2522]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate pr-2">
                Adicionar à meta
              </h3>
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
            onSubmit={onSubmit}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4"
          >
            <p className="text-xs text-[#5C534E] dark:text-[#AFA69F]">
              Meta: <strong className="text-[#1D1816] dark:text-[#F5EFE6]">{addingToGoal.title}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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

            <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#13100E] border border-[#E5DEC9] dark:border-[#2C2522] cursor-pointer">
              <span className="text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6]">
                Registrar também como saída (Investimentos)
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={recordTransaction}
                onChange={(e) => setRecordTransaction(e.target.checked)}
                className="w-4 h-4 rounded accent-[#A9442E] cursor-pointer shrink-0"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5DEC9] dark:border-[#2C2522]">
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
                type="submit"
                className="pressable min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] cursor-pointer"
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
