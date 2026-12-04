import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Flame,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  AppModulesConfig,
  BudgetLimit,
  CreditCardAccount,
  CustomFinanceCategory,
  FinanceCategory,
  FinancialGoal,
  Transaction,
  TransactionType,
} from '../../types';
import { MonthlyBudgetAlert } from '../../utils/budgetAlertsUtils';
import {
  getEffectiveDueDate,
  MonthlyCardInvoice,
  MonthlyComparisonSummary,
  MonthlyPayablesSummary,
} from '../../utils/financeCardAndPayablesUtils';
import { getFinanceCategoryColor } from '../../utils/financeCategoryUtils';
import { PendingRecurringExpense } from '../../utils/financeForecastUtils';
import {
  PeriodSpendingAnalytics,
  SpendingPeriodMode,
} from '../../utils/financeSpendingAnalytics';
import { MonthlyComparisonChart } from './MonthlyComparisonChart';

interface FinanceOverviewTabProps {
  enabledModules: AppModulesConfig;
  periodMode: SpendingPeriodMode;
  analytics: PeriodSpendingAnalytics;
  monthlyBudgetAlerts: MonthlyBudgetAlert[];
  totalExpense: number;
  payablesSummary: MonthlyPayablesSummary;
  cardInvoices: MonthlyCardInvoice[];
  creditCards: CreditCardAccount[];
  recurringPending: PendingRecurringExpense[];
  recurringPendingTotal: number;
  showRecurringDetails: boolean;
  setShowRecurringDetails: React.Dispatch<React.SetStateAction<boolean>>;
  comparisonSummary: MonthlyComparisonSummary;
  categoryExpenses: Record<string, number>;
  customCategories: CustomFinanceCategory[];
  budgetLimits: BudgetLimit[];
  financialGoals: FinancialGoal[];
  formatMoney: (val: number) => string;
  getCategoryLabel: (cat: FinanceCategory) => string;
  onSelectFilterAndOpenMovements: (
    filter: 'all' | 'receita' | 'despesa' | 'pendentes' | 'registro',
    category?: FinanceCategory | null
  ) => void;
  onNewTransaction: (txType: TransactionType, initialCategory?: FinanceCategory) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onOpenBudgetModal: () => void;
  onOpenCardManager: () => void;
  onSelectInvoice: (inv: MonthlyCardInvoice) => void;
  onPayCardInvoice: (pendingIds: string[], cardName: string) => void;
  onLaunchSingleRecurring: (item: PendingRecurringExpense) => void;
  onLaunchAllPendingRecurring: () => void;
  onDismissRecurringForMonth: (key: string) => void;
  onSelectMonth: (year: number, monthIdx: number) => void;
  onOpenNewGoal: () => void;
  onOpenEditGoal: (goal: FinancialGoal) => void;
  onDeleteGoal: (id: string) => void;
  onQuickUpdateGoalAmount: (id: string, nextAmount: number) => void;
  onOpenAddToGoal: (goal: { id: string; title: string }) => void;
}

type CategoryScopeFilter = 'all' | 'routine' | 'investments';

