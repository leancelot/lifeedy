import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Cake,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { LocalCalendarEvent } from '../../types';
import { formatLocalDateIso } from '../../utils/dateUtils';
import { DraftsSection } from './DraftsSection';
import { WeatherGreetingWidget } from './WeatherGreetingWidget';

interface DashboardViewProps {
  setCurrentTab: (tab: string) => void;
  showTourPrompt?: boolean;
  onOpenQuickTour?: () => void;
  onDismissTourPrompt?: () => void;
  isFinanceLocked?: boolean;
  quickDraftFocusToken?: number;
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
}) => {
  const { userName } = useWorkspace();
  const { calendarEvents } = usePlanner();
  const {
    transactions,
    financialGoals,
    updateGoal,
    addTransaction,
    formatMoney,
    hideValues,
    toggleHideValues,
  } = useFinance();

  const [isDepositingGoal, setIsDepositingGoal] = useState(false);
  const [goalDepositAmount, setGoalDepositAmount] = useState('');
  const [goalDepositRecordTx, setGoalDepositRecordTx] = useState(true);

  const [isAgendaMinimized, setIsAgendaMinimized] = useState(false);
  const [isGoalsMinimized, setIsGoalsMinimized] = useState(false);

  const now = new Date();
  const todayStr = formatLocalDateIso(now);
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const currentHour = now.getHours();

  const monthlyBalance = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (tx.ignoreInBalance) continue;
      const d = new Date(`${tx.date}T00:00:00`);
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        if (tx.type === 'receita') income += tx.amount;
        else if (tx.type === 'despesa') expense += tx.amount;
      }
    }
    return income - expense;
  }, [transactions, currentMonth, currentYear]);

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

  // Próximos compromissos, feriados ou aniversários a partir de agora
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
      .slice(0, 3);
  }, [calendarEvents, todayStr]);

  // Meta financeira em foco: prioriza metas abertas mais próximas de concluir
  const focusGoal = useMemo(() => {
    if (financialGoals.length === 0) return null;
    const active = financialGoals.filter((g) => g.currentAmount < g.targetAmount && g.targetAmount > 0);
    if (active.length > 0) {
      return [...active].sort((a, b) => {
        const pctA = a.currentAmount / a.targetAmount;
        const pctB = b.currentAmount / b.targetAmount;
        return pctB - pctA;
      })[0];
    }
    return financialGoals[0];
  }, [financialGoals]);

  const secondaryGoals = useMemo(() => {
    if (!focusGoal) return [];
    return financialGoals.filter((g) => g.id !== focusGoal.id).slice(0, 2);
  }, [financialGoals, focusGoal]);

  const goalStats = useMemo(() => {
    if (!focusGoal) return null;
    const remaining = Math.max(0, focusGoal.targetAmount - focusGoal.currentAmount);
    const pct =
      focusGoal.targetAmount > 0
        ? Math.min(100, Math.round((focusGoal.currentAmount / focusGoal.targetAmount) * 100))
        : 0;
    return { remaining, pct };
  }, [focusGoal]);

  const handleQuickGoalDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusGoal || isFinanceLocked) return;
    const parsed = parseFloat(goalDepositAmount.replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) return;

    hapticSuccess();
    updateGoal(focusGoal.id, {
      currentAmount: focusGoal.currentAmount + parsed,
    });
    if (goalDepositRecordTx) {
      addTransaction({
        type: 'despesa',
        title: `Aporte: ${focusGoal.title}`,
        amount: parsed,
        category: 'investimentos',
        date: todayStr,
        paymentMethod: 'pix',
        notes: 'Aporte rápido pelo Início',
      });
    }
    setGoalDepositAmount('');
    setIsDepositingGoal(false);
  };

  const renderEventIcon = (category?: LocalCalendarEvent['eventCategory']) => {
    if (category === 'birthday') return <Cake className="w-4 h-4 text-violet-600 dark:text-violet-400" />;
    if (category === 'holiday' || category === 'commemorative') {
      return <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
    }
    return <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
  };

  return (
    <div className="max-w-6xl mx-auto pb-8 space-y-5">
      {/* Saudação e Previsão do Tempo do Dia */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div className="space-y-0.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
            {greetingText}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            {formattedTodayLabel}
          </p>
        </div>

        <WeatherGreetingWidget />
      </header>

      {/* Saldo do mês (sem card) com opção de ocultar valor ao lado */}
      <div className="pb-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
        <div className="min-w-0 space-y-0.5">
          <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Saldo do mês
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setCurrentTab('financas');
              }}
              title="Abrir Finanças"
              className={`min-w-0 truncate text-xl sm:text-2xl font-extrabold tracking-tight font-mono tabular-nums text-left cursor-pointer hover:opacity-80 transition-opacity ${
                isFinanceLocked
                  ? 'text-zinc-900 dark:text-zinc-100'
                  : monthlyBalance >= 0
                    ? 'text-zinc-900 dark:text-zinc-100'
                    : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isFinanceLocked ? 'R$ •••••' : formatMoney(monthlyBalance)}
            </button>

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
                    ? 'Mostrar saldo'
                    : 'Ocultar saldo'
              }
              aria-label={
                isFinanceLocked
                  ? 'Desbloquear saldo em Finanças'
                  : hideValues
                    ? 'Mostrar valores'
                    : 'Ocultar valores'
              }
              aria-pressed={!isFinanceLocked && hideValues}
              className="pressable w-10 h-10 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              {isFinanceLocked || hideValues ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna Esquerda: Avisos + Painel Unificado (Agenda & Metas) */}
        <div className="lg:col-span-6 space-y-4">
          {showTourPrompt && onOpenQuickTour && (
            <div className="bg-white dark:bg-zinc-900 border border-indigo-200/80 dark:border-indigo-900/60 rounded-2xl px-4 py-3.5 shadow-[0_1px_2px_rgba(28,23,21,0.04)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    Tour interativo em 4 cliques
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    Veja onde ficam a barra rápida, atalhos e ajustes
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
                  className="pressable min-h-[40px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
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
                    className="pressable w-10 h-10 rounded-xl text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bloco Unificado: Agenda & Metas */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl shadow-[0_1px_2px_rgba(28,23,21,0.04)] divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden">
            {/* Parte 1: Agenda */}
            <div className="p-4 sm:p-5 space-y-3">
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
                    className="pressable w-9 h-9 -ml-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {isAgendaMinimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    Agenda
                  </h2>
                  {todayAgendaCount > 0 && !isAgendaMinimized && (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap shrink-0">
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
                  className="pressable min-h-[36px] px-2 -mr-2 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Abrir Agenda</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {!isAgendaMinimized && (
                upcomingAgendaItems.length > 0 ? (
                  <div className="space-y-1">
                    {upcomingAgendaItems.map(({ ev, dateKey }) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setCurrentTab('agenda');
                        }}
                        className="pressable w-[calc(100%+1.25rem)] min-h-[44px] px-2.5 py-2 -mx-2.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                          {renderEventIcon(ev.eventCategory)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {ev.summary || 'Compromisso'}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
                            {dateKey === todayStr
                              ? 'Hoje'
                              : new Date(`${dateKey}T12:00:00`).toLocaleDateString('pt-BR', {
                                  day: '2-digit',
                                  month: 'short',
                                })}{' '}
                            ·{' '}
                            {ev.start?.dateTime
                              ? new Date(ev.start.dateTime).toLocaleTimeString('pt-BR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Dia todo'}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setCurrentTab('agenda');
                    }}
                    className="pressable w-[calc(100%+1.25rem)] min-h-[48px] px-2.5 py-2 -mx-2.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4 text-zinc-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                        Nenhum compromisso próximo
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Toque para ver seus eventos e tarefas
                      </p>
                    </div>
                  </button>
                )
              )}
            </div>

            {/* Parte 2: Metas Financeiras */}
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setIsGoalsMinimized((prev) => !prev);
                    }}
                    title={isGoalsMinimized ? 'Expandir Metas' : 'Minimizar Metas'}
                    aria-label={isGoalsMinimized ? 'Expandir Metas' : 'Minimizar Metas'}
                    aria-expanded={!isGoalsMinimized}
                    className="pressable w-9 h-9 -ml-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {isGoalsMinimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    Metas
                  </h2>
                  {!isFinanceLocked && financialGoals.length > 0 && !isGoalsMinimized && (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                      · {financialGoals.length} {financialGoals.length === 1 ? 'meta' : 'metas'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isFinanceLocked && focusGoal && goalStats && goalStats.remaining > 0 && !isGoalsMinimized && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setIsDepositingGoal((prev) => !prev);
                      }}
                      className="pressable min-h-[36px] px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Aportar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setCurrentTab('financas');
                    }}
                    className="pressable min-h-[36px] px-2 -mr-2 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Finanças</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {!isGoalsMinimized && (
                <div className="space-y-3 pt-1">
                  {isFinanceLocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setCurrentTab('financas');
                      }}
                      className="pressable w-[calc(100%+1.25rem)] min-h-[48px] px-2.5 py-2 -mx-2.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                          Metas protegidas por biometria
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Toque para desbloquear em Finanças
                        </p>
                      </div>
                    </button>
                  ) : focusGoal && goalStats ? (
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {focusGoal.title}
                          </p>
                          <span className="text-xs font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                            {hideValues ? '••%' : `${goalStats.pct}%`}
                          </span>
                        </div>

                        <div className="w-full h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: hideValues ? '0%' : `${goalStats.pct}%` }}
                          />
                        </div>

                        {isDepositingGoal ? (
                          <form onSubmit={handleQuickGoalDeposit} className="space-y-2 pt-1">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                autoFocus
                                value={goalDepositAmount}
                                onChange={(e) => setGoalDepositAmount(e.target.value)}
                                placeholder="Valor R$"
                                className="lifeedy-field flex-1 min-h-0 h-10 px-3 text-xs font-mono tabular-nums"
                              />
                              <button
                                type="submit"
                                className="pressable h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                              >
                                Salvar
                              </button>
                            </div>
                            <label className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={goalDepositRecordTx}
                                onChange={(e) => setGoalDepositRecordTx(e.target.checked)}
                                className="w-3.5 h-3.5 rounded accent-emerald-600 shrink-0"
                              />
                              <span>Registrar também em Finanças</span>
                            </label>
                          </form>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                            <span>
                              {goalStats.remaining === 0
                                ? 'Meta batida!'
                                : `Falta ${formatMoney(goalStats.remaining)}`}
                            </span>
                            <span>
                              {formatMoney(focusGoal.currentAmount)} / {formatMoney(focusGoal.targetAmount)}
                            </span>
                          </div>
                        )}
                      </div>

                      {secondaryGoals.length > 0 && (
                        <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-2">
                          {secondaryGoals.map((goal) => {
                            const pct =
                              goal.targetAmount > 0
                                ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                                : 0;
                            return (
                              <div key={goal.id} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                                    {goal.title}
                                  </span>
                                  <span className="font-mono tabular-nums text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                                    {hideValues ? '••%' : `${pct}%`}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-emerald-500/80 transition-all duration-300"
                                    style={{ width: hideValues ? '0%' : `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setCurrentTab('financas');
                      }}
                      className="pressable w-[calc(100%+1.25rem)] min-h-[48px] px-2.5 py-2 -mx-2.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Target className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                          Sem meta cadastrada
                        </p>
                        <p className="text-[11px] text-zinc-400">Criar primeira meta em Finanças</p>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Coluna Direita: Rascunhos Multimídia Estilo Keep */}
        <div className="lg:col-span-6">
          <DraftsSection quickFocusToken={quickDraftFocusToken} />
        </div>
      </div>
    </div>
  );
};
