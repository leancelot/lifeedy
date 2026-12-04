import React, { useState } from 'react';
import {
  CheckCheck,
  CreditCard,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  CreditCardAccount,
  CustomFinanceCategory,
  FinanceCategory,
  Transaction,
} from '../../types';
import { MonthlyCardInvoice } from '../../utils/financeCardAndPayablesUtils';
import {
  CARD_COLOR_PALETTE,
  CATEGORY_COLOR_PALETTE,
} from '../../utils/financeCategoryUtils';
import { useBackHandler } from '../../context/BackNavigationContext';
import { ModalPortal } from '../Common/ModalPortal';

interface CreditCardManagerModalProps {
  isOpen: boolean;
  creditCards: CreditCardAccount[];
  onAddCard: (card: Omit<CreditCardAccount, 'id' | 'createdAt'>) => CreditCardAccount;
  onUpdateCard: (id: string, updates: Partial<Omit<CreditCardAccount, 'id'>>) => void;
  onDeleteCard: (id: string) => void;
  onClose: () => void;
}

export const CreditCardManagerModal: React.FC<CreditCardManagerModalProps> = ({
  isOpen,
  creditCards,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [closingDay, setClosingDay] = useState('20');
  const [dueDay, setDueDay] = useState('5');
  const [limit, setLimit] = useState('');
  const [color, setColor] = useState(CARD_COLOR_PALETTE[0]);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setClosingDay('20');
    setDueDay('5');
    setLimit('');
    setColor(CARD_COLOR_PALETTE[creditCards.length % CARD_COLOR_PALETTE.length]);
  };

  const handleEdit = (card: CreditCardAccount) => {
    hapticSelection();
    setEditingId(card.id);
    setName(card.name);
    setClosingDay(String(card.closingDay));
    setDueDay(String(card.dueDay));
    setLimit(card.limit ? String(card.limit) : '');
    setColor(card.color || CARD_COLOR_PALETTE[0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    if (!cleanedName) return;

    const cDay = Math.min(31, Math.max(1, parseInt(closingDay, 10) || 20));
    const dDay = Math.min(31, Math.max(1, parseInt(dueDay, 10) || 5));
    const parsedLimit = limit.trim() ? parseFloat(limit.replace(',', '.')) : undefined;

    if (editingId) {
      onUpdateCard(editingId, {
        name: cleanedName,
        closingDay: cDay,
        dueDay: dDay,
        limit: parsedLimit && parsedLimit > 0 ? parsedLimit : undefined,
        color,
      });
    } else {
      onAddCard({
        name: cleanedName,
        closingDay: cDay,
        dueDay: dDay,
        limit: parsedLimit && parsedLimit > 0 ? parsedLimit : undefined,
        color,
      });
    }
    resetForm();
  };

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
          className="w-full sm:max-w-lg bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CreditCard className="w-5 h-5 text-[#E05A47] dark:text-[#F08070] shrink-0" />
                <h3 className="text-lg font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  Cartões de Crédito
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-5">
            <form onSubmit={handleSubmit} className="space-y-3 bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                  {editingId ? 'Editar cartão' : 'Adicionar cartão'}
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline cursor-pointer"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                  Nome do cartão *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex.: Nubank, Itaú Black, Inter"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="lifeedy-field"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Fecha dia *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                    className="lifeedy-field font-mono tabular-nums text-center"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Vence dia *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="lifeedy-field font-mono tabular-nums text-center"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Limite (opc.)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Opcional"
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                    className="lifeedy-field font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  {CARD_COLOR_PALETTE.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Cor ${swatch}`}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        color === swatch ? 'ring-2 ring-offset-2 ring-[#1A1B1E] dark:ring-[#F4F5F7] scale-110' : ''
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  className="pressable min-h-[40px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingId ? 'Salvar' : 'Adicionar'}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                Seus cartões ({creditCards.length})
              </h4>

              {creditCards.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] py-4 text-center">
                  Nenhum cartão cadastrado ainda. Adicione um cartão acima para agrupar suas faturas e parcelas automaticamente.
                </p>
              ) : (
                <div className="divide-y divide-[#F3F4F6] dark:divide-[#22252C] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl overflow-hidden">
                  {creditCards.map((card) => (
                    <div
                      key={card.id}
                      className="p-3.5 flex items-center justify-between gap-3 bg-white dark:bg-[#1A1C21]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-3 h-8 rounded-full shrink-0"
                          style={{ backgroundColor: card.color || '#E05A47' }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            {card.name}
                          </p>
                          <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                            Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                            {card.limit ? ` · Limite R$ ${card.limit.toLocaleString('pt-BR')}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEdit(card)}
                          aria-label={`Editar ${card.name}`}
                          className="pressable w-9 h-9 rounded-full text-[#6B7280] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          aria-label={`Excluir ${card.name}`}
                          className="pressable w-9 h-9 rounded-full text-[#9CA3AF] hover:text-[#B93842] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

interface CustomCategoryModalProps {
  isOpen: boolean;
  customCategories: CustomFinanceCategory[];
  onAddCategory: (cat: Omit<CustomFinanceCategory, 'id' | 'createdAt'>) => CustomFinanceCategory;
  onUpdateCategory: (id: string, updates: Partial<Omit<CustomFinanceCategory, 'id'>>) => void;
  onDeleteCategory: (id: string) => void;
  onClose: () => void;
}

export const CustomCategoryModal: React.FC<CustomCategoryModalProps> = ({
  isOpen,
  customCategories,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<CustomFinanceCategory['type']>('despesa');
  const [color, setColor] = useState(CATEGORY_COLOR_PALETTE[0]);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setType('despesa');
    setColor(CATEGORY_COLOR_PALETTE[customCategories.length % CATEGORY_COLOR_PALETTE.length]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    if (editingId) {
      onUpdateCategory(editingId, { name: cleaned, type, color });
    } else {
      onAddCategory({ name: cleaned, type, color });
    }
    resetForm();
  };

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
          className="w-full sm:max-w-md bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Tag className="w-5 h-5 text-[#E05A47] dark:text-[#F08070] shrink-0" />
                <h3 className="text-lg font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  Categorias Próprias
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-5">
            <form onSubmit={handleSubmit} className="space-y-3 bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                  {editingId ? 'Editar categoria' : 'Nova categoria'}
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Nome *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex.: Pets, Assinaturas"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="lifeedy-field"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Uso
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CustomFinanceCategory['type'])}
                    className="lifeedy-field"
                  >
                    <option value="despesa">Despesas</option>
                    <option value="receita">Receitas</option>
                    <option value="ambos">Ambos</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  {CATEGORY_COLOR_PALETTE.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Cor ${swatch}`}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        color === swatch ? 'ring-2 ring-offset-2 ring-[#1A1B1E] dark:ring-[#F4F5F7] scale-110' : ''
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="pressable min-h-[40px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingId ? 'Salvar' : 'Criar'}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                Suas categorias criadas ({customCategories.length})
              </h4>

              {customCategories.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] py-3 text-center">
                  As 10 categorias padrão já estão ativas. Crie acima categorias sob medida para o seu dia a dia.
                </p>
              ) : (
                <div className="divide-y divide-[#F3F4F6] dark:divide-[#22252C] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl overflow-hidden">
                  {customCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="p-3 flex items-center justify-between gap-2.5 bg-white dark:bg-[#1A1C21]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                            {cat.type === 'despesa'
                              ? 'Despesas'
                              : cat.type === 'receita'
                              ? 'Receitas'
                              : 'Receitas e despesas'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            setEditingId(cat.id);
                            setName(cat.name);
                            setType(cat.type);
                            setColor(cat.color);
                          }}
                          aria-label={`Editar ${cat.name}`}
                          className="pressable w-8 h-8 rounded-full text-[#6B7280] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat.id)}
                          aria-label={`Excluir ${cat.name}`}
                          className="pressable w-8 h-8 rounded-full text-[#9CA3AF] hover:text-[#B93842] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

interface CardInvoiceDetailModalProps {
  invoice: MonthlyCardInvoice | null;
  monthLabel: string;
  formatMoney: (amount: number) => string;
  getCategoryLabel: (cat: FinanceCategory) => string;
  onPayInvoice: (txIds: string[], cardName: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onClose: () => void;
}

export const CardInvoiceDetailModal: React.FC<CardInvoiceDetailModalProps> = ({
  invoice,
  monthLabel,
  formatMoney,
  getCategoryLabel,
  onPayInvoice,
  onEditTransaction,
  onClose,
}) => {
  useBackHandler(Boolean(invoice), () => {
    onClose();
    return true;
  });

  if (!invoice) return null;

  const pendingIds = invoice.items
    .filter((i) => i.status === 'pending')
    .map((i) => i.id);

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
          className="w-full sm:max-w-lg bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3" />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  Fatura · {invoice.cardName}
                </h3>
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                  {monthLabel}
                  {invoice.dueDate
                    ? ` · Vence em ${invoice.dueDate.split('-').reverse().join('/')}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-4 space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] flex items-center justify-between gap-3">
              <div>
                <span className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                  Total da fatura
                </span>
                <span className="text-xl font-extrabold font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]">
                  {formatMoney(invoice.total)}
                </span>
              </div>
              {pendingIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    hapticSuccess();
                    onPayInvoice(pendingIds, invoice.cardName);
                    onClose();
                  }}
                  className="pressable min-h-[42px] px-4 rounded-full bg-[#246A49] hover:bg-[#1D563B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <CheckCheck className="w-4 h-4" />
                  <span>Pagar fatura ({formatMoney(invoice.pendingTotal)})</span>
                </button>
              ) : (
                <span className="text-xs font-bold text-[#246A49] dark:text-[#4AA878]">
                  Fatura paga
                </span>
              )}
            </div>

            {invoice.items.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] text-center py-6">
                Nenhum lançamento nesta fatura para este mês.
              </p>
            ) : (
              <div className="divide-y divide-[#F3F4F6] dark:divide-[#22252C]">
                {invoice.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditTransaction(item);
                    }}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#111215] px-2.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                        {getCategoryLabel(item.category)}
                        {item.installmentNumber && item.installmentTotal
                          ? ` · Parcela ${item.installmentNumber}/${item.installmentTotal}`
                          : ''}
                        {' · '}
                        {item.status === 'pending' ? 'Em aberto' : 'Pago'}
                      </p>
                    </div>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7] shrink-0">
                      {formatMoney(item.amount)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

interface DeleteInstallmentScopeModalProps {
  transaction: Transaction | null;
  onDeleteSingle: (id: string) => void;
  onDeleteFromHere: (groupId: string, fromDate: string) => void;
  onDeleteAll: (groupId: string) => void;
  onClose: () => void;
}

export const DeleteInstallmentScopeModal: React.FC<DeleteInstallmentScopeModalProps> = ({
  transaction,
  onDeleteSingle,
  onDeleteFromHere,
  onDeleteAll,
  onClose,
}) => {
  useBackHandler(Boolean(transaction && transaction.installmentGroupId), () => {
    onClose();
    return true;
  });

  if (!transaction || !transaction.installmentGroupId) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            hapticSelection();
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-sm bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4 animate-bottom-sheet"
        >
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
              Excluir compra parcelada
            </h3>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] leading-relaxed">
              &ldquo;{transaction.title}&rdquo; ({transaction.installmentNumber}/
              {transaction.installmentTotal}) faz parte de um parcelamento. Como deseja excluir?
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onDeleteSingle(transaction.id);
                onClose();
              }}
              className="pressable w-full min-h-[44px] px-4 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer text-left"
            >
              Excluir apenas esta parcela ({transaction.installmentNumber}/
              {transaction.installmentTotal})
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteFromHere(transaction.installmentGroupId!, transaction.date);
                onClose();
              }}
              className="pressable w-full min-h-[44px] px-4 rounded-full border border-[#E9D9BE] dark:border-[#4A3B26] bg-[#FAF2E4] dark:bg-[#231D16] text-xs font-semibold text-[#8C5E22] dark:text-[#E2C8A0] hover:opacity-90 cursor-pointer text-left"
            >
              Excluir esta e as parcelas seguintes
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteAll(transaction.installmentGroupId!);
                onClose();
              }}
              className="pressable w-full min-h-[44px] px-4 rounded-full bg-[#B93842] hover:bg-[#9E2E37] text-xs font-semibold text-white cursor-pointer text-left"
            >
              Excluir todas as {transaction.installmentTotal} parcelas
            </button>
            <button
              type="button"
              onClick={onClose}
              className="pressable w-full min-h-[40px] px-4 rounded-full text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