export const FinanceOverviewTab: React.FC<FinanceOverviewTabProps> = ({
  enabledModules,
  periodMode,
  analytics,
  monthlyBudgetAlerts,
  totalExpense,
  payablesSummary,
  cardInvoices,
  creditCards,
  recurringPending,
  recurringPendingTotal,
  showRecurringDetails,
  setShowRecurringDetails,
  comparisonSummary,
  categoryExpenses,
  customCategories,
  budgetLimits,
  financialGoals,
  formatMoney,
  getCategoryLabel,
  onSelectFilterAndOpenMovements,
  onNewTransaction,
  onEditTransaction,
  onOpenBudgetModal,
  onOpenCardManager,
  onSelectInvoice,
  onPayCardInvoice,
  onLaunchSingleRecurring,
  onLaunchAllPendingRecurring,
  onDismissRecurringForMonth,
  onSelectMonth,
  onOpenNewGoal,
  onOpenEditGoal,
  onDeleteGoal,
  onQuickUpdateGoalAmount,
  onOpenAddToGoal,
}) => {
  const [categoryScope, setCategoryScope] = useState<CategoryScopeFilter>('all');
  const [showAllCategories, setShowAllCategories] = useState(false);

  const hasPayables = enabledModules.payables && payablesSummary.pendingCount > 0;
  const hasInvoices =
    enabledModules.creditCards && (cardInvoices.length > 0 || creditCards.length > 0);
  const hasRecurring = recurringPending.length > 0;
  const hasCommitments = hasPayables || hasInvoices || hasRecurring;

  const configuredBudgets = budgetLimits.filter((b) => b.monthlyLimit > 0);
  const budgetByCategory = useMemo(
    () => new Map(configuredBudgets.map((b) => [b.category, b.monthlyLimit])),
    [configuredBudgets]
  );

  const filteredCategories = useMemo(() => {
    return analytics.categories.filter((cat) => {
      if (categoryScope === 'routine') return !cat.isInvestment;
      if (categoryScope === 'investments') return cat.isInvestment;
      return true;
    });
  }, [analytics.categories, categoryScope]);

  const maxFilteredAmount = filteredCategories[0]?.amount || 0;
  const scopeTotalAmount = useMemo(
    () => filteredCategories.reduce((sum, item) => sum + item.amount, 0),
    [filteredCategories]
  );

  const visibleCategories = showAllCategories
    ? filteredCategories
    : filteredCategories.slice(0, 6);

  const highestSpend = analytics.highestRoutineExpense || analytics.highestOutflowOverall;

  return (
    <div className="space-y-4 animate-tab-enter">
      {enabledModules.budgetsAndGoals && monthlyBudgetAlerts.length > 0 && (
        <div className="rounded-2xl border border-[#E9D9BE] dark:border-[#4A3B26] bg-[#FAF2E4] dark:bg-[#231D16] px-4 py-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#B46914] dark:text-[#E0A148] shrink-0 mt-0.5" />
            <div className="text-xs text-[#1A1B1E] dark:text-[#F4F5F7] space-y-0.5">
              <p className="font-bold">
                {monthlyBudgetAlerts.some((a) => a.level === 'exceeded')
                  ? 'Limite mensal ultrapassado'
                  : 'Atenção aos limites de orçamento'}
              </p>
              <p className="text-[#6B7280] dark:text-[#9CA3AF] leading-relaxed">
                {monthlyBudgetAlerts
                  .slice(0, 3)
                  .map((a) => `${getCategoryLabel(a.category)} (${a.percent}%)`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBudgetModal}
            className="pressable px-3.5 py-1.5 rounded-full text-[11px] font-semibold bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] cursor-pointer shrink-0"
          >
            Ajustar
          </button>
        </div>
      )}

      {/* Bloco 1 · Hero de Gastos, Entradas (% comprometido) e Investimentos */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Card 1: Gastos do dia a dia */}
        <div
          onClick={() => {
            hapticSelection();
            onSelectFilterAndOpenMovements('despesa', null);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectFilterAndOpenMovements('despesa', null);
            }
          }}
          className="pressable min-w-0 bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] hover:border-[#B93842] dark:hover:border-[#E06A72] rounded-2xl p-4 cursor-pointer flex flex-col justify-between gap-2 transition-colors"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] min-w-0 truncate">
              Gastos do dia a dia
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                hapticImpactLight();
                onNewTransaction('despesa');
              }}
              title="Adicionar novo gasto"
              aria-label="Adicionar gasto"
              className="pressable h-7 px-3 rounded-full bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72] hover:opacity-90 text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>Gasto</span>
            </button>
          </div>

          <div className="font-editorial-num text-xl sm:text-2xl font-bold tracking-tight text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
            {formatMoney(analytics.routineSpendTotal)}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            {analytics.routineDeltaPct !== null ? (
              <span
                className={`inline-flex items-center gap-1 font-semibold truncate ${
                  analytics.routineDeltaPct <= 0
                    ? 'text-[#246A49] dark:text-[#4AA878]'
                    : 'text-[#B93842] dark:text-[#E06A72]'
                }`}
              >
                {analytics.routineDeltaPct <= 0 ? (
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {analytics.routineDeltaPct > 0 ? '+' : ''}
                  {analytics.routineDeltaPct}% vs. {analytics.bounds.previousLabel}
                </span>
              </span>
            ) : (
              <span className="text-[#9CA3AF] truncate font-sans">
                {analytics.routineSpendCount} saída(s) de consumo
              </span>
            )}
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B93842] dark:text-[#E06A72] shrink-0" />
          </div>
        </div>

        {/* Card 2: Entradas & % sobre as entradas */}
        <div
          onClick={() => {
            hapticSelection();
            onSelectFilterAndOpenMovements('receita', null);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectFilterAndOpenMovements('receita', null);
            }
          }}
          className="pressable min-w-0 bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] hover:border-[#246A49] dark:hover:border-[#4AA878] rounded-2xl p-4 cursor-pointer flex flex-col justify-between gap-2 transition-colors"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] min-w-0 truncate">
              Entradas registradas
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                hapticImpactLight();
                onNewTransaction('receita');
              }}
              title="Adicionar nova entrada"
              aria-label="Adicionar entrada"
              className="pressable h-7 px-3 rounded-full bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] hover:opacity-90 text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>Entrada</span>
            </button>
          </div>

          <div className="font-editorial-num text-xl sm:text-2xl font-bold tracking-tight text-[#246A49] dark:text-[#4AA878] truncate">
            {formatMoney(analytics.incomeTotal)}
          </div>

          {analytics.incomeTotal > 0 ? (
            <div className="space-y-1.5">
              <div className="w-full h-1.5 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] overflow-hidden flex">
                <div
                  className={`h-full transition-all duration-300 ${
                    (analytics.routineSpendIncomePct ?? 0) > 95
                      ? 'bg-[#B93842] dark:bg-[#E06A72]'
                      : (analytics.routineSpendIncomePct ?? 0) > 75
                        ? 'bg-[#B46914] dark:bg-[#E0A148]'
                        : 'bg-[#1A1B1E] dark:bg-[#F4F5F7]'
                  }`}
                  style={{
                    width: `${Math.min(100, analytics.routineSpendIncomePct ?? 0)}%`,
                  }}
                />
                {analytics.investedTotal > 0 && (
                  <div
                    className="h-full bg-[#246A49] dark:bg-[#4AA878] transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100 - Math.min(100, analytics.routineSpendIncomePct ?? 0),
                          analytics.investedIncomePct ?? 0
                        )
                      )}%`,
                    }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  {analytics.totalOutflowsIncomePct}% das entradas em saídas
                </span>
                <span className="text-[#9CA3AF] shrink-0">{analytics.incomeCount}x</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span className="truncate">Sem entradas neste período</span>
              <ArrowDownLeft className="w-3.5 h-3.5 text-[#246A49] dark:text-[#4AA878] shrink-0" />
            </div>
          )}
        </div>

        {/* Card 3: Investimentos Separados */}
        <div
          onClick={() => {
            hapticSelection();
            onSelectFilterAndOpenMovements('despesa', 'investimentos');
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectFilterAndOpenMovements('despesa', 'investimentos');
            }
          }}
          className="pressable min-w-0 bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] hover:border-[#246A49] dark:hover:border-[#4AA878] rounded-2xl p-4 cursor-pointer flex flex-col justify-between gap-2 transition-colors"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] min-w-0 truncate">
              Investimentos
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                hapticImpactLight();
                onNewTransaction('despesa', 'investimentos');
              }}
              title="Registrar novo aporte"
              aria-label="Registrar aporte"
              className="pressable h-7 px-3 rounded-full bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] hover:opacity-90 text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>Aporte</span>
            </button>
          </div>

          <div className="font-editorial-num text-xl sm:text-2xl font-semibold tracking-tight text-[#246A49] dark:text-[#4AA878] truncate">
            {formatMoney(analytics.investedTotal)}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
            <span className="truncate">
              {analytics.investedIncomePct !== null
                ? `${analytics.investedIncomePct}% das entradas · ${analytics.investedCount} aporte(s)`
                : `${analytics.investedCount} aporte(s) separado(s)`}
            </span>
            <Sparkles className="w-3.5 h-3.5 text-[#246A49] dark:text-[#4AA878] shrink-0" />
          </div>
        </div>
      </div>

      {/* Bloco 2 · Raio-X do Período: Média Diária, Maior Gasto e Previsão / Comparativo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* Média Diária */}
        <div className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              Média diária de gastos
            </span>
            <CalendarClock className="w-4 h-4 text-[#E05A47] dark:text-[#F08070] shrink-0" />
          </div>
          <div className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
            {formatMoney(analytics.dailyAverageRoutineSpend)}
            <span className="text-xs font-medium text-[#9CA3AF]">/dia</span>
          </div>
          <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums truncate">
            Base de {analytics.bounds.elapsedDays} dia(s) · Total saídas: {formatMoney(analytics.totalOutflows)}
          </p>
        </div>

        {/* Maior Gasto do Período */}
        <div
          onClick={() => {
            if (!highestSpend) return;
            hapticSelection();
            if (onEditTransaction) {
              onEditTransaction(highestSpend.transaction);
            } else {
              onSelectFilterAndOpenMovements('despesa', highestSpend.category);
            }
          }}
          role={highestSpend ? 'button' : undefined}
          tabIndex={highestSpend ? 0 : undefined}
          onKeyDown={(e) => {
            if (!highestSpend) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (onEditTransaction) {
                onEditTransaction(highestSpend.transaction);
              } else {
                onSelectFilterAndOpenMovements('despesa', highestSpend.category);
              }
            }
          }}
          className={`bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 space-y-1.5 ${
            highestSpend
              ? 'pressable cursor-pointer hover:border-[#1A1B1E] dark:hover:border-[#F4F5F7] transition-colors'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              Maior gasto do período
            </span>
            <Flame className="w-4 h-4 text-[#B93842] dark:text-[#E06A72] shrink-0" />
          </div>

          {highestSpend ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  {highestSpend.title}
                </span>
                <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-[#B93842] dark:text-[#E06A72] shrink-0">
                  {formatMoney(highestSpend.amount)}
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums truncate">
                {getCategoryLabel(highestSpend.category)} ·{' '}
                {highestSpend.date.split('-').reverse().join('/')}
              </p>
            </>
          ) : (
            <p className="text-xs text-[#9CA3AF] pt-1">
              Nenhum gasto registrado neste período.
            </p>
          )}
        </div>

        {/* Previsão até o fim do mês (mês vigente) OU Comparativo contra período anterior */}
        {analytics.monthForecast ? (
          <div className="sm:col-span-2 lg:col-span-1 bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                Previsão até o fim do mês
              </span>
              <span className="text-[11px] font-semibold text-[#B46914] dark:text-[#E0A148] font-mono tabular-nums">
                +{analytics.monthForecast.remainingDays}d
              </span>
            </div>
            <div className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#B46914] dark:text-[#E0A148]">
              {formatMoney(analytics.monthForecast.projectedRoutineTotal)}
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums truncate">
              {analytics.monthForecast.pendingRecurringTotal > 0
                ? `Inclui ${formatMoney(analytics.monthForecast.pendingRecurringTotal)} fixas · ~${formatMoney(analytics.monthForecast.dailyVariableRate)}/dia`
                : `Ritmo variável: ~${formatMoney(analytics.monthForecast.dailyVariableRate)}/dia`}
            </p>
          </div>
        ) : (
          <div className="sm:col-span-2 lg:col-span-1 bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                Comparativo vs. {analytics.bounds.previousLabel}
              </span>
              {analytics.routineDeltaAmount <= 0 ? (
                <TrendingDown className="w-4 h-4 text-[#246A49] dark:text-[#4AA878] shrink-0" />
              ) : (
                <TrendingUp className="w-4 h-4 text-[#B93842] dark:text-[#E06A72] shrink-0" />
              )}
            </div>
            <div
              className={`font-mono tabular-nums text-lg sm:text-xl font-bold ${
                analytics.routineDeltaAmount <= 0
                  ? 'text-[#246A49] dark:text-[#4AA878]'
                  : 'text-[#B93842] dark:text-[#E06A72]'
              }`}
            >
              {analytics.routineDeltaAmount > 0 ? '+' : ''}
              {formatMoney(analytics.routineDeltaAmount)}
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums truncate">
              Anterior: {formatMoney(analytics.previousRoutineSpendTotal)}
              {analytics.routineDeltaPct !== null
                ? ` (${analytics.routineDeltaPct > 0 ? '+' : ''}${analytics.routineDeltaPct}%)`
                : ''}
            </p>
          </div>
        )}
      </div>

      {/* Bloco 3 · Top Categorias (Cards com Barra e Filtro) */}
      <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-[#E05A47] dark:text-[#F08070] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Top Categorias · {analytics.bounds.label}
              </h3>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                Onde você mais concentrou gastos ou investimentos — toque no card para ver em Movimentos
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filtrar top categorias"
            className="inline-flex items-center p-1 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] shrink-0 self-start sm:self-auto"
          >
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'routine', label: 'Gastos comuns' },
                { id: 'investments', label: 'Investimentos' },
              ] as const
            ).map((opt) => {
              const active = categoryScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCategoryScope(opt.id);
                    setShowAllCategories(false);
                  }}
                  aria-pressed={active}
                  className={`px-3 min-h-[32px] rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredCategories.length === 0 ? (
          <div className="py-8 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center mx-auto">
              <PieChartIcon className="w-5 h-5" />
            </div>
            <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              {categoryScope === 'investments'
                ? 'Nenhum aporte registrado na categoria Investimentos neste período.'
                : 'Nenhuma saída registrada neste período.'}
            </p>
            <button
              type="button"
              onClick={() =>
                onNewTransaction(
                  'despesa',
                  categoryScope === 'investments' ? 'investimentos' : undefined
                )
              }
              className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-xs font-semibold text-white dark:text-[#111215] cursor-pointer"
            >
              {categoryScope === 'investments'
                ? '+ Registrar primeiro aporte'
                : '+ Registrar primeira despesa'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Barra composta proporcional */}
            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-[#F2F3F5] dark:bg-[#24272E]">
              {filteredCategories.map((cat) => {
                const pct = scopeTotalAmount > 0 ? (cat.amount / scopeTotalAmount) * 100 : 0;
                const color = getFinanceCategoryColor(cat.category, customCategories);
                return (
                  <button
                    key={cat.category}
                    type="button"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                    title={`${getCategoryLabel(cat.category)}: ${formatMoney(cat.amount)} (${pct.toFixed(1)}%)`}
                    className="h-full transition-opacity hover:opacity-80 cursor-pointer"
                    onClick={() => onSelectFilterAndOpenMovements('despesa', cat.category)}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {visibleCategories.map((cat, idx) => {
                const color = getFinanceCategoryColor(cat.category, customCategories);
                const sharePct =
                  scopeTotalAmount > 0
                    ? Math.round((cat.amount / scopeTotalAmount) * 100)
                    : 0;
                const barWidthPct =
                  maxFilteredAmount > 0
                    ? Math.max(6, Math.round((cat.amount / maxFilteredAmount) * 100))
                    : 0;
                const monthlyLimit =
                  periodMode === 'monthly' ? budgetByCategory.get(cat.category) : undefined;
                const budgetPct =
                  monthlyLimit && monthlyLimit > 0
                    ? Math.round((cat.amount / monthlyLimit) * 100)
                    : null;

                return (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onSelectFilterAndOpenMovements('despesa', cat.category);
                    }}
                    className="pressable text-left p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] hover:border-[#1A1B1E] dark:hover:border-[#F4F5F7] transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-mono tabular-nums font-bold text-[#9CA3AF] shrink-0">
                          #{idx + 1}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                          {getCategoryLabel(cat.category)}
                        </span>
                      </div>

                      {cat.isInvestment ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] text-[10px] font-semibold whitespace-nowrap shrink-0">
                          Investimento
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-[#6B7280] dark:text-[#9CA3AF] shrink-0">
                          {sharePct}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-base font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                        {formatMoney(cat.amount)}
                      </span>
                      <span className="text-[11px] text-[#9CA3AF]">
                        {cat.count} lanç.
                      </span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidthPct}%`, backgroundColor: color }}
                      />
                    </div>

                    {budgetPct !== null && monthlyLimit !== undefined && (
                      <p
                        className={`text-[10px] font-mono tabular-nums truncate ${
                          budgetPct > 100
                            ? 'text-[#B93842] dark:text-[#E06A72] font-semibold'
                            : 'text-[#6B7280] dark:text-[#9CA3AF]'
                        }`}
                      >
                        Limite mensal: {formatMoney(monthlyLimit)} ({budgetPct}%)
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {filteredCategories.length > 6 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setShowAllCategories((prev) => !prev);
                  }}
                  className="text-xs font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {showAllCategories
                      ? 'Mostrar menos'
                      : `Ver todas (${filteredCategories.length})`}
                  </span>
                  {showAllCategories ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Bloco 4 · Evolução Temporal */}
      {enabledModules.monthlyComparisonChart && (
        <MonthlyComparisonChart
          comparison={comparisonSummary}
          periodMode={periodMode}
          selectedYear={analytics.bounds.referenceYear}
          formatMoney={formatMoney}
          onSelectMonth={onSelectMonth}
        />
      )}

      {/* Bloco 5 · Compromissos do Mês (Contas a pagar + Faturas de Cartão + Contas fixas) */}
      {hasCommitments && (
        <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Compromissos do Mês
              </h3>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                Vencimentos em aberto, faturas de cartão e contas recorrentes
              </p>
            </div>
            {hasInvoices && (
              <button
                type="button"
                onClick={onOpenCardManager}
                className="text-xs font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline cursor-pointer shrink-0 whitespace-nowrap"
              >
                Gerenciar cartões
              </button>
            )}
          </div>

          <div className="space-y-3 divide-y divide-[#F3F4F6] dark:divide-[#22252C]">
            {/* 1. Contas a Pagar */}
            {hasPayables && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 first:pt-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      payablesSummary.overdueCount > 0
                        ? 'bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72]'
                        : 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#B46914] dark:text-[#E0A148]'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                      {payablesSummary.pendingCount} conta(s) a pagar ({formatMoney(payablesSummary.totalPending)})
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                      {payablesSummary.overdueCount > 0
                        ? `${payablesSummary.overdueCount} vencida(s)`
                        : payablesSummary.dueTodayCount > 0
                          ? `${payablesSummary.dueTodayCount} vence(m) hoje`
                          : `Próximo vencimento em ${getEffectiveDueDate(
                              payablesSummary.pendingTransactions[0]
                            )
                              .split('-')
                              .reverse()
                              .slice(0, 2)
                              .join('/')}`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    onSelectFilterAndOpenMovements('pendentes', null);
                  }}
                  className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold cursor-pointer shrink-0"
                >
                  Dar baixa
                </button>
              </div>
            )}

            {/* 2. Faturas de Cartão */}
            {hasInvoices && (
              <div id="finance-invoices-section" className="pt-3 first:pt-0 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                  <CreditCard className="w-3.5 h-3.5 text-[#E05A47] dark:text-[#F08070]" />
                  <span>Faturas de Cartão</span>
                </div>

                {cardInvoices.length === 0 ? (
                  <p className="text-xs text-[#9CA3AF]">
                    Nenhum gasto no cartão registrado neste mês.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {cardInvoices.map((inv) => {
                      const pendingIds = inv.items
                        .filter((i) => i.status === 'pending')
                        .map((i) => i.id);
                      const statusLabel =
                        inv.items.length === 0
                          ? 'Sem gastos'
                          : inv.status === 'paid'
                            ? 'Paga'
                            : inv.status === 'closed'
                              ? 'Fechada'
                              : 'Aberta';

                      return (
                        <div
                          key={inv.cardId}
                          onClick={() => onSelectInvoice(inv)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectInvoice(inv);
                            }
                          }}
                          className="pressable p-3.5 rounded-xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] hover:border-[#1A1B1E] dark:hover:border-[#F4F5F7] transition-colors cursor-pointer space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: inv.color }}
                              />
                              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                                {inv.cardName}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                inv.status === 'paid'
                                  ? 'text-[#246A49] dark:text-[#4AA878]'
                                  : inv.status === 'closed'
                                    ? 'text-[#B46914] dark:text-[#E0A148]'
                                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-base font-bold font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]">
                              {formatMoney(inv.total)}
                            </span>
                            <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                              {inv.dueDate
                                ? `Vence ${inv.dueDate.split('-').reverse().slice(0, 2).join('/')}`
                                : `${inv.items.length} item(ns)`}
                            </span>
                          </div>

                          {pendingIds.length > 0 && (
                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPayCardInvoice(pendingIds, inv.cardName);
                                }}
                                className="pressable min-h-[32px] px-3 rounded-full bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] hover:opacity-90 text-[11px] font-semibold cursor-pointer"
                              >
                                Pagar fatura
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3. Contas Fixas Pendentes */}
            {hasRecurring && (
              <div className="pt-3 first:pt-0 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#B46914] dark:text-[#E0A148] flex items-center justify-center shrink-0">
                      <Repeat className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                        {recurringPending.length} conta(s) fixa(s) pendente(s) neste mês
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                        Fixas a lançar: {formatMoney(recurringPendingTotal)} · Total do mês após fixas:{' '}
                        {formatMoney(totalExpense + recurringPendingTotal)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setShowRecurringDetails((prev) => !prev);
                      }}
                      className="pressable h-9 px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showRecurringDetails ? 'Ocultar' : 'Revisar'}</span>
                      {showRecurringDetails ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onLaunchAllPendingRecurring}
                      className="pressable h-9 px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Lançar todas</span>
                    </button>
                  </div>
                </div>

                {showRecurringDetails && (
                  <div className="divide-y divide-[#F3F4F6] dark:divide-[#22252C] border-t border-[#F3F4F6] dark:border-[#22252C] pt-1">
                    {recurringPending.map((item) => (
                      <div
                        key={item.key}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                            {getCategoryLabel(item.category)} ·{' '}
                            {item.suggestedDate.split('-').reverse().join('/')}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono tabular-nums font-bold text-[#B93842] dark:text-[#E06A72] mr-1">
                            {formatMoney(item.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onLaunchSingleRecurring(item)}
                            className="pressable h-8 px-3 rounded-full bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] hover:opacity-90 text-[11px] font-semibold cursor-pointer"
                          >
                            Lançar
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissRecurringForMonth(item.key)}
                            title="Ignorar neste mês"
                            aria-label={`Ignorar ${item.title} neste mês`}
                            className="pressable w-8 h-8 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Bloco 6 · Orçamentos do Mês */}
      {enabledModules.budgetsAndGoals && (
        <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Orçamentos do Mês
              </h3>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                Tetos mensais por categoria — toque para filtrar ou ajustar o limite
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBudgetModal}
              className="text-xs text-[#E05A47] dark:text-[#F08070] font-semibold hover:underline cursor-pointer shrink-0"
            >
              Editar limites
            </button>
          </div>

          {configuredBudgets.length === 0 ? (
            <div className="py-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] flex items-center justify-center mx-auto">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                Nenhum teto de gasto configurado ainda
              </p>
              <button
                type="button"
                onClick={onOpenBudgetModal}
                className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-xs text-white dark:text-[#111215] font-semibold cursor-pointer"
              >
                Configurar limites por categoria
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {configuredBudgets.map((budgetObj) => {
                const cat = budgetObj.category;
                const spent = categoryExpenses[cat] || 0;
                const limit = budgetObj.monthlyLimit;
                const percent = Math.round((spent / limit) * 100);
                const isOver = spent > limit;
                const remaining = limit - spent;

                return (
                  <div
                    key={cat}
                    onClick={() => onSelectFilterAndOpenMovements('despesa', cat)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectFilterAndOpenMovements('despesa', cat);
                      }
                    }}
                    className={`pressable p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                      isOver
                        ? 'border-[#E7BFC3] dark:border-[#55262A] bg-[#F7E5E7]/45 dark:bg-[#2B1719]/60'
                        : 'border-[#E5E7EB] dark:border-[#2A2D35] hover:border-[#1A1B1E] dark:hover:border-[#F4F5F7] bg-[#F7F8FA] dark:bg-[#111215]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                        {getCategoryLabel(cat)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-bold font-mono tabular-nums ${
                            isOver
                              ? 'text-[#B93842] dark:text-[#E06A72]'
                              : 'text-[#6B7280] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {percent}%
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenBudgetModal();
                          }}
                          title={`Ajustar limite de ${getCategoryLabel(cat)}`}
                          aria-label={`Ajustar limite de ${getCategoryLabel(cat)}`}
                          className="w-7 h-7 rounded-full hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                      <span className="font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                        {formatMoney(spent)} / {formatMoney(limit)}
                      </span>
                      <span
                        className={
                          isOver
                            ? 'text-[#B93842] dark:text-[#E06A72] font-semibold'
                            : 'text-[#246A49] dark:text-[#4AA878] font-medium'
                        }
                      >
                        {isOver
                          ? `+${formatMoney(spent - limit)} acima`
                          : `Restam ${formatMoney(remaining)}`}
                      </span>
                    </div>

                    <div className="w-full bg-[#F2F3F5] dark:bg-[#24272E] h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOver
                            ? 'bg-[#B93842] dark:bg-[#E06A72]'
                            : percent > 80
                              ? 'bg-[#B46914] dark:bg-[#E0A148]'
                              : 'bg-[#246A49] dark:bg-[#4AA878]'
                        }`}
                        style={{ width: `${Math.min(100, percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Bloco 7 · Metas Financeiras */}
      {enabledModules.budgetsAndGoals && (
        <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 text-[#E05A47] dark:text-[#F08070] shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                  Metas Financeiras
                </h3>
                <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                  Aporte valores em 1 toque ou ajuste prazos e alvos
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenNewGoal}
              className="pressable flex items-center gap-1 text-xs font-semibold text-white dark:text-[#111215] bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] px-4 h-9 rounded-full cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Meta</span>
            </button>
          </div>

          {financialGoals.length === 0 ? (
            <div className="py-8 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center mx-auto">
                <Target className="w-5 h-5" />
              </div>
              <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                Nenhuma meta financeira cadastrada ainda
              </p>
              <button
                type="button"
                onClick={onOpenNewGoal}
                className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-xs text-white dark:text-[#111215] font-semibold cursor-pointer"
              >
                Criar primeira meta
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {financialGoals.map((goal) => {
                const percent =
                  goal.targetAmount > 0
                    ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                    : 0;
                const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);

                let monthlySuggested: number | null = null;
                if (remaining > 0 && goal.targetDate) {
                  const targetDt = new Date(`${goal.targetDate}T12:00:00`);
                  const now = new Date();
                  const monthsDiff =
                    (targetDt.getFullYear() - now.getFullYear()) * 12 +
                    (targetDt.getMonth() - now.getMonth());
                  if (monthsDiff >= 1) {
                    monthlySuggested = remaining / monthsDiff;
                  }
                }

                return (
                  <div
                    key={goal.id}
                    className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            {goal.title}
                          </h4>
                          <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                            {remaining === 0
                              ? 'Meta alcançada!'
                              : `Faltam ${formatMoney(remaining)}`}
                            {monthlySuggested !== null && (
                              <>
                                {' · '}
                                <span>{formatMoney(monthlySuggested)}/mês</span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenEditGoal(goal)}
                            title="Editar meta"
                            aria-label={`Editar ${goal.title}`}
                            className="pressable w-8 h-8 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGoal(goal.id)}
                            title="Excluir meta"
                            aria-label={`Excluir ${goal.title}`}
                            className="pressable w-8 h-8 rounded-full text-[#9CA3AF] hover:text-[#B93842] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums">
                        <span className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                          {formatMoney(goal.currentAmount)}
                        </span>
                        <span className="text-[#6B7280] dark:text-[#9CA3AF]">
                          Alvo: {formatMoney(goal.targetAmount)} ({percent}%)
                        </span>
                      </div>

                      <div className="w-full bg-[#F2F3F5] dark:bg-[#24272E] h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            remaining === 0
                              ? 'bg-[#246A49] dark:bg-[#4AA878]'
                              : 'bg-[#1A1B1E] dark:bg-[#F4F5F7]'
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 border-t border-[#E5E7EB]/80 dark:border-[#2A2D35]">
                      {[50, 100].map((quickVal) => (
                        <button
                          key={quickVal}
                          type="button"
                          onClick={() => {
                            hapticSuccess();
                            onQuickUpdateGoalAmount(goal.id, goal.currentAmount + quickVal);
                          }}
                          className="pressable h-8 px-3 rounded-full bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] hover:border-[#246A49] text-[11px] font-bold font-mono tabular-nums text-[#246A49] dark:text-[#4AA878] cursor-pointer whitespace-nowrap"
                        >
                          +{quickVal}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => onOpenAddToGoal({ id: goal.id, title: goal.title })}
                        className="pressable ml-auto h-8 px-3 rounded-full bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] hover:opacity-90 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        + Outro valor
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
