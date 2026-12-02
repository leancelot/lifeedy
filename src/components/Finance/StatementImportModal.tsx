import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  CreditCardAccount,
  CustomFinanceCategory,
  FinanceCategory,
  Transaction,
  TransactionStatus,
} from '../../types';
import { getAllFinanceCategories } from '../../utils/financeCategoryUtils';
import {
  decodeStatementFileBuffer,
  markStatementDuplicates,
  ParsedStatementItem,
  parseStatementContent,
} from '../../utils/statementImportParser';
import { useBackHandler } from '../../context/BackNavigationContext';
import { ModalPortal } from '../Common/ModalPortal';

interface StatementImportModalProps {
  isOpen: boolean;
  existingTransactions: Transaction[];
  creditCards: CreditCardAccount[];
  customCategories: CustomFinanceCategory[];
  enableCreditCards?: boolean;
  enablePayables?: boolean;
  formatMoney: (amount: number) => string;
  onImportBatch: (items: Omit<Transaction, 'id'>[]) => void;
  onClose: () => void;
}

export const StatementImportModal: React.FC<StatementImportModalProps> = ({
  isOpen,
  existingTransactions,
  creditCards,
  customCategories,
  enableCreditCards = true,
  enablePayables = true,
  formatMoney,
  onImportBatch,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseFormat, setParseFormat] = useState<'ofx' | 'csv' | null>(null);
  const [items, setItems] = useState<ParsedStatementItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [targetCardId, setTargetCardId] = useState<string>('');
  const [importStatus, setImportStatus] = useState<TransactionStatus>('paid');

  const allCategories = useMemo(
    () => getAllFinanceCategories(customCategories),
    [customCategories]
  );

  useBackHandler(isOpen, () => {
    handleClose();
    return true;
  });

  if (!isOpen) return null;

  const resetState = () => {
    setFileName(null);
    setParseFormat(null);
    setItems([]);
    setErrorMsg(null);
    setTargetCardId('');
    setImportStatus('paid');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const text = await decodeStatementFileBuffer(buffer);
      const result = parseStatementContent(text, file.name);
      setParseFormat(result.format);

      if (result.error || result.items.length === 0) {
        setItems([]);
        setErrorMsg(
          result.error || 'Nenhuma movimentação válida encontrada neste arquivo.'
        );
        return;
      }

      const checked = markStatementDuplicates(result.items, existingTransactions);
      setItems(checked);
    } catch {
      setErrorMsg('Não foi possível ler o arquivo selecionado.');
    }
  };

  const selectedItems = items.filter((item) => item.selected);
  const duplicateCount = items.filter((item) => item.isDuplicate).length;

  const toggleItem = (id: string) => {
    hapticSelection();
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const updateItemCategory = (id: string, category: FinanceCategory) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, category } : item))
    );
  };

  const toggleSelectAll = () => {
    hapticSelection();
    const allSelected = items.every((i) => i.selected);
    setItems((prev) => prev.map((i) => ({ ...i, selected: !allSelected })));
  };

  const handleConfirmImport = () => {
    if (selectedItems.length === 0) return;
    const effectiveCardId = enableCreditCards ? targetCardId : '';
    const effectiveImportStatus: TransactionStatus = enablePayables ? importStatus : 'paid';

    const payload: Omit<Transaction, 'id'>[] = selectedItems.map((item) => ({
      type: item.type,
      title: item.title,
      amount: item.amount,
      category: item.category,
      date: item.date,
      paymentMethod: effectiveCardId ? 'cartao_credito' : item.paymentMethod,
      cardId: effectiveCardId || undefined,
      status: item.type === 'despesa' ? effectiveImportStatus : 'paid',
      dueDate:
        effectiveImportStatus === 'pending' && item.type === 'despesa' ? item.date : undefined,
      paidAt: effectiveImportStatus === 'paid' ? item.date : undefined,
      notes: item.notes,
    }));

    hapticSuccess();
    onImportBatch(payload);
    handleClose();
  };

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            hapticSelection();
            handleClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-2xl bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-4 border-b border-zinc-100 dark:border-zinc-800">
            <div className="sm:hidden w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-5 h-5 text-[#A9442E] dark:text-[#E07A5F] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    Importar Extrato (OFX ou CSV)
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Processamento 100% local no aparelho · Detecção automática de duplicadas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  handleClose();
                }}
                className="pressable w-10 h-10 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-4 space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".ofx,.qfx,.csv,.txt"
              onChange={handleFileSelected}
              className="hidden"
            />

            {items.length === 0 ? (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="pressable w-full py-10 px-5 rounded-2xl border-2 border-dashed border-[#D8CFC0] dark:border-[#3A322D] hover:border-[#A9442E] dark:hover:border-[#E07A5F] bg-[#FAF7F2] dark:bg-[#241E1B]/50 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer transition-colors"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Selecionar arquivo .OFX ou .CSV
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                      Compatível com extratos e faturas do Nubank, Itaú, Inter, C6, Bradesco, Banco do Brasil e outros bancos.
                    </p>
                  </div>
                </button>

                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      {fileName} ({parseFormat?.toUpperCase()})
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      {items.length} encontradas · {selectedItems.length} selecionadas
                      {duplicateCount > 0 ? ` · ${duplicateCount} provável(is) duplicata(s)` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="pressable min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {items.every((i) => i.selected) ? 'Desmarcar tudo' : 'Marcar tudo'}
                    </button>
                    <button
                      type="button"
                      onClick={resetState}
                      className="pressable min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:bg-[#F4E6DF] dark:hover:bg-[#2B1F1B] cursor-pointer"
                    >
                      Trocar arquivo
                    </button>
                  </div>
                </div>

                {/* Optional bulk options for credit card / payables */}
                {(enableCreditCards || enablePayables) && (
                  <div
                    className={`grid grid-cols-1 gap-2.5 ${
                      enableCreditCards && enablePayables ? 'sm:grid-cols-2' : ''
                    }`}
                  >
                    {enableCreditCards && (
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                          Vincular a cartão (opcional)
                        </label>
                        <select
                          value={targetCardId}
                          onChange={(e) => setTargetCardId(e.target.value)}
                          className="lifeedy-field min-h-0 h-10 text-xs"
                        >
                          <option value="">Conta corrente / automático</option>
                          {creditCards.map((c) => (
                            <option key={c.id} value={c.id}>
                              Fatura {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {enablePayables && (
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                          Status das despesas importadas
                        </label>
                        <select
                          value={importStatus}
                          onChange={(e) => setImportStatus(e.target.value as TransactionStatus)}
                          className="lifeedy-field min-h-0 h-10 text-xs"
                        >
                          <option value="paid">Já pagas / liquidadas</option>
                          <option value="pending">Em aberto (a pagar)</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl overflow-hidden">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        item.isDuplicate
                          ? 'bg-amber-50/40 dark:bg-amber-950/15'
                          : 'bg-white dark:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleItem(item.id)}
                          aria-pressed={item.selected}
                          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            item.selected
                              ? 'bg-[#A9442E] border-[#A9442E] dark:bg-[#E07A5F] dark:border-[#E07A5F] text-white dark:text-[#191513]'
                              : 'border-[#D8CFC0] dark:border-[#3A322D] bg-white dark:bg-[#191513]'
                          }`}
                        >
                          {item.selected && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                            {item.date.split('-').reverse().join('/')}
                            {item.isDuplicate && item.duplicateReason ? (
                              <span className="text-amber-700 dark:text-amber-400 font-sans font-semibold">
                                {' · '}
                                {item.duplicateReason}
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-7 sm:pl-0">
                        <select
                          value={item.category}
                          onChange={(e) => updateItemCategory(item.id, e.target.value)}
                          aria-label={`Categoria de ${item.title}`}
                          className="h-9 px-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 max-w-[140px]"
                        >
                          {allCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>

                        <span
                          className={`text-xs sm:text-sm font-bold font-mono tabular-nums whitespace-nowrap min-w-[82px] text-right ${
                            item.type === 'receita'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {item.type === 'receita' ? '+' : '-'} {formatMoney(item.amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0 px-5 sm:px-7 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="pressable min-h-[44px] px-4 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={handleConfirmImport}
              className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white dark:text-[#191513] bg-[#A9442E] hover:bg-[#8E3624] dark:bg-[#E07A5F] dark:hover:bg-[#C9674D] disabled:opacity-40 cursor-pointer"
            >
              Importar ({selectedItems.length})
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
