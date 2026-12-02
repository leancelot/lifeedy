import React, { Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  Cake,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  CreditCard,
  ListChecks,
  ReceiptText,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection } from '../../services/hapticsService';
import { DraftNote, LocalCalendarEvent, TransactionType } from '../../types';
import { getNextHolidayInMonth } from '../../utils/agendaMonthUtils';
import { formatLocalDateIso } from '../../utils/dateUtils';
import {
  buildDraftSummaryNote,
  extractAmountFromDraftText,
  getDraftColorMeta,
  guessFinanceCategoryFromText,
} from '../../utils/draftConversionUtils';
import {
  computeMonthlyCardInvoices,
  computeMonthlyPayablesSummary,
} from '../../utils/financeCardAndPayablesUtils';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { AgendaEventDetailModal } from '../Agenda/AgendaModals';
import type { QuickCreateRequest } from '../Common/QuickCreateModal';
import { DraftDetailModal } from './DraftDetailModal';
import { DraftsSection } from './DraftsSection';
import { WeatherGreetingWidget } from './WeatherGreetingWidget';

const RichDraftModal = lazyWithRetry(
  () => import('./RichDraftModal').then((m) => ({ default: m.RichDraftModal })),
  'rich-draft-modal'
);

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
  onOpenAgendaDate?: (dateStr: string) => void;
}

const getEventDateKey = (ev: LocalCalendarEvent): string => {
  if (ev.start?.date) return ev.start.date.slice(0, 10);
  if (ev.start?.dateTime) return formatLocalDateIso(new Date(ev.start.dateTime));
  return '';
};

