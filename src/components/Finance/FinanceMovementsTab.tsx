import React from 'react';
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
  FinanceCategory,
  PendingBankNotification,
  ScheduledValueMessage,
  Transaction,
  TransactionType,
} from '../../types';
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
  return (
    <div className="space-y-5 animate-tab-enter">
      {/* Android Notification Permission Banner */}
      {enabledModules.bankAutoCapture && bankListenerSupported && !bankListenerPermission && (
        <div className="bg-[#F8EFE2]/80 dark:bg-[#241E15] border border-[#E7D3B3] dark:border-[#4A3B26] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFE2CE] dark:bg-[#3A2E1D] text-[#B46914] dark:text-[#E0A148] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1D1816] dark:text-[#F5EFE6]">
                Captura Automática de Bancos, Google Wallet e SMS Desativada
              </h3>
              <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] mt-0.5">
                Permita o acesso às notificações para capturar entradas e saídas de bancos, Google Wallet, SMS e apps manuais.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onOpenBankListenerSettings}
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-[#B46914] hover:bg-[#9B580E] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Ativar Acesso
            </button>
            <button
              type="button"
              onClick={onRefreshBankListenerPermission}
              className="px-3 py-2 min-h-[40px] rounded-xl border border-[#E7D3B3] dark:border-[#4A3B26] text-[#7D470B] dark:text-[#E0A148] text-xs font-semibold hover:bg-[#EFE2CE] dark:hover:bg-[#3A2E1D] cursor-pointer transition-colors"
            >
              Verificar
            </button>
            <button
              type="button"
              onClick={onOpenBankCaptureConfig}
              className="px-3 py-2 min-h-[40px] rounded-xl border border-[#E7D3B3] dark:border-[#4A3B26] text-[#1D1816] dark:text-[#F5EFE6] text-xs font-semibold hover:bg-[#EFE2CE] dark:hover:bg-[#3A2E1D] cursor-pointer transition-colors inline-flex items-center gap-1"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Fontes</span>
            </button>
          </div>
        </div>
      )}

      {/* Full Bank Notification Review Queue */}
      {enabledModules.bankAutoCapture && pendingBankNotifications.length > 0 && (
        <section className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9] dark:border-[#2C2522]">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                  Fila de Revisão Bancária
                </h3>
                <span className="font-mono text-xs font-bold text-[#A9442E] dark:text-[#E07A5F] tabular-nums">
                  ({pendingBankNotifications.length})
                </span>
              </div>
              <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] mt-0.5">
                Confira os lançamentos capturados antes de registrar em Movimentos
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onOpenBankCaptureConfig}
                className="flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Fontes</span>
              </button>
              {pendingBankNotifications.some((i) => !i.isScheduled) && (
                <button
                  type="button"
                  onClick={onApproveAllPendingBank}
                  title="Aprovar em lote apenas transações já ocorridas"
                  className="flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#246A49] hover:bg-[#1D563B] text-white text-xs font-semibold cursor-pointer transition-colors"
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
                className="px-3 py-2 min-h-[38px] rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-xs font-semibold cursor-pointer transition-colors"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#EFE9DF] dark:divide-[#241E1B]">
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
                      <div className="flex items-center gap-1.5 flex-wrap text-xs text-[#5C534E] dark:text-[#AFA69F]">
                        <span className="font-semibold text-[#A9442E] dark:text-[#E07A5F]">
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

                      <p className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] leading-snug break-words">
                        {item.title}
                      </p>

                      <p className="text-[11px] text-[#8D827A] line-clamp-1">
                        {item.rawText}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pl-13 sm:pl-0">
                    <span
                      className={`text-sm font-bold whitespace-nowrap font-mono tabular-nums ${
                        isIncome
                          ? 'text-[#246A49] dark:text-[#4AA878]'
                          : 'text-[#1D1816] dark:text-[#F5EFE6]'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatMoney(item.amount)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApprovePendingBank(item.id)}
                        title="Confirmar e lançar"
                        className="flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl bg-[#246A49] hover:bg-[#1D563B] text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Confirmar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditPendingBank(item)}
                        title="Editar antes de lançar"
                        aria-label={`Editar ${item.title}`}
                        className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDismissPendingBank(item.id)}
                        title="Descartar"
                        aria-label={`Descartar ${item.title}`}
                        className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-[#8D827A] hover:text-[#B93842] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] cursor-pointer transition-colors"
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
      <div className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 border-b border-[#E5DEC9] dark:border-[#2C2522] pb-2">
          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`pb-2 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border-b-2 -mb-2 ${
                filterType === 'all'
                  ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#1D1816] dark:text-[#F5EFE6]'
                  : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
              }`}
            >
              Todas ({monthlyTransactionsCount})
            </button>
            {enabledModules.payables && (
              <button
                type="button"
                onClick={() => setFilterType('pendentes')}
                className={`pb-2 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border-b-2 -mb-2 ${
                  filterType === 'pendentes'
                    ? 'border-[#B46914] dark:border-[#E0A148] text-[#B46914] dark:text-[#E0A148]'
                    : payablesSummary.overdueCount > 0
                      ? 'border-transparent text-[#B93842] dark:text-[#E06A72]'
                      : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
                }`}
              >
                A pagar ({payablesSummary.pendingCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilterType('receita')}
              className={`pb-2 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border-b-2 -mb-2 ${
                filterType === 'receita'
                  ? 'border-[#246A49] dark:border-[#4AA878] text-[#246A49] dark:text-[#4AA878]'
                  : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
              }`}
            >
              Receitas
            </button>
            <button
              type="button"
              onClick={() => setFilterType('despesa')}
              className={`pb-2 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border-b-2 -mb-2 ${
                filterType === 'despesa'
                  ? 'border-[#B93842] dark:border-[#E06A72] text-[#B93842] dark:text-[#E06A72]'
                  : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
              }`}
            >
              Despesas
            </button>
            {(recordOnlyCount > 0 || filterType === 'registro') && (
              <button
                type="button"
                onClick={() => setFilterType('registro')}
                className={`pb-2 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border-b-2 -mb-2 ${
                  filterType === 'registro'
                    ? 'border-[#B46914] dark:border-[#E0A148] text-[#B46914] dark:text-[#E0A148]'
                    : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
                }`}
              >
                Só registro ({recordOnlyCount})
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8D827A] pointer-events-none" />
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
                    className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#E5CBBF] dark:border-[#4A3229] bg-[#F4E6DF]/70 dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] hover:opacity-90 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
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
                      className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#13100E] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Colar aviso / SMS</span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenBankCaptureConfig}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#13100E] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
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
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#EFE9DF]/70 dark:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522] text-xs">
            <span className="text-[#5C534E] dark:text-[#AFA69F]">
              Período ativo:{' '}
              <strong className="text-[#1D1816] dark:text-[#F5EFE6]">
                {periodLabel}
              </strong>
            </span>
            {onResetToMonthly && (
              <button
                type="button"
                onClick={onResetToMonthly}
                className="text-[#A9442E] dark:text-[#E07A5F] font-semibold hover:underline cursor-pointer whitespace-nowrap"
              >
                Voltar para mensal
              </button>
            )}
          </div>
        )}

        {categoryFilter && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F4E6DF]/70 dark:bg-[#2B1F1B] border border-[#E5CBBF] dark:border-[#4A3229] text-xs">
            <span className="text-[#1D1816] dark:text-[#F5EFE6]">
              Filtrado por categoria:{' '}
              <strong className="text-[#A9442E] dark:text-[#E07A5F]">
                {getCategoryLabel(categoryFilter)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setCategoryFilter(null)}
              className="flex items-center gap-1 text-[#A9442E] dark:text-[#E07A5F] font-semibold hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpar filtro</span>
            </button>
          </div>
        )}

        {visibleTransactions.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EFE9DF] dark:bg-[#241E1B] text-[#8D827A] flex items-center justify-center mx-auto">
              <CreditCard className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#1D1816] dark:text-[#F5EFE6]">
                {categoryFilter
                  ? 'Nenhuma transação nesta categoria'
                  : periodMode === 'monthly'
                    ? 'Nenhuma transação neste mês'
                    : 'Nenhuma transação neste período'}
              </p>
              <p className="text-xs text-[#5C534E] dark:text-[#AFA69F]">
                Lance uma compra, escaneie um QR Code ou importe avisos bancários.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {categoryFilter && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  className="pressable min-h-[38px] px-3.5 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-xs text-[#5C534E] dark:text-[#AFA69F] font-semibold hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
                >
                  Ver todas as categorias
                </button>
              )}
              <button
                type="button"
                onClick={() => onNewTransaction(filterType === 'receita' ? 'receita' : 'despesa')}
                className="pressable min-h-[38px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-xs text-white font-semibold cursor-pointer"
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
                      : 'border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#13100E] hover:bg-[#EFE9DF]/60 dark:hover:bg-[#1E1916]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isRecordOnly
                            ? 'bg-[#F8EFE2] dark:bg-[#2C2317] text-[#B46914] dark:text-[#E0A148]'
                            : isIncome
                              ? 'bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878]'
                              : isPendingExpense
                                ? 'bg-[#F8EFE2] dark:bg-[#2C2317] text-[#B46914] dark:text-[#E0A148]'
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
                        <p className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] leading-snug break-words">
                          {tx.title}
                        </p>

                        <div className="flex items-center gap-x-1.5 gap-y-0.5 text-xs text-[#5C534E] dark:text-[#AFA69F] flex-wrap">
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
                              <span className="font-mono tabular-nums font-semibold text-[#A9442E] dark:text-[#E07A5F]">
                                {tx.installmentNumber}/{tx.installmentTotal}
                              </span>
                            </>
                          )}
                          {tx.recurring && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#A9442E] dark:text-[#E07A5F] font-semibold">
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
                          <p className="text-[11px] text-[#8D827A] line-clamp-2 break-words">
                            {tx.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 pt-0.5 text-right">
                      <span
                        className={`block text-sm sm:text-base font-bold whitespace-nowrap font-mono tabular-nums ${
                          isRecordOnly
                            ? 'text-[#8D827A]'
                            : isIncome
                              ? 'text-[#246A49] dark:text-[#4AA878]'
                              : 'text-[#1D1816] dark:text-[#F5EFE6]'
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

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E5DEC9]/70 dark:border-[#2C2522] flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isPendingExpense && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTransactionStatus(tx.id);
                          }}
                          aria-label={`Dar baixa em ${tx.title}`}
                          className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-[#246A49] hover:bg-[#1D563B] text-white text-[11px] font-semibold cursor-pointer transition-colors"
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
                        className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] text-[11px] font-semibold text-[#1D1816] dark:text-[#F5EFE6] hover:border-[#A9442E] hover:text-[#A9442E] dark:hover:text-[#E07A5F] cursor-pointer transition-colors"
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
                        className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] text-[11px] font-semibold text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer transition-colors"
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
                      className="pressable inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 rounded-xl border border-[#E7BFC3] dark:border-[#55262A] bg-[#F7E5E7]/70 dark:bg-[#2B1719] text-[11px] font-semibold text-[#B93842] dark:text-[#E06A72] hover:opacity-90 cursor-pointer transition-colors"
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
    </div>
  );
};
