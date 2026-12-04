import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowRight,
  Bell,
  Cake,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  CreditCard,
  Image as ImageIcon,
  ReceiptText,
  RefreshCw,
  Search,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection } from '../../services/hapticsService';
import { DraftNote, LocalCalendarEvent, TransactionType } from '../../types';
import { getHolidaysInMonthWindow } from '../../utils/agendaMonthUtils';
import { formatLocalDateIso } from '../../utils/dateUtils';
import {
  buildDraftSummaryNote,
  extractAmountFromDraftText,
  guessFinanceCategoryFromText,
  matchesDraftSearch,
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
  onOpenAccountSettings?: () => void;
  onOpenNotifications?: () => void;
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
  onOpenAccountSettings,
  onOpenNotifications,
  onOpenFinanceSection,
  onOpenAgendaDate,
}) => {
  const {
    userName,
    enabledModules,
    appUpdateResult,
    backupHealth,
    googleDriveState,
    signInWithGoogleAccount,
  } = useWorkspace();
  const {
    tasks,
    calendarEvents,
    draftNotes,
    notificationsList,
    googleCalendarState,
    syncGoogleCalendarNow,
    createTaskFromCalendarEvent,
    removeLocalEvent,
    removeGoogleEvent,
    convertDraftToTask,
    updateDraftNote,
  } = usePlanner();
  const { transactions, creditCards, pendingBankNotifications } = useFinance();

  const [isAgendaMinimized, setIsAgendaMinimized] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedAgendaDraftId, setSelectedAgendaDraftId] = useState<string | null>(null);
  const [editingAgendaDraft, setEditingAgendaDraft] = useState<DraftNote | null>(null);
  const [homeQuery, setHomeQuery] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [googleDriveState.googleUser?.photoURL]);

  const unreadBankCount = enabledModules.bankAutoCapture ? pendingBankNotifications.length : 0;
  const unreadCount =
    notificationsList.filter((n) => !n.read).length +
    unreadBankCount +
    (backupHealth.shouldRemind ? 1 : 0);
  const hasAppUpdate = Capacitor.isNativePlatform() && Boolean(appUpdateResult?.hasUpdate);

  const userInitial = useMemo(() => {
    const source =
      userName?.trim() ||
      googleDriveState.googleUser?.displayName?.trim() ||
      googleDriveState.googleUser?.email?.trim() ||
      'U';
    return source.charAt(0).toUpperCase();
  }, [userName, googleDriveState.googleUser?.displayName, googleDriveState.googleUser?.email]);

  const selectedEvent = useMemo(
    () => (selectedEventId ? calendarEvents.find((ev) => ev.id === selectedEventId) || null : null),
    [calendarEvents, selectedEventId]
  );

  useBackHandler(Boolean(selectedEvent), () => {
    setSelectedEventId(null);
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

  // Apenas os feriados de hoje até o fim do mês atual
  const monthHolidays = useMemo(
    () => getHolidaysInMonthWindow(calendarEvents, todayStr, todayStr.slice(0, 7)),
    [calendarEvents, todayStr]
  );

  // Resultados ao vivo da busca integrada na tela inicial
  const searchResults = useMemo(() => {
    const q = homeQuery.trim().toLowerCase();
    if (!q) return null;

    const matchedEvents = calendarEvents
      .filter((ev) => {
        const dateKey = getEventDateKey(ev);
        if (ev.eventCategory === 'holiday') {
          if (!dateKey.startsWith(todayStr.slice(0, 7)) || dateKey < todayStr) {
            return false;
          }
        }
        return (
          (ev.summary || '').toLowerCase().includes(q) ||
          (ev.description || '').toLowerCase().includes(q) ||
          (ev.location || '').toLowerCase().includes(q) ||
          (ev.calendarSummary || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 5);

    const matchedTasks = tasks
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedDrafts = enabledModules.dashboardDrafts
      ? draftNotes.filter((d) => matchesDraftSearch(d, q)).slice(0, 5)
      : [];

    const matchedTransactions = !isFinanceLocked
      ? transactions
          .filter(
            (tx) =>
              tx.title.toLowerCase().includes(q) ||
              tx.category.toLowerCase().includes(q) ||
              (tx.notes || '').toLowerCase().includes(q)
          )
          .slice(0, 5)
      : [];

    return {
      matchedEvents,
      matchedTasks,
      matchedDrafts,
      matchedTransactions,
      total:
        matchedEvents.length +
        matchedTasks.length +
        matchedDrafts.length +
        matchedTransactions.length,
    };
  }, [
    calendarEvents,
    draftNotes,
    enabledModules.dashboardDrafts,
    homeQuery,
    isFinanceLocked,
    tasks,
    todayStr,
    transactions,
  ]);

  const renderEventIcon = (category?: LocalCalendarEvent['eventCategory']) => {
    if (category === 'birthday') {
      return <Cake className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
    }
    if (category === 'holiday' || category === 'commemorative') {
      return <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />;
    }
    return <Calendar className="w-4 h-4 text-[#1A1B1E] dark:text-[#E2E4E9]" />;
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

  const isFilteringHome = homeQuery.trim().length > 0;

  return (
    <div className="max-w-6xl mx-auto pb-8 space-y-5">
      {/* Cabeçalho com Saudação, Notificações e Perfil/Configurações */}
      <header className="space-y-3.5">
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-medium text-[#5F6368] dark:text-[#9CA3AF]">
              {formattedTodayLabel}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#1A1B1E] dark:text-[#F4F5F7] text-balance">
              {greetingText}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-tour="notifications"
              onClick={() => {
                hapticSelection();
                onOpenNotifications?.();
              }}
              title="Notificações e Lembretes"
              aria-label="Notificações e Lembretes"
              className="pressable relative w-11 h-11 flex items-center justify-center rounded-full bg-white dark:bg-[#1A1C21] text-[#1A1B1E] dark:text-[#F4F5F7] border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer shrink-0 shadow-[0_1px_2px_rgba(17,18,21,0.03)]"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#E05A47] text-white text-[10px] font-bold font-mono tabular-nums min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center ring-2 ring-[#F7F8FA] dark:ring-[#111215]">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="settings"
              onClick={() => {
                hapticSelection();
                onOpenAccountSettings?.();
              }}
              title={userName ? `${userName} · Configurações` : 'Conta e Configurações'}
              aria-label="Conta e Configurações"
              className={`pressable relative w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer shrink-0 transition-colors shadow-[0_1px_2px_rgba(17,18,21,0.03)] ${
                hasAppUpdate
                  ? 'border-[#E0A148] bg-[#FAF2E4] dark:bg-[#231D16]'
                  : 'border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#1A1C21] hover:border-[#1A1B1E] dark:hover:border-[#F4F5F7]'
              }`}
            >
              <span className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                {googleDriveState.googleUser?.photoURL && !avatarLoadError ? (
                  <img
                    src={googleDriveState.googleUser.photoURL}
                    alt={googleDriveState.googleUser.displayName || userName || 'Conta Google'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                    {userInitial}
                  </span>
                )}
              </span>
              {hasAppUpdate && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#B46914] border-2 border-[#F7F8FA] dark:border-[#111215]" />
              )}
            </button>
          </div>
        </div>

        {enabledModules.dashboardWeather && (
          <div>
            <WeatherGreetingWidget />
          </div>
        )}

        {/* Barra de Busca Integrada */}
        <div className="relative flex items-center bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-full shadow-[0_2px_10px_rgba(17,18,21,0.03)] focus-within:border-[#1A1B1E] dark:focus-within:border-[#F4F5F7] transition-colors">
          <Search className="w-4 h-4 text-[#80868B] dark:text-[#9CA3AF] ml-4 shrink-0 pointer-events-none" />
          <input
            type="search"
            value={homeQuery}
            onChange={(e) => setHomeQuery(e.target.value)}
            placeholder={
              isFinanceLocked
                ? 'Buscar compromissos, tarefas ou rascunhos...'
                : 'Buscar na agenda, rascunhos ou finanças...'
            }
            aria-label="Buscar na rotina e finanças"
            className="w-full min-h-[46px] px-3 py-2.5 bg-transparent text-sm text-[#1A1B1E] dark:text-[#F4F5F7] placeholder:text-[#80868B] dark:placeholder:text-[#6E7681] focus:outline-none"
          />
          {homeQuery && (
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setHomeQuery('');
              }}
              aria-label="Limpar busca"
              className="pressable w-9 h-9 mr-1.5 rounded-full text-[#80868B] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Resultados ao vivo quando há busca digitada */}
      {isFilteringHome && searchResults && (
        <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
              Resultados para &ldquo;{homeQuery.trim()}&rdquo;
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF]">
              {searchResults.total} encontrado(s)
            </span>
          </div>

          {searchResults.total === 0 ? (
            <p className="text-xs text-[#5F6368] dark:text-[#9CA3AF] py-3">
              Nenhum registro encontrado nesta categoria.
            </p>
          ) : (
            <div className="divide-y divide-[#F2F3F5] dark:divide-[#24272E]">
              {searchResults.matchedEvents.map((ev) => (
                <button
                  key={`sr-ev-${ev.id}`}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className="pressable w-full min-h-[46px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]/50 rounded-xl px-2 -mx-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderEventIcon(ev.eventCategory)}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                        {ev.summary || 'Compromisso'}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF] truncate">
                        {getEventDateKey(ev)} · {getEventTimeLabel(ev)}
                        {ev.source === 'google' ? ` · ${ev.calendarSummary || 'Google Agenda'}` : ''}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#80868B] shrink-0" />
                </button>
              ))}

              {searchResults.matchedTasks.map((t) => (
                <button
                  key={`sr-task-${t.id}`}
                  type="button"
                  onClick={() => {
                    if (onOpenAgendaDate) {
                      onOpenAgendaDate(t.dueDate);
                    } else {
                      setCurrentTab('agenda');
                    }
                  }}
                  className="pressable w-full min-h-[46px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]/50 rounded-xl px-2 -mx-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        t.completed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[#5F6368] dark:text-[#9CA3AF]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p
                        className={`text-xs sm:text-sm font-semibold truncate ${
                          t.completed
                            ? 'line-through text-[#80868B]'
                            : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                        }`}
                      >
                        {t.title}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF] truncate">
                        Tarefa · {t.dueDate}
                        {t.dueTime ? ` · ${t.dueTime}` : ''}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#80868B] shrink-0" />
                </button>
              ))}

              {searchResults.matchedDrafts.map((draft) => (
                <button
                  key={`sr-draft-${draft.id}`}
                  type="button"
                  onClick={() => setSelectedAgendaDraftId(draft.id)}
                  className="pressable w-full min-h-[46px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]/50 rounded-xl px-2 -mx-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StickyNote className="w-4 h-4 text-[#B46914] dark:text-[#E0A148] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                        {draft.title || 'Rascunho'}
                      </p>
                      <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] truncate">
                        Rascunho · {draft.content || 'Nota rápida'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#80868B] shrink-0" />
                </button>
              ))}

              {searchResults.matchedTransactions.map((tx) => (
                <button
                  key={`sr-tx-${tx.id}`}
                  type="button"
                  onClick={() => setCurrentTab('financas')}
                  className="pressable w-full min-h-[46px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]/50 rounded-xl px-2 -mx-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ReceiptText
                      className={`w-4 h-4 shrink-0 ${
                        tx.type === 'receita'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                        {tx.title}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF] truncate">
                        {tx.date} · R$ {tx.amount.toFixed(2)} · {tx.category}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#80868B] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {showTourPrompt && onOpenQuickTour && !isFilteringHome && (
        <div className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#B46914] dark:text-[#E0A148] flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                Conheça os recursos em 4 passos
              </p>
              <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] truncate">
                Atalhos rápidos, Google Agenda e finanças
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                onOpenQuickTour();
              }}
              className="pressable min-h-[40px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:hover:bg-[#E2E4E9] text-white dark:text-[#111215] text-xs font-semibold cursor-pointer whitespace-nowrap"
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
                className="pressable w-10 h-10 rounded-full text-[#80868B] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Aviso Discreto de Contas a Vencer / Faturas Pendentes */}
      {(showPayablesAlert || showInvoiceHighlight) && (
        <div className="flex flex-col sm:flex-row gap-2.5">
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
              className={`pressable flex-1 min-h-[48px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                payablesSummary.overdueCount > 0
                  ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60'
                  : 'bg-[#FAF2E4] dark:bg-[#231D16] border-[#EADBC3] dark:border-[#3D3225]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ReceiptText
                  className={`w-4 h-4 shrink-0 ${
                    payablesSummary.overdueCount > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[#B46914] dark:text-[#E0A148]'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                    {payablesSummary.overdueCount > 0
                      ? `${payablesSummary.overdueCount} conta(s) em atraso`
                      : `${payablesSummary.pendingCount} conta(s) a vencer neste mês`}
                  </p>
                  {nextPayable && (
                    <p className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF] truncate">
                      Próxima: {nextPayable.title} ·{' '}
                      {new Date(`${nextPayable.dueDate || nextPayable.date}T12:00:00`).toLocaleDateString(
                        'pt-BR',
                        { day: '2-digit', month: 'short' }
                      )}
                    </p>
                  )}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
              className="pressable flex-1 min-h-[48px] px-4 py-3 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#1A1C21] hover:bg-[#F7F8FA] dark:hover:bg-[#24272E] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CreditCard className="w-4 h-4 text-[#1A1B1E] dark:text-[#F4F5F7] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                    Fatura {primaryPendingInvoice.cardName} em aberto
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF] truncate">
                    {primaryPendingInvoice.dueDate
                      ? `Vencimento: ${new Date(`${primaryPendingInvoice.dueDate}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}`
                      : 'Em aberto neste mês'}
                    {pendingInvoices.length > 1
                      ? ` · +${pendingInvoices.length - 1} cartão(ões)`
                      : ''}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>Finanças</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          )}
        </div>
      )}

      {/* Layout Principal: Agenda do Mês (apenas feriados do mês) + Rascunhos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna Agenda (5/12) - Apenas feriados do mês */}
        <div
          className={`${
            enabledModules.dashboardDrafts ? 'lg:col-span-5' : 'lg:col-span-12'
          } space-y-5`}
        >
          <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-[0_1px_2px_rgba(17,18,21,0.03)]">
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
                  className="pressable w-9 h-9 -ml-2 rounded-full hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#5F6368] dark:text-[#9CA3AF] flex items-center justify-center cursor-pointer shrink-0"
                >
                  {isAgendaMinimized ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronUp className="w-4 h-4" />
                  )}
                </button>
                <h2 className="font-display text-base font-bold tracking-tight text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  Agenda
                </h2>
                {monthHolidays.length > 0 && !isAgendaMinimized && (
                  <span className="text-xs text-[#5F6368] dark:text-[#9CA3AF] font-mono tabular-nums whitespace-nowrap shrink-0">
                    · {monthHolidays.length} {monthHolidays.length === 1 ? 'feriado' : 'feriados'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {googleCalendarState.isConnectedAccount && (
                  <button
                    type="button"
                    disabled={googleCalendarState.isSyncing}
                    onClick={() => {
                      hapticSelection();
                      if (googleCalendarState.hasLiveSession) {
                        void syncGoogleCalendarNow();
                      } else {
                        void signInWithGoogleAccount();
                      }
                    }}
                    title={
                      googleCalendarState.hasLiveSession
                        ? 'Sincronizar Google Agenda agora'
                        : 'Reconectar Google Agenda'
                    }
                    aria-label="Sincronizar Google Agenda"
                    className="pressable w-8 h-8 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        googleCalendarState.isSyncing ? 'animate-spin' : ''
                      }`}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCurrentTab('agenda');
                  }}
                  className="pressable min-h-[36px] px-3 rounded-full text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2E323B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Abrir Agenda</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!isAgendaMinimized && (
              monthHolidays.length > 0 ? (
                <div className="rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#EADBC3] dark:border-[#3D3225] p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-[#8A5A19] dark:text-[#E0A148]">
                    {monthHolidays.length === 1
                      ? 'Feriado deste mês'
                      : `Feriados deste mês (${monthHolidays.length})`}
                  </p>
                  <div className="space-y-1.5">
                    {monthHolidays.map((holiday) => (
                      <button
                        key={`month-holiday-${holiday.event.id}-${holiday.dateKey}`}
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setSelectedEventId(holiday.event.id);
                        }}
                        className="pressable w-full min-h-[44px] px-2.5 py-2 rounded-xl hover:bg-[#F3E5CE] dark:hover:bg-[#2D251C] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-xl bg-white/80 dark:bg-[#33291E] flex items-center justify-center shrink-0">
                          <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            {holiday.event.summary || 'Feriado'}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#6B5B45] dark:text-[#C5B398]">
                            {formatHolidayDateShort(holiday.dateKey)} ·{' '}
                            {formatHolidayCountdown(holiday.daysUntil)}
                          </p>
                        </div>
                        {holiday.event.images && holiday.event.images.length > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#8A5A19] dark:text-[#E0A148] shrink-0"
                            title={`${holiday.event.images.length} foto(s)`}
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            {holiday.event.images.length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCurrentTab('agenda');
                  }}
                  className="pressable w-[calc(100%+1rem)] min-h-[48px] px-2 py-2.5 -mx-2 rounded-xl hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]/60 flex items-center gap-3 text-left cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                      Nenhum feriado restante neste mês
                    </p>
                    <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF]">
                      Toque para ver todos os próximos feriados e compromissos
                    </p>
                  </div>
                </button>
              )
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
        onClose={() => setSelectedEventId(null)}
        onEditEvent={(ev) => {
          onOpenQuickCreate?.({ mode: 'edit', tab: 'event', editingEvent: ev });
        }}
        onCreateTaskFromEvent={createTaskFromCalendarEvent}
        onDeleteEvent={removeLocalEvent}
        onDeleteGoogleEvent={removeGoogleEvent}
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