const getEventTimeLabel = (ev: LocalCalendarEvent): string => {
  if (ev.start?.dateTime) {
    return new Date(ev.start.dateTime).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Dia todo';
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  setCurrentTab,
  showTourPrompt = false,
  onOpenQuickTour,
  onDismissTourPrompt,
  isFinanceLocked = false,
  quickDraftFocusToken = 0,
  onOpenQuickCreate,
  onOpenFinanceSection,
  onOpenAgendaDate,
}) => {
  const { userName, enabledModules } = useWorkspace();
  const {
    calendarEvents,
    draftNotes,
    createTaskFromCalendarEvent,
    removeLocalEvent,
    convertDraftToTask,
    updateDraftNote,
  } = usePlanner();
  const { transactions, creditCards } = useFinance();

  const [isAgendaMinimized, setIsAgendaMinimized] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<LocalCalendarEvent | null>(null);
  const [selectedAgendaDraftId, setSelectedAgendaDraftId] = useState<string | null>(null);
  const [editingAgendaDraft, setEditingAgendaDraft] = useState<DraftNote | null>(null);

  useBackHandler(Boolean(selectedEvent), () => {
    setSelectedEvent(null);
    return true;
  });

  const now = new Date();
  const todayStr = formatLocalDateIso(now);
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const currentHour = now.getHours();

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

  const nextHolidayInMonth = useMemo(
    () => getNextHolidayInMonth(calendarEvents, todayStr),
    [calendarEvents, todayStr]
  );

  const todayAgendaCount = useMemo(
    () => calendarEvents.filter((ev) => getEventDateKey(ev) === todayStr).length,
    [calendarEvents, todayStr]
  );

  const upcomingAgendaItems = useMemo(() => {
    const nowMs = Date.now();
    return calendarEvents
      .map((ev) => {
        if (nextHolidayInMonth && ev.id === nextHolidayInMonth.event.id) {
          return null;
        }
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
  }, [calendarEvents, todayStr, nextHolidayInMonth]);

  const todayScheduledDrafts = useMemo(() => {
    if (!enabledModules.dashboardDrafts) return [];
    return [...draftNotes]
      .filter((draft) => draft.scheduledDate === todayStr)
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
          return a.isPinned ? -1 : 1;
        }
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
  }, [draftNotes, todayStr, enabledModules.dashboardDrafts]);

  const renderEventIcon = (category?: LocalCalendarEvent['eventCategory']) => {
    if (category === 'birthday') {
      return <Cake className="w-4 h-4 text-[#B45769] dark:text-[#E2899A]" />;
    }
    if (category === 'holiday' || category === 'commemorative') {
      return <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />;
    }
    return <Calendar className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />;
  };

  const nextPayable = payablesSummary.pendingTransactions[0];
  const primaryPendingInvoice = pendingInvoices[0];

  const showPayablesAlert =
    !isFinanceLocked && enabledModules.payables && payablesSummary.pendingCount > 0;
  const showInvoiceHighlight =
    !isFinanceLocked && enabledModules.creditCards && Boolean(primaryPendingInvoice);

  const openAgendaDraftFinance = (draft: DraftNote) => {
    const { title, notes } = buildDraftSummaryNote(draft);
    const fullText = `${draft.title}\n${draft.content}\n${notes}`;
    const detectedAmount = extractAmountFromDraftText(fullText);
    const guessedCategory = guessFinanceCategoryFromText(fullText);
    const guessedType =
      guessedCategory === 'salario' || guessedCategory === 'freelance' ? 'receita' : 'despesa';

    onOpenQuickCreate?.({
      tab: 'transaction',
      pastedBankPrefill: {
        type: guessedType,
        title,
        amount: detectedAmount !== null ? detectedAmount : 0,
        category: guessedCategory,
        date: draft.scheduledDate || todayStr,
        paymentMethod: 'pix',
        notes: notes || undefined,
      },
    });
  };

  const openAgendaDraftEvent = (draft: DraftNote) => {
    const { title, notes } = buildDraftSummaryNote(draft);
    onOpenQuickCreate?.({
      tab: 'event',
      eventPrefill: {
        summary: title,
        description: notes || undefined,
        date: draft.scheduledDate || todayStr,
      },
    });
  };

  const formatHolidayDateShort = (dateKey: string) =>
    new Date(`${dateKey}T12:00:00`).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
    });

  const formatHolidayCountdown = (daysUntil: number) => {
    if (daysUntil === 0) return 'Hoje';
    if (daysUntil === 1) return 'Amanhã';
    return `em ${daysUntil} dias`;
  };

  return (
    <div className="max-w-6xl mx-auto pb-8 space-y-5">
      {/* Masthead Editorial com Previsão do Tempo */}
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

      {/* Aviso Discreto de Contas a Vencer / Faturas Pendentes */}
      {(showPayablesAlert || showInvoiceHighlight) && (
        <div className="flex flex-col sm:flex-row gap-2">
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
              className={`pressable flex-1 min-h-[44px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                payablesSummary.overdueCount > 0
                  ? 'bg-[#FDF4F5] dark:bg-[#241618] border-[#E7BFC3] dark:border-[#55262A]'
                  : 'bg-[#FDF9F1] dark:bg-[#211B13] border-[#E8D5B3] dark:border-[#473720]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ReceiptText
                  className={`w-4 h-4 shrink-0 ${
                    payablesSummary.overdueCount > 0
                      ? 'text-[#B93842] dark:text-[#E06A72]'
                      : 'text-[#B46914] dark:text-[#E0A148]'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    {payablesSummary.overdueCount > 0
                      ? `${payablesSummary.overdueCount} conta(s) em atraso`
                      : `${payablesSummary.pendingCount} conta(s) a vencer neste mês`}
                  </p>
                  {nextPayable && (
                    <p className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] truncate">
                      Próxima: {nextPayable.title} ·{' '}
                      {new Date(`${(nextPayable.dueDate || nextPayable.date)}T12:00:00`).toLocaleDateString(
                        'pt-BR',
                        { day: '2-digit', month: 'short' }
                      )}
                    </p>
                  )}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>Finanças</span>
                <ArrowRight className="w-3 h-3" />
              </span>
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
              className="pressable flex-1 min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] hover:bg-[#FAF7F2] dark:hover:bg-[#221D1A] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CreditCard className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    Fatura {primaryPendingInvoice.cardName} em aberto
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] truncate">
                    {primaryPendingInvoice.dueDate
                      ? `Vencimento: ${new Date(`${primaryPendingInvoice.dueDate}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}`
                      : 'Em aberto neste mês'}
                    {pendingInvoices.length > 1
                      ? ` · +${pendingInvoices.length - 1} cartão(ões)`
                      : ''}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>Finanças</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          )}
        </div>
      )}

      {/* Layout Equilibrado: Agenda Enxuta (5/12) + Rascunhos Ampliados (7/12) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna Agenda (5/12) */}
        <div
          className={`${
            enabledModules.dashboardDrafts ? 'lg:col-span-5' : 'lg:col-span-12'
          } space-y-5`}
        >
          <section className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl p-4 sm:p-5 space-y-3.5">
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

            {!isAgendaMinimized && (
              <div className="space-y-3">
                {/* Próximo Feriado do Mês */}
                {nextHolidayInMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setSelectedEvent(nextHolidayInMonth.event);
                    }}
                    className="pressable w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-[#FDF6E8] dark:bg-[#221B11] hover:bg-[#F9EED7] dark:hover:bg-[#2B2216] border border-[#EAD5AE] dark:border-[#4A3A20] flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#F8ECD9] dark:bg-[#332613] flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#B46914] dark:text-[#E0A148]">
                        Próximo feriado do mês
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                        {nextHolidayInMonth.event.summary || 'Feriado'}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F]">
                        {formatHolidayDateShort(nextHolidayInMonth.dateKey)} ·{' '}
                        {formatHolidayCountdown(nextHolidayInMonth.daysUntil)}
                      </p>
                    </div>
                  </button>
                )}

                {/* Compromissos */}
                {upcomingAgendaItems.length > 0 ? (
                  <div className="divide-y divide-[#EFE9DF] dark:divide-[#241E1B]">
                    {upcomingAgendaItems.map(({ ev, dateKey }) => {
                      const timeLabel = getEventTimeLabel(ev);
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
                            setSelectedEvent(ev);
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
                  !nextHolidayInMonth && (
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
                  )
                )}

                {/* Rascunhos do dia (sincronizados com a data de hoje) */}
                {todayScheduledDrafts.length > 0 && (
                  <div className="pt-2.5 border-t border-[#EFE9DF] dark:border-[#241E1B] space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#8D827A]">
                      Rascunhos de hoje
                    </p>
                    <div className="divide-y divide-[#EFE9DF] dark:divide-[#241E1B]">
                      {todayScheduledDrafts.map((draft) => {
                        const colorMeta = getDraftColorMeta(draft.color, draft.isPinned);
                        const listCount = draft.checklistItems?.length || 0;
                        const doneCount =
                          draft.checklistItems?.filter((item) => item.completed).length || 0;

                        return (
                          <button
                            key={draft.id}
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              setSelectedAgendaDraftId(draft.id);
                            }}
                            className="pressable w-[calc(100%+1rem)] min-h-[46px] px-2 py-2 -mx-2 rounded-xl hover:bg-[#FAF7F2] dark:hover:bg-[#13100E] flex items-center gap-3 text-left transition-colors cursor-pointer"
                          >
                            <div
                              className={`w-8 h-8 rounded-xl ${colorMeta.iconBoxClass} flex items-center justify-center shrink-0`}
                            >
                              {listCount > 0 ? (
                                <ListChecks className={`w-4 h-4 ${colorMeta.accentTextClass}`} />
                              ) : (
                                <StickyNote className={`w-4 h-4 ${colorMeta.accentTextClass}`} />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                                {draft.title}
                              </p>
                              <p className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] truncate">
                                {listCount > 0
                                  ? `${doneCount}/${listCount} itens concluídos`
                                  : draft.content || 'Nota para hoje'}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Coluna Principal (7/12): Rascunhos */}
        {enabledModules.dashboardDrafts && (
          <div className="lg:col-span-7">
            <DraftsSection
              quickFocusToken={quickDraftFocusToken}
              onOpenQuickCreate={onOpenQuickCreate}
              onOpenAgendaDate={onOpenAgendaDate}
            />
          </div>
        )}
      </div>

      {/* Modal de Feriado / Compromisso direto da Tela Inicial */}
      <AgendaEventDetailModal
        selectedEvent={selectedEvent}
        renderCategoryIcon={renderEventIcon}
        getEventDateStr={getEventDateKey}
        getEventTimeStr={getEventTimeLabel}
        onClose={() => setSelectedEvent(null)}
        onEditEvent={(ev) => {
          onOpenQuickCreate?.({ mode: 'edit', tab: 'event', editingEvent: ev });
        }}
        onCreateTaskFromEvent={createTaskFromCalendarEvent}
        onDeleteEvent={removeLocalEvent}
      />

      {/* Modal de Rascunho para notas abertas pelo bloco Agenda */}
      <DraftDetailModal
        draftId={selectedAgendaDraftId}
        onClose={() => setSelectedAgendaDraftId(null)}
        onEdit={(draft) => setEditingAgendaDraft(draft)}
        onConvertToTask={convertDraftToTask}
        onConvertToFinance={openAgendaDraftFinance}
        onConvertToEvent={openAgendaDraftEvent}
        onOpenAgendaDate={onOpenAgendaDate}
      />

      {editingAgendaDraft && (
        <Suspense fallback={null}>
          <RichDraftModal
            isOpen={Boolean(editingAgendaDraft)}
            onClose={() => setEditingAgendaDraft(null)}
            editingDraft={editingAgendaDraft}
            onSave={(draftData, existingId) => {
              if (existingId) {
                updateDraftNote(existingId, draftData);
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
