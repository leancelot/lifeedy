import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  CopyPlus,
  CreditCard,
  FileSpreadsheet,
  Pencil,
  ReceiptText,
  Search,
  Settings2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppModulesConfig,
  DraftImageAttachment,
  FinanceCategory,
  PendingBankNotification,
  ScheduledValueMessage,
  Transaction,
  TransactionType,
} from '../../types';
import { ImageLightboxModal } from '../Common/ImageLightboxModal';
import {
  getEffectiveDueDate,
  getEffectiveTransactionStatus,
  MonthlyPayablesSummary,
} from '../../utils/financeCardAndPayablesUtils';
import { SpendingPeriodMode } from '../../utils/financeSpendingAnalytics';

interface FinanceMovementsTabProps {
  enabledModules: AppModulesConfig;
  periodMode?: SpendingPeriodMode;
  periodLabel?: string;
  onResetToMonthly?: () => void;
  todayStr: string;
  bankListenerSupported: boolean;
  bankListenerPermission: boolean;
  pendingBankNotifications: PendingBankNotification[];
  scheduledValueMessages: ScheduledValueMessage[];
  monthlyTransactionsCount: number;
  visibleTransactions: Transaction[];
  recordOnlyCount: number;
  payablesSummary: MonthlyPayablesSummary;
  filterType: 'all' | 'receita' | 'despesa' | 'pendentes' | 'registro';
  setFilterType: (val: 'all' | 'receita' | 'despesa' | 'pendentes' | 'registro') => void;
  categoryFilter: FinanceCategory | null;
  setCategoryFilter: (cat: FinanceCategory | null) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  cardNameById: Map<string, string>;
  paymentMethodLabels: Record<NonNullable<Transaction['paymentMethod']>, string>;
  formatMoney: (val: number) => string;
  getCategoryLabel: (cat: FinanceCategory) => string;
  onOpenBankListenerSettings: () => void;
  onRefreshBankListenerPermission: () => void;
  onOpenBankCaptureConfig: () => void;
  onApproveAllPendingBank: () => void;
  onClearPendingBank: () => void;
  onApprovePendingBank: (id: string) => void;
  onEditPendingBank: (item: PendingBankNotification) => void;
  onDismissPendingBank: (id: string) => void;
  onOpenStatementImport: () => void;
  onOpenPasteBankModal: () => void;
  onNewTransaction: (txType: TransactionType) => void;
  onEditTransaction: (tx: Transaction) => void;
  onToggleTransactionStatus: (id: string) => void;
  onRepeatTransactionToday: (tx: Transaction) => void;
  onDeleteTransactionRequest: (tx: Transaction) => void;
}

