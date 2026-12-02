import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Cake,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ReceiptText,
  Sparkles,
  Target,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { hapticSelection } from '../../services/hapticsService';
import { LocalCalendarEvent, TransactionType } from '../../types';
import { formatLocalDateIso } from '../../utils/dateUtils';
import {
  computeMonthlyCardInvoices,
  computeMonthlyPayablesSummary,
} from '../../utils/financeCardAndPayablesUtils';
import { isInvestmentCategory } from '../../utils/financeSpendingAnalytics';
import type { QuickCreateRequest } from '../Common/QuickCreateModal';
import { DraftsSection } from './DraftsSection';
import { WeatherGreetingWidget } from './WeatherGreetingWidget';

interface DashboardViewProps {
  setCurrentTab: (tab: string) => void;
  showTourPrompt?: boolean;
  onOpenQuickTour?: () => void;
  onDismissTourPrompt?: () => void;
  isFinanceLocked?: boolean;
  quickDraftFocusToken?: number;
  onOpenQuickCreate?: (req: QuickCreateRequest) => void;
  onOpenQuickTransaction?: (txType: TransactionType) => void;
  onOpenFinanceSection?: (section: 'payables' | 'invoices') => void;
}

const getEventDateKey = (ev: LocalCalendarEvent): string => {
  if (ev.start?.date) return ev.start.date.slice(0, 10);
  if (ev.start?.dateTime) return formatLocalDateIso(new Date(ev.start.dateTime));
  return '';
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  setCurrentTab,
  showTourPrompt = false,
  onOpenQuickTour,
  onDismissTourPrompt,
  isFinanceLocked = false,
  quickDraftFocusToken = 0,
  onOpenQuickCreate,
  onOpenQuickTransaction,
  onOpenFinanceSection,
}) => {
  const { userName, enabledModules } = useWorkspace();
  const { calendarEvents } = usePlanner();
  const {
    transactions,
    creditCards,
    customCategories,
    financialGoals,
    formatMoney,
    hideValues,
    toggleHideValues,
  } = useFinance();

  const [isAgendaMinimized, setIsAgendaMinimized] = useState(false);

  const now = new Date();
  const todayStr = formatLocalDateIso(now);
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const currentHour = now.getHours();

  const monthlyFlow = useMemo(() => {
    let income = 0;
    let routineExpense = 0;
    let invested = 0;
    let count = 0;
    for (const tx of transactions) {
      if (tx.ignoreInBalance) continue;
      const d = new Date(`${tx.date}T00:00:00`);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        count += 1;
        if (tx.type === 'receita') {
          income += tx.amount;
        } else if (tx.type === 'despesa') {
          if (isInvestmentCategory(tx.category, customCategories)) {
            invested += tx.amount;
          } else {
            routineExpense += tx.amount;
          }
        }
      }
    }
    const totalOutflows = routineExpense + invested;
    const routineIncomePct =
      income > 0 ? Math.round((routineExpense / income) * 100) : null;
    const totalOutflowsIncomePct =
      income > 0 ? Math.round((totalOutflows / income) * 100) : null;

    return {
      income,
      routineExpense,
      invested,
      totalOutflows,
      routineIncomePct,
      totalOutflowsIncomePct,
      count,
    };
  }, [transactions, customCategories, currentMonth, currentYear]);

  const currentMonthLabel = useMemo(() => {
    const raw = now.toLocaleDateString('pt-BR', { month: 'long' });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [now]);

  const payablesSummary = useMemo(
    () =>
      computeMonthlyPayablesSummary(
        transactions,
        currentYear,
        currentMonth,
        todayStr
      ),
    [transactions, currentYear, currentMonth, todayStr]
  );

  const cardInvoices = useMemo(
    () =>
      enabledModules.creditCards
        ? computeMonthlyCardInvoices(
            transactions,
            creditCards,
            currentYear,
            currentMonth,
            todayStr
          )
        : [],
    [enabledModules.creditCards, transactions, creditCards, currentYear, currentMonth, todayStr]
  );

  const pendingInvoices = useMemo(
    () => cardInvoices.filter((inv) => inv.pendingTotal > 0),
    [cardInvoices]
  );

  const pendingInvoicesTotal = useMemo(
    () => pendingInvoices.reduce((acc, inv) => acc + inv.pendingTotal, 0),
    [pendingInvoices]
  );

  const greetingText = useMemo(() => {
    const base = currentHour < 12 ? 'Bom dia' : currentHour < 18 ? 'Boa tarde' : 'Boa noite';
    const firstName = userName?.trim().split(/\s+/)[0];
    return firstName ? `${base}, ${firstName}` : base;
  }, [currentHour, userName]);

  const formattedTodayLabel = useMemo(() => {
    const raw = new Date(`${todayStr}T12:00:00`).toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [todayStr]);

  const todayAgendaCount = useMemo(
    () => calendarEvents.filter((ev) => getEventDateKey(ev) === todayStr).length,
    [calendarEvents, todayStr]
  );

  const upcomingAgendaItems = useMemo(() => {
    const nowMs = Date.now();
    return calendarEvents
      .map((ev) => {
        const dateKey = getEventDateKey(ev);
        if (!dateKey || dateKey < todayStr) return null;
        const sortMs = ev.start?.dateTime
          ? new Date(ev.start.dateTime).getTime()
          : new Date(`${dateKey}T00:00:00`).getTime();
        const endMs = ev.end?.dateTime
          ? new Date(ev.end.dateTime).getTime()
          : new Date(`${dateKey}T23:59:59`).getTime();
        if (dateKey === todayStr && ev.start?.dateTime && endMs < nowMs) return null;
        return { ev, dateKey, sortMs };
      })
      .filter((item): item is { ev: LocalCalendarEvent; dateKey: string; sortMs: number } =>
        Boolean(item)
      )
      .sort((a, b) => a.sortMs - b.sortMs)
      .slice(0, 4);
  }, [calendarEvents, todayStr]);

  const focusGoal = useMemo(() => {
    if (financialGoals.length === 0) return null;
    const active = financialGoals.filter(
      (g) => g.currentAmount < g.targetAmount && g.targetAmount > 0
    );
    if (active.length > 0) {
      return [...active].sort(
        (a, b) => b.currentAmount / b.targetAmount - a.currentAmount / a.targetAmount
      )[0];
    }
    return financialGoals[0];
  }, [financialGoals]);

  const focusGoalPct = useMemo(() => {
    if (!focusGoal || focusGoal.targetAmount <= 0) return 0;
    return Math.min(100, Math.round((focusGoal.currentAmount / focusGoal.targetAmount) * 100));
  }, [focusGoal]);

  const renderEventIcon = (category?: LocalCalendarEvent['eventCategory']) => {
    if (category === 'birthday') {
      return <Cake className="w-4 h-4 text-[#B45769] dark:text-[#E2899A]" />;
    }
    if (category === 'holiday' || category === 'commemorative') {
      return <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />;
    }
    return <Calendar className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />;
  };

  const hasRightColumn = enabledModules.dashboardDrafts || enabledModules.budgetsAndGoals;
  const nextPayable = payablesSummary.pendingTransactions[0];
  const primaryPendingInvoice = pendingInvoices[0];

  const showPayablesAlert =
    !isFinanceLocked && enabledModules.payables && payablesSummary.pendingCount > 0;
  const showInvoiceHighlight =
    !isFinanceLocked && enabledModules.creditCards && Boolean(primaryPendingInvoice);

  const triggerTransactionCreate = (txType: TransactionType) => {
    if (isFinanceLocked) {
      setCurrentTab('financas');
      return;
    }
    if (onOpenQuickCreate) {
      onOpenQuickCreate({ tab: 'transaction', initialTxType: txType });
    } else if (onOpenQuickTransaction) {
      onOpenQuickTransaction(txType);
    } else {
      setCurrentTab('financas');
    }
  };

  return (
    <div className="max-w-6xl mx-auto pb-8 space-y-5">
      {/* Masthead Editorial */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2.5 border-b border-[#E5DEC9] dark:border-[#2C2522]">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C534E] dark:text-[#AFA69F]">
            {formattedTodayLabel}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6] text-balance">
            {greetingText}
          </h1>
        </div>

        {enabledModules.dashboardWeather && <WeatherGreetingWidget />}
      </header>

      {showTourPrompt && onOpenQuickTour && (
        <div className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5CBBF] dark:border-[#4A3229] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                Conheça o novo Livedia em 4 passos
              </p>
              <p className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] truncate">
                Atalhos rápidos, módulo financeiro e notificações
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                onOpenQuickTour();
              }}
              className="pressable min-h-[40px] px-3 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Ver tour
            </button>
            {onDismissTourPrompt && (
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onDismissTourPrompt();
                }}
                aria-label="Dispensar tour rápido"
                className="pressable w-10 h-10 rounded-xl text-[#8D827A] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cockpit Assimétrico 12 colunas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna Principal (7/12): Fluxo do Mês + Agenda */}
        <div className={`${hasRightColumn ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-5`}>
          {/* Card Executivo: Fluxo do Mês */}
          <section className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6] truncate">
                  Fluxo de {currentMonthLabel}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    if (isFinanceLocked) {
                      hapticSelection();
                      setCurrentTab('financas');
                      return;
                    }
                    toggleHideValues();
                  }}
                  title={
                    isFinanceLocked
                      ? 'Desbloquear em Finanças'
                      : hideValues
                        ? 'Mostrar valores'
                        : 'Ocultar valores'
                  }
                  aria-label={
                    isFinanceLocked
                      ? 'Desbloquear gastos em Finanças'
                      : hideValues
                        ? 'Mostrar valores'
                        : 'Ocultar valores'
                  }
                  aria-pressed={!isFinanceLocked && hideValues}
                  className="pressable w-9 h-9 rounded-xl text-[#8D827A] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  {isFinanceLocked || hideValues ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setCurrentTab('financas');
                }}
                className="pressable min-h-[36px] px-2 -mr-2 rounded-lg text-xs font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:bg-[#F4E6DF]/70 dark:hover:bg-[#2B1F1B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Abrir Finanças</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Hero Gastos do Mês */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCurrentTab('financas');
                  }}
                  title="Abrir análise completa em Finanças"
                  className="text-left cursor-pointer hover:opacity-85 transition-opacity min-w-0 text-[#1D1816] dark:text-[#F5EFE6]"
                >
                  <span className="block text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F] mb-0.5">
                    Total gasto em {currentMonthLabel}
                  </span>
                  <span className="block font-editorial-num text-3xl sm:text-4xl font-semibold tracking-tight truncate">
                    {isFinanceLocked ? 'R$ •••••' : formatMoney(monthlyFlow.routineExpense)}
                  </span>
                </button>

                {isFinanceLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setCurrentTab('financas');
                    }}
                    className="pressable min-h-[40px] px-3.5 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#13100E] text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#A9442E] dark:text-[#E07A5F]" />
                    <span>Desbloquear</span>
                  </button>
                ) : (
                  <div className="text-left sm:text-right space-y-0.5 font-mono tabular-nums">
                    {monthlyFlow.totalOutflowsIncomePct !== null ? (
                      <p
                        className={`text-xs font-bold ${
                          monthlyFlow.totalOutflowsIncomePct > 95
                            ? 'text-[#B93842] dark:text-[#E06A72]'
                            : monthlyFlow.totalOutflowsIncomePct > 75
                              ? 'text-[#B46914] dark:text-[#E0A148]'
                              : 'text-[#246A49] dark:text-[#4AA878]'
                        }`}
                      >
                        {monthlyFlow.routineIncomePct}% das entradas em gastos
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-[#5C534E] dark:text-[#AFA69F] font-sans">
                        Sem entradas registradas no mês
                      </p>
                    )}
                    {monthlyFlow.invested > 0 && (
                      <p className="text-[11px] font-semibold text-[#246A49] dark:text-[#4AA878]">
                        Investido no mês: {formatMoney(monthlyFlow.invested)}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!isFinanceLocked && monthlyFlow.income > 0 && (
                <div className="space-y-1">
                  <div className="w-full h-2 rounded-full bg-[#EFE9DF] dark:bg-[#241E1B] overflow-hidden flex">
                    <div
                      className={`h-full transition-all duration-300 ${
                        (monthlyFlow.routineIncomePct ?? 0) > 95
                          ? 'bg-[#B93842] dark:bg-[#E06A72]'
                          : (monthlyFlow.routineIncomePct ?? 0) > 75
                            ? 'bg-[#B46914] dark:bg-[#E0A148]'
                            : 'bg-[#A9442E] dark:bg-[#E07A5F]'
                      }`}
                      style={{
                        width: `${Math.min(100, monthlyFlow.routineIncomePct ?? 0)}%`,
                      }}
                    />
                    {monthlyFlow.invested > 0 && (
                      <div
                        className="h-full bg-[#246A49] dark:bg-[#4AA878] transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100 - Math.min(100, monthlyFlow.routineIncomePct ?? 0),
                              Math.round((monthlyFlow.invested / monthlyFlow.income) * 100)
                            )
                          )}%`,
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 3 Indicadores em Linha */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-3 sm:gap-y-0 sm:divide-x divide-[#E5DEC9] dark:divide-[#2C2522] border-t border-[#E5DEC9] dark:border-[#2C2522] pt-3.5">
              <div className="pr-3">
                <span className="text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F] flex items-center gap-1">
                  <ArrowDownLeft className="w-3 h-3 text-[#246A49] dark:text-[#4AA878]" />
                  <span>Entradas registradas</span>
                </span>
                <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-[#246A49] dark:text-[#4AA878] truncate">
                  {isFinanceLocked ? 'R$ •••' : formatMoney(monthlyFlow.income)}
                </p>
              </div>

              <div className="pl-3 sm:px-4 border-l border-[#E5DEC9] dark:border-[#2C2522] sm:border-l-0">
                <span className="text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F] flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3 text-[#B93842] dark:text-[#E06A72]" />
                  <span>Total de saídas</span>
                </span>
                <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-[#B93842] dark:text-[#E06A72] truncate">
                  {isFinanceLocked ? 'R$ •••' : formatMoney(monthlyFlow.totalOutflows)}
                </p>
              </div>

              <div className="col-span-2 sm:col-span-1 pt-2.5 sm:pt-0 sm:pl-4 border-t sm:border-t-0 border-[#EFE9DF] dark:border-[#241E1B]">
                {enabledModules.payables ? (
                  <>
                    <span className="text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F] flex items-center gap-1">
                      <ReceiptText className="w-3 h-3 text-[#B46914] dark:text-[#E0A148]" />
                      <span>
                        A vencer
                        {payablesSummary.pendingCount > 0 ? ` · ${payablesSummary.pendingCount}` : ''}
                      </span>
                    </span>
                    <p
                      className={`mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums truncate ${
                        payablesSummary.overdueCount > 0 && !isFinanceLocked
                          ? 'text-[#B93842] dark:text-[#E06A72]'
                          : 'text-[#1D1816] dark:text-[#F5EFE6]'
                      }`}
                    >
                      {isFinanceLocked ? 'R$ •••' : formatMoney(payablesSummary.totalPending)}
                    </p>
                  </>
                ) : enabledModules.creditCards ? (
                  <>
                    <span className="text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F] flex items-center gap-1">
                      <CreditCard className="w-3 h-3 text-[#A9442E] dark:text-[#E07A5F]" />
                      <span>
                        Faturas{pendingInvoices.length > 0 ? ` · ${pendingInvoices.length}` : ''}
                      </span>
                    </span>
                    <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-[#1D1816] dark:text-[#F5EFE6] truncate">
                      {isFinanceLocked ? 'R$ •••' : formatMoney(pendingInvoicesTotal)}
                    </p>
                  </>
                ) : (
                  <>
                    <span className="text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F]">
                      Movimentos no mês
                    </span>
                    <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-[#1D1816] dark:text-[#F5EFE6]">
                      {isFinanceLocked ? '••' : monthlyFlow.count}
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Destaque de Contas a Vencer e Faturas */}
            {(showPayablesAlert || showInvoiceHighlight) && (
              <div className="pt-3 border-t border-[#E5DEC9] dark:border-[#2C2522] space-y-1.5">
                {showPayablesAlert && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      if (onOpenFinanceSection) {
                        onOpenFinanceSection('payables');
                      } else {
                        setCurrentTab('financas');
                      }
                    }}
                    className="pressable w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF7F2] dark:bg-[#13100E] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-semibold truncate ${
                          payablesSummary.overdueCount > 0
                            ? 'text-[#B93842] dark:text-[#E06A72]'
                            : payablesSummary.dueTodayCount > 0
                              ? 'text-[#B46914] dark:text-[#E0A148]'
                              : 'text-[#1D1816] dark:text-[#F5EFE6]'
                        }`}
                      >
                        {payablesSummary.overdueCount > 0
                          ? `${payablesSummary.overdueCount} conta(s) vencida(s)`
                          : payablesSummary.dueTodayCount > 0
                            ? `${payablesSummary.dueTodayCount} conta(s) vence(m) hoje`
                            : nextPayable
                              ? `Próxima conta: ${nextPayable.title}`
                              : `${payablesSummary.pendingCount} conta(s) em aberto`}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] truncate">
                        {payablesSummary.overdueCount > 0 || payablesSummary.dueTodayCount > 0
                          ? `${formatMoney(payablesSummary.overdueTotal + payablesSummary.dueTodayTotal)} em urgência · ${payablesSummary.pendingCount} pendente(s) no mês`
                          : nextPayable
                            ? `Vence em ${(nextPayable.dueDate || nextPayable.date).split('-').reverse().slice(0, 2).join('/')} · ${formatMoney(nextPayable.amount)}`
                            : formatMoney(payablesSummary.totalPending)}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#8D827A] shrink-0" />
                  </button>
                )}

                {showInvoiceHighlight && primaryPendingInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      if (onOpenFinanceSection) {
                        onOpenFinanceSection('invoices');
                      } else {
                        setCurrentTab('financas');
                      }
                    }}
                    className="pressable w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF7F2] dark:bg-[#13100E] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: primaryPendingInvoice.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                          Fatura {primaryPendingInvoice.cardName}
                          {pendingInvoices.length > 1 ? ` (+${pendingInvoices.length - 1})` : ''}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] truncate">
                          {primaryPendingInvoice.status === 'closed' ? 'Fechada' : 'Em aberto'}
                          {primaryPendingInvoice.dueDate
                            ? ` · vence ${primaryPendingInvoice.dueDate.split('-').reverse().slice(0, 2).join('/')}`
                            : ''}{' '}
                          · {formatMoney(primaryPendingInvoice.pendingTotal)}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#8D827A] shrink-0" />
                  </button>
                )}
              </div>
            )}

            {/* Atalhos Diretos */}
            <div className="pt-2 border-t border-[#E5DEC9] dark:border-[#2C2522] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  triggerTransactionCreate('despesa');
                }}
                className="pressable flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo gasto</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  triggerTransactionCreate('receita');
                }}
                className="pressable min-h-[44px] px-4 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#13100E] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-[#1D1816] dark:text-[#F5EFE6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#246A49] dark:text-[#4AA878]" />
                <span>Entrada</span>
              </button>
            </div>
          </section>

          {/* Card: Agenda do Dia */}
          <section className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setIsAgendaMinimized((prev) => !prev);
                  }}
                  title={isAgendaMinimized ? 'Expandir Agenda' : 'Minimizar Agenda'}
                  aria-label={isAgendaMinimized ? 'Expandir Agenda' : 'Minimizar Agenda'}
                  aria-expanded={!isAgendaMinimized}
                  className="pressable w-9 h-9 -ml-2 rounded-xl hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-[#5C534E] dark:text-[#AFA69F] flex items-center justify-center cursor-pointer shrink-0"
                >
                  {isAgendaMinimized ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronUp className="w-4 h-4" />
                  )}
                </button>
                <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6] truncate">
                  Agenda
                </h2>
                {todayAgendaCount > 0 && !isAgendaMinimized && (
                  <span className="text-xs text-[#5C534E] dark:text-[#AFA69F] font-mono tabular-nums whitespace-nowrap shrink-0">
                    · {todayAgendaCount} hoje
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setCurrentTab('agenda');
                }}
                className="pressable min-h-[36px] px-2 -mr-2 rounded-lg text-xs font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:bg-[#F4E6DF]/70 dark:hover:bg-[#2B1F1B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Abrir Agenda</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!isAgendaMinimized &&
              (upcomingAgendaItems.length > 0 ? (
                <div className="divide-y divide-[#EFE9DF] dark:divide-[#241E1B]">
                  {upcomingAgendaItems.map(({ ev, dateKey }) => {
                    const timeLabel = ev.start?.dateTime
                      ? new Date(ev.start.dateTime).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Dia todo';
                    const dateLabel =
                      dateKey === todayStr
                        ? 'Hoje'
                        : new Date(`${dateKey}T12:00:00`).toLocaleDateString('pt-BR', {
                            day: '2-digit',
                            month: 'short',
                          });

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setCurrentTab('agenda');
                        }}
                        className="pressable w-[calc(100%+1rem)] min-h-[48px] px-2 py-2.5 -mx-2 rounded-xl hover:bg-[#FAF7F2] dark:hover:bg-[#13100E] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-xl bg-[#FAF7F2] dark:bg-[#13100E] border border-[#E5DEC9] dark:border-[#2C2522] flex items-center justify-center shrink-0">
                          {renderEventIcon(ev.eventCategory)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                            {ev.summary || 'Compromisso'}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] truncate">
                            {dateLabel} · {timeLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    if (onOpenQuickCreate) {
                      onOpenQuickCreate({ tab: 'event', initialDate: todayStr });
                    } else {
                      setCurrentTab('agenda');
                    }
                  }}
                  className="pressable w-[calc(100%+1rem)] min-h-[48px] px-2 py-2.5 -mx-2 rounded-xl hover:bg-[#FAF7F2] dark:hover:bg-[#13100E] flex items-center gap-3 text-left cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#FAF7F2] dark:bg-[#13100E] border border-[#E5DEC9] dark:border-[#2C2522] flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-[#8D827A]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                      Nenhum compromisso próximo
                    </p>
                    <p className="text-[11px] text-[#5C534E] dark:text-[#AFA69F]">
                      Toque para agendar ou revisar sua semana
                    </p>
                  </div>
                </button>
              ))}
          </section>
        </div>

        {/* Coluna Secundária (5/12): Foco de Meta (apenas leitura/link) + Rascunhos */}
        {hasRightColumn && (
          <div className="lg:col-span-5 space-y-5">
            {enabledModules.budgetsAndGoals && !isFinanceLocked && focusGoal && (
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setCurrentTab('financas');
                }}
                className="pressable w-full text-left bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] hover:border-[#D8CFC0] dark:hover:border-[#3A322D] rounded-2xl p-4 space-y-2.5 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5C534E] dark:text-[#AFA69F] inline-flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[#246A49] dark:text-[#4AA878]" />
                    <span>Meta em foco</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] inline-flex items-center gap-1">
                    <span>Gerenciar em Finanças</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    {focusGoal.title}
                  </p>
                  <span className="text-xs font-mono tabular-nums font-bold text-[#246A49] dark:text-[#4AA878] shrink-0">
                    {hideValues ? '••%' : `${focusGoalPct}%`}
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[#EFE9DF] dark:bg-[#241E1B] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#246A49] dark:bg-[#4AA878] transition-all duration-300"
                    style={{ width: hideValues ? '0%' : `${focusGoalPct}%` }}
                  />
                </div>
              </button>
            )}

            {enabledModules.dashboardDrafts && (
              <DraftsSection
                quickFocusToken={quickDraftFocusToken}
                onOpenQuickCreate={onOpenQuickCreate}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