export const FinanceMovementsTab: React.FC<FinanceMovementsTabProps> = ({
  enabledModules,
  periodMode = 'monthly',
  periodLabel,
  onResetToMonthly,
  todayStr,
  bankListenerSupported,
  bankListenerPermission,
  pendingBankNotifications,
  scheduledValueMessages,
  monthlyTransactionsCount,
  visibleTransactions,
  recordOnlyCount,
  payablesSummary,
  filterType,
  setFilterType,
  categoryFilter,
  setCategoryFilter,
  searchQuery,
  setSearchQuery,
  cardNameById,
  paymentMethodLabels,
  formatMoney,
  getCategoryLabel,
  onOpenBankListenerSettings,
  onRefreshBankListenerPermission,
  onOpenBankCaptureConfig,
  onApproveAllPendingBank,
  onClearPendingBank,
  onApprovePendingBank,
  onEditPendingBank,
  onDismissPendingBank,
  onOpenStatementImport,
  onOpenPasteBankModal,
  onNewTransaction,
  onEditTransaction,
  onToggleTransactionStatus,
  onRepeatTransactionToday,
  onDeleteTransactionRequest,
}) => {
  const [previewMedia, setPreviewMedia] = useState<{
    image: DraftImageAttachment;
    title: string;
  } | null>(null);

  return (
    <div className="space-y-5 animate-tab-enter">
      {/* Android Notification Permission Banner */}
      {enabledModules.bankAutoCapture && bankListenerSupported && !bankListenerPermission && (
        <div className="bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F3E5CE] dark:bg-[#3A2E1D] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Captura Automática de Bancos, Google Wallet e SMS Desativada
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                Permita o acesso às notificações para capturar entradas e saídas de bancos, Google Wallet, SMS e apps manuais.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onOpenBankListenerSettings}
              className="px-4 py-2 min-h-[40px] rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold cursor-pointer transition-colors"
            >
              Ativar Acesso
            </button>
            <button
              type="button"
              onClick={onRefreshBankListenerPermission}
              className="px-3.5 py-2 min-h-[40px] rounded-full border border-[#E9D9BE] dark:border-[#4A3B26] text-[#8C5E22] dark:text-[#E2C8A0] text-xs font-semibold hover:bg-[#F3E5CE] dark:hover:bg-[#3A2E1D] cursor-pointer transition-colors"
            >
              Verificar
            </button>
            <button
              type="button"
              onClick={onOpenBankCaptureConfig}
              className="px-3.5 py-2 min-h-[40px] rounded-full border border-[#E9D9BE] dark:border-[#4A3B26] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold hover:bg-[#F3E5CE] dark:hover:bg-[#3A2E1D] cursor-pointer transition-colors inline-flex items-center gap-1"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Fontes</span>
            </button>
          </div>
        </div>
      )}

      {/* Full Bank Notification Review Queue */}
      {enabledModules.bankAutoCapture && pendingBankNotifications.length > 0 && (
        <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB] dark:border-[#2A2D35]">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                  Fila de Revisão Bancária
                </h3>
                <span className="font-mono text-xs font-bold text-[#E05A47] dark:text-[#F08070] tabular-nums">
                  ({pendingBankNotifications.length})
                </span>
              </div>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                Confira os lançamentos capturados antes de registrar em Movimentos
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onOpenBankCaptureConfig}
                className="flex items-center gap-1 px-3.5 py-2 min-h-[38px] rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Fontes</span>
              </button>
              {pendingBankNotifications.some((i) => !i.isScheduled) && (
                <button
                  type="button"
                  onClick={onApproveAllPendingBank}
                  title="Aprovar em lote apenas transações já ocorridas"
                  className="flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full bg-[#246A49] hover:bg-[#1D563B] text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>
                    {pendingBankNotifications.some((i) => i.isScheduled)
                      ? `Confirmar imediatos (${pendingBankNotifications.filter((i) => !i.isScheduled).length})`
                      : 'Confirmar todos'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={onClearPendingBank}
                className="px-3.5 py-2 min-h-[38px] rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold cursor-pointer transition-colors"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#F3F4F6] dark:divide-[#22252C]">
            {pendingBankNotifications.map((item) => {
              const isIncome = item.type === 'receita';
              const formattedDate = new Intl.DateTimeFormat('pt-BR', {
                day: 'numeric',
                month: 'short',
              }).format(new Date(item.date + 'T00:00:00'));

              const sourceKindTag =
                item.sourceKind === 'wallet'
                  ? 'Google Wallet'
                  : item.sourceKind === 'sms'
                    ? 'SMS'
                    : item.sourceKind === 'manual_app'
                      ? 'App Manual'
                      : item.sourceKind === 'scheduled_rule'
                        ? 'Programado'
                        : null;

              return (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isIncome
                          ? 'bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878]'
                          : 'bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72]'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowUpRight className="w-5 h-5" />
                      ) : (
                        <ArrowDownRight className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        <span className="font-semibold text-[#E05A47] dark:text-[#F08070]">
                          {item.bankName}
                        </span>
                        {sourceKindTag && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{sourceKindTag}</span>
                          </>
                        )}
                        {item.isScheduled && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#B46914] dark:text-[#E0A148]">
                              {item.scheduledLabel || 'Agendado'}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formattedDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getCategoryLabel(item.category)}</span>
                      </div>

                      <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] leading-snug break-words">
                        {item.title}
                      </p>

                      <p className="text-[11px] text-[#9CA3AF] line-clamp-1">
                        {item.rawText}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pl-13 sm:pl-0">
                    <span
                      className={`text-sm font-bold whitespace-nowrap font-mono tabular-nums ${
                        isIncome
                          ? 'text-[#246A49] dark:text-[#4AA878]'
                          : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatMoney(item.amount)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApprovePendingBank(item.id)}
                        title="Confirmar e lançar"
                        className="flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full bg-[#246A49] hover:bg-[#1D563B] text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Confirmar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditPendingBank(item)}
                        title="Editar antes de lançar"
                        aria-label={`Editar ${item.title}`}
                        className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDismissPendingBank(item.id)}
                        title="Descartar"
                        aria-label={`Descartar ${item.title}`}
                        className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#9CA3AF] hover:text-[#B93842] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Extrato Unificado */}
      <div className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 border-b border-[#F3F4F6] dark:border-[#22252C] pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filterType === 'all'
                  ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                  : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
              }`}
            >
              Todas ({monthlyTransactionsCount})
            </button>
            {enabledModules.payables && (
              <button
                type="button"
                onClick={() => setFilterType('pendentes')}
                className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filterType === 'pendentes'
                    ? 'bg-[#B46914] dark:bg-[#E0A148] text-white dark:text-[#111215]'
                    : payablesSummary.overdueCount > 0
                      ? 'bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72]'
                      : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                }`}
              >
                A pagar ({payablesSummary.pendingCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilterType('receita')}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filterType === 'receita'
                  ? 'bg-[#246A49] dark:bg-[#4AA878] text-white dark:text-[#111215]'
                  : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
              }`}
            >
              Receitas
            </button>
            <button
              type="button"
              onClick={() => setFilterType('despesa')}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filterType === 'despesa'
                  ? 'bg-[#B93842] dark:bg-[#E06A72] text-white dark:text-[#111215]'
                  : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
              }`}
            >
              Despesas
            </button>
            {(recordOnlyCount > 0 || filterType === 'registro') && (
              <button
                type="button"
                onClick={() => setFilterType('registro')}
                className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filterType === 'registro'
                    ? 'bg-[#B46914] dark:bg-[#E0A148] text-white dark:text-[#111215]'
                    : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                }`}
              >
                Só registro ({recordOnlyCount})
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar transações..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="lifeedy-field min-h-0 h-10 pl-8 pr-3 text-xs"
              />
            </div>

            {(enabledModules.receiptAndStatementImport || enabledModules.bankAutoCapture) && (
              <div className="flex items-center gap-2 flex-wrap">
                {enabledModules.receiptAndStatementImport && (
                  <button
                    type="button"
                    onClick={onOpenStatementImport}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#E9D9BE] dark:border-[#4A3B26] bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] hover:opacity-90 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Importar OFX/CSV</span>
                  </button>
                )}

                {enabledModules.bankAutoCapture && (
                  <>
                    <button
                      type="button"
                      onClick={onOpenPasteBankModal}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Colar aviso / SMS</span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenBankCaptureConfig}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>
                        Fontes & Apps
                        {scheduledValueMessages.filter((m) => m.enabled).length > 0
                          ? ` (${scheduledValueMessages.filter((m) => m.enabled).length})`
                          : ''}
                      </span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {periodMode !== 'monthly' && periodLabel && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F2F3F5] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] text-xs">
            <span className="text-[#6B7280] dark:text-[#9CA3AF]">
              Período ativo:{' '}
              <strong className="text-[#1A1B1E] dark:text-[#F4F5F7]">
                {periodLabel}
              </strong>
            </span>
            {onResetToMonthly && (
              <button
                type="button"
                onClick={onResetToMonthly}
                className="text-[#E05A47] dark:text-[#F08070] font-semibold hover:underline cursor-pointer whitespace-nowrap"
              >
                Voltar para mensal
              </button>
            )}
          </div>
        )}

        {categoryFilter && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] text-xs">
            <span className="text-[#1A1B1E] dark:text-[#F4F5F7]">
              Filtrado por categoria:{' '}
              <strong className="text-[#8C5E22] dark:text-[#E2C8A0]">
                {getCategoryLabel(categoryFilter)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setCategoryFilter(null)}
              className="flex items-center gap-1 text-[#8C5E22] dark:text-[#E2C8A0] font-semibold hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpar filtro</span>
            </button>
          </div>
        )}

        {visibleTransactions.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#F2F3F5] dark:bg-[#24272E] text-[#9CA3AF] flex items-center justify-center mx-auto">
              <CreditCard className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                {categoryFilter
                  ? 'Nenhuma transação nesta categoria'
                  : periodMode === 'monthly'
                    ? 'Nenhuma transação neste mês'
                    : 'Nenhuma transação neste período'}
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Lance uma compra, escaneie um QR Code ou importe avisos bancários.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {categoryFilter && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  className="pressable min-h-[38px] px-4 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-xs text-[#6B7280] dark:text-[#9CA3AF] font-semibold hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer"
                >
                  Ver todas as categorias
                </button>
              )}
              <button
                type="button"
                onClick={() => onNewTransaction(filterType === 'receita' ? 'receita' : 'despesa')}
                className="pressable min-h-[38px] px-5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-xs text-white dark:text-[#111215] font-semibold cursor-pointer"
              >
                + Adicionar transação
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleTransactions.map((tx) => {
              const isIncome = tx.type === 'receita';
              const isRecordOnly = Boolean(tx.ignoreInBalance);
              const txEffectiveStatus = getEffectiveTransactionStatus(tx);
              const isPendingExpense =
                enabledModules.payables &&
                !isIncome &&
                !isRecordOnly &&
                txEffectiveStatus === 'pending';
              const effectiveDue = getEffectiveDueDate(tx);
              const isOverdue = isPendingExpense && effectiveDue < todayStr;
              const isDueToday = isPendingExpense && effectiveDue === todayStr;
              const cardName = tx.cardId ? cardNameById.get(tx.cardId) : undefined;
              const formattedDate = new Intl.DateTimeFormat('pt-BR', {
                day: 'numeric',
                month: 'short',
              }).format(new Date(tx.date + 'T00:00:00'));

              return (
                <div
                  key={tx.id}
                  onClick={() => onEditTransaction(tx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEditTransaction(tx);
                    }
                  }}
                  className={`rounded-2xl border p-3.5 sm:p-4 transition-colors cursor-pointer space-y-3 ${
                    isOverdue
                      ? 'border-[#E7BFC3] dark:border-[#55262A] bg-[#F7E5E7]/50 dark:bg-[#2B1719]/50 hover:opacity-95'
                      : 'border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] hover:bg-[#F2F3F5] dark:hover:bg-[#1E2026]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isRecordOnly
                            ? 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#B46914] dark:text-[#E0A148]'
                            : isIncome
                              ? 'bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878]'
                              : isPendingExpense
                                ? 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#B46914] dark:text-[#E0A148]'
                                : 'bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72]'
                        }`}
                      >
                        {isRecordOnly ? (
                          <ReceiptText className="w-4 h-4" />
                        ) : isIncome ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : isPendingExpense ? (
                          <Clock className="w-4 h-4" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] leading-snug break-words">
                          {tx.title}
                        </p>

                        <div className="flex items-center gap-x-1.5 gap-y-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF] flex-wrap">
                          <span>{getCategoryLabel(tx.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formattedDate}</span>
                          {cardName ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{cardName}</span>
                            </>
                          ) : tx.paymentMethod ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {paymentMethodLabels[tx.paymentMethod] ||
                                  tx.paymentMethod.replace('_', ' ')}
                              </span>
                            </>
                          ) : null}
                          {tx.installmentNumber && tx.installmentTotal && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums font-semibold text-[#E05A47] dark:text-[#F08070]">
                                {tx.installmentNumber}/{tx.installmentTotal}
                              </span>
                            </>
                          )}
                          {tx.recurring && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#8C5E22] dark:text-[#E2C8A0] font-semibold">
                                Fixa
                              </span>
                            </>
                          )}
                          {isPendingExpense && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold font-mono tabular-nums ${
                                  isOverdue
                                    ? 'text-[#B93842] dark:text-[#E06A72]'
                                    : isDueToday
                                      ? 'text-[#B46914] dark:text-[#E0A148]'
                                      : 'text-[#B46914] dark:text-[#E0A148]'
                                }`}
                              >
                                {isOverdue
                                  ? `Vencida ${effectiveDue.split('-').reverse().slice(0, 2).join('/')}`
                                  : isDueToday
                                    ? 'Vence hoje'
                                    : `Vence ${effectiveDue.split('-').reverse().slice(0, 2).join('/')}`}
                              </span>
                            </>
                          )}
                          {isRecordOnly && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B46914] dark:text-[#E0A148] font-semibold">
                                Só registro
                              </span>
                            </>
                          )}
                        </div>

                        {tx.notes && (
                          <p className="text-[11px] text-[#9CA3AF] line-clamp-2 break-words">
                            {tx.notes}
                          </p>
                        )}

                        {tx.images && tx.images.length > 0 && (
                          <div className="flex items-center gap-1.5 pt-1 overflow-x-auto pb-0.5">
                            {tx.images.slice(0, 4).map((img, idx) => (
                              <button
                                key={img.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewMedia({ image: img, title: tx.title });
                                }}
                                aria-label={`Ver comprovante ou foto ${idx + 1} de ${tx.title}`}
                                className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#1A1C21] shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                              >
                                <img
                                  src={img.dataUrl}
                                  alt={img.caption || tx.title}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                            {tx.images.length > 4 && (
                              <span className="text-[11px] font-mono font-semibold text-[#6B7280] dark:text-[#9CA3AF] px-1">
                                +{tx.images.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 pt-0.5 text-right">
                      <span
                        className={`block text-sm sm:text-base font-bold whitespace-nowrap font-mono tabular-nums ${
                          isRecordOnly
                            ? 'text-[#9CA3AF]'
                            : isIncome
                              ? 'text-[#246A49] dark:text-[#4AA878]'
                              : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                        }`}
                      >
                        {isRecordOnly
                          ? formatMoney(tx.amount)
                          : `${isIncome ? '+' : '-'} ${formatMoney(tx.amount)}`}
                      </span>
                      {isPendingExpense && (
                        <span className="block text-[10px] font-semibold text-[#B46914] dark:text-[#E0A148] whitespace-nowrap">
                          em aberto
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E5E7EB]/80 dark:border-[#2A2D35] flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isPendingExpense && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTransactionStatus(tx.id);
                          }}
                          aria-label={`Dar baixa em ${tx.title}`}
                          className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full bg-[#246A49] hover:bg-[#1D563B] text-white text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Pagar</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRepeatTransactionToday(tx);
                        }}
                        title="Multiplicar este lançamento para hoje"
                        aria-label={`Multiplicar ${tx.title} hoje`}
                        className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#1A1C21] text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer transition-colors"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                        <span>Multiplicar</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTransaction(tx);
                        }}
                        title="Editar lançamento"
                        aria-label={`Editar ${tx.title}`}
                        className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#1A1C21] text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTransactionRequest(tx);
                      }}
                      title="Excluir lançamento"
                      aria-label={`Excluir ${tx.title}`}
                      className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-[#E7BFC3] dark:border-[#55262A] bg-[#F7E5E7]/70 dark:bg-[#2B1719] text-[11px] font-semibold text-[#B93842] dark:text-[#E06A72] hover:opacity-90 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ImageLightboxModal
        image={previewMedia?.image || null}
        title={previewMedia?.title}
        onClose={() => setPreviewMedia(null)}
      />
    </div>
  );
};
