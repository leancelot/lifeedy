import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  HardDrive,
  Lock,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { AppNotification, BankNotificationHistoryEntry, LocalCalendarEvent } from '../../types';
import { getFinanceCategoryLabel } from '../../utils/financeCategoryUtils';
import { ModalPortal } from '../Common/ModalPortal';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAgenda?: () => void;
  onOpenFinance?: () => void;
  onReviewPendingBank?: (pendingId: string) => void;
  onOpenBackupSettings?: () => void;
  isFinanceLocked?: boolean;
}

const toLocalDateStr = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
    2,
    '0'
  )}`;

const getEventDateKey = (ev: LocalCalendarEvent): string => {
  if (ev.start?.date) return ev.start.date.slice(0, 10);
  if (ev.start?.dateTime) return toLocalDateStr(new Date(ev.start.dateTime));
  return '';
};

const formatNotificationTimestamp = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const todayStr = toLocalDateStr(new Date());
  const dateStr = toLocalDateStr(date);
  const timeStr = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (dateStr === todayStr) return `Hoje · ${timeStr}`;
  return `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} · ${timeStr}`;
};

type CombinedHistoryItem =
  | {
      kind: 'bank';
      sortKey: string;
      entry: BankNotificationHistoryEntry;
    }
  | {
      kind: 'app';
      sortKey: string;
      notif: AppNotification;
    };

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  onOpenAgenda,
  onOpenFinance,
  onReviewPendingBank,
  onOpenBackupSettings,
  isFinanceLocked = false,
}) => {
  const { backupHealth, enabledModules } = useWorkspace();
  const {
    pendingBankNotifications,
    bankNotificationHistory,
    approvePendingBankNotification,
    approveAllPendingBankNotifications,
    dismissPendingBankNotification,
    removeBankHistoryEntry,
    clearBankHistory,
    customCategories,
    hideValues,
    formatMoney,
    financeLockEnabled,
  } = useFinance();
  const {
    notificationsList,
    notificationPermission,
    enableNotifications,
    triggerTestNotification,
    dismissNotification,
    clearAllNotifications,
    tasks,
    calendarEvents,
  } = usePlanner();

  const [activeTab, setActiveTab] = useState<'review' | 'history'>('review');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'bank' | 'app'>('all');

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  const todayStr = toLocalDateStr(new Date());
  const dueTodayCount = useMemo(
    () => tasks.filter((t) => !t.completed && t.dueDate === todayStr).length,
    [tasks, todayStr]
  );
  const todayEventsCount = useMemo(
    () => calendarEvents.filter((ev) => getEventDateKey(ev) === todayStr).length,
    [calendarEvents, todayStr]
  );

  const visiblePendingBank = enabledModules.bankAutoCapture ? pendingBankNotifications : [];
  const shouldMaskFinance = Boolean(isFinanceLocked || financeLockEnabled || hideValues);

  const reviewCount =
    visiblePendingBank.length +
    dueTodayCount +
    todayEventsCount +
    (backupHealth.shouldRemind ? 1 : 0);

  const combinedHistory = useMemo<CombinedHistoryItem[]>(() => {
    const bankItems: CombinedHistoryItem[] = bankNotificationHistory.map((entry) => ({
      kind: 'bank',
      sortKey: entry.decidedAt || entry.receivedAt,
      entry,
    }));
    const appItems: CombinedHistoryItem[] = notificationsList.map((notif) => ({
      kind: 'app',
      sortKey: notif.timestamp,
      notif,
    }));

    const merged =
      historyFilter === 'bank'
        ? bankItems
        : historyFilter === 'app'
          ? appItems
          : [...bankItems, ...appItems];

    return merged.sort((a, b) => (b.sortKey || '').localeCompare(a.sortKey || ''));
  }, [bankNotificationHistory, notificationsList, historyFilter]);

  const totalHistoryCount = bankNotificationHistory.length + notificationsList.length;

  if (!isOpen) return null;

  const handleClearVisibleHistory = () => {
    hapticSelection();
    if (historyFilter === 'bank') {
      clearBankHistory();
    } else if (historyFilter === 'app') {
      clearAllNotifications();
    } else {
      clearBankHistory();
      clearAllNotifications();
    }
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
          aria-label="Notificações e Lembretes"
          className="w-full sm:max-w-lg max-h-[90dvh] bg-[#F7F8FA] dark:bg-[#111215] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 keyboard-modal-sheet flex flex-col relative overflow-hidden animate-bottom-sheet"
        >
          <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />

          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E5E7EB] dark:border-[#2A2D35] shrink-0">
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#1A1B1E] dark:text-[#F4F5F7]">
                Notificações
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3]">
                Resumo de push bancário, alertas do dia e histórico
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

          {/* Permission Strip */}
          <div className="mt-3 p-3 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {notificationPermission === 'granted' ? (
                <div className="w-8 h-8 rounded-xl bg-[#E8F3EC] dark:bg-[#182B21] text-[#246A49] dark:text-[#4AA878] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center shrink-0">
                  <BellOff className="w-4 h-4" />
                </div>
              )}
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block truncate">
                  {notificationPermission === 'granted'
                    ? 'Alertas ativos'
                    : 'Alertas desativados'}
                </span>
                <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                  {notificationPermission === 'granted'
                    ? 'Avisos locais para horários e tarefas'
                    : 'Ative para receber lembretes no aparelho'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {notificationPermission === 'granted' ? (
                <button
                  type="button"
                  onClick={triggerTestNotification}
                  className="pressable min-h-[38px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer whitespace-nowrap"
                >
                  Testar alerta
                </button>
              ) : (
                <button
                  type="button"
                  onClick={enableNotifications}
                  className="pressable min-h-[38px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Ativar agora
                </button>
              )}
            </div>
          </div>

          {/* Capsule Tab Bar */}
          <div
            role="tablist"
            aria-label="Seções de notificações"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] mt-3 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'review'}
              onClick={() => {
                hapticSelection();
                setActiveTab('review');
              }}
              className={`min-h-[38px] rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'review'
                  ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                  : 'text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <span>Para revisar</span>
              {reviewCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  · {reviewCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => {
                hapticSelection();
                setActiveTab('history');
              }}
              className={`min-h-[38px] rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'history'
                  ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                  : 'text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <span>Histórico</span>
              {totalHistoryCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  · {totalHistoryCount}
                </span>
              )}
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pt-4 space-y-4 pr-0.5">
            {activeTab === 'review' ? (
              reviewCount === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#F2F3F5] dark:bg-[#24272E] text-[#9CA3AF] mx-auto flex items-center justify-center">
                    <Bell className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                    Tudo revisado por aqui
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] max-w-xs mx-auto leading-relaxed">
                    Notificações push de bancos capturadas no Android e lembretes pendentes aparecerão aqui para aprovação.
                  </p>
                </div>
              ) : (
                <>
                  {/* Resumo de Push Bancário Android */}
                  {visiblePendingBank.length > 0 && (
                    <section className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8C5E22] dark:text-[#E2C8A0]">
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>Push Android ({visiblePendingBank.length})</span>
                        </div>

                        <div className="flex items-center gap-2">
                          {visiblePendingBank.length > 1 && !isFinanceLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                hapticSuccess();
                                approveAllPendingBankNotifications();
                              }}
                              className="pressable min-h-[32px] px-3 rounded-full bg-[#246A49] hover:bg-[#1D573B] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Aprovar todas
                            </button>
                          )}
                          {onOpenFinance && (
                            <button
                              type="button"
                              onClick={() => {
                                hapticSelection();
                                onClose();
                                onOpenFinance();
                              }}
                              className="text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <span>Fila completa em Finanças</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isFinanceLocked && (
                        <div className="px-3 py-2 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] flex items-center gap-2 text-[11px] text-[#6B7280] dark:text-[#A1A6B3]">
                          <Lock className="w-3.5 h-3.5 text-[#8C5E22] dark:text-[#E2C8A0] shrink-0" />
                          <span>Valores ocultos pela biometria. Toque em Revisar para abrir em Finanças.</span>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {visiblePendingBank.slice(0, 3).map((item) => {
                          const categoryLabel = getFinanceCategoryLabel(item.category, customCategories);
                          const isCredit = item.type === 'receita';
                          return (
                            <article
                              key={item.id}
                              className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A1A6B3] truncate">
                                    {item.bankName} · {formatNotificationTimestamp(item.receivedAt)} · {categoryLabel}
                                  </p>
                                  <p className="text-xs sm:text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                                    {item.title}
                                  </p>
                                </div>
                                <span
                                  className={`text-xs sm:text-sm font-bold font-mono tabular-nums shrink-0 ${
                                    shouldMaskFinance
                                      ? 'text-[#6B7280] dark:text-[#A1A6B3]'
                                      : isCredit
                                        ? 'text-[#246A49] dark:text-[#4AA878]'
                                        : 'text-[#B93842] dark:text-[#E06A72]'
                                  }`}
                                >
                                  {shouldMaskFinance
                                    ? 'R$ •••'
                                    : `${isCredit ? '+' : '-'}${formatMoney(item.amount)}`}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
                                {!isFinanceLocked && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      hapticSuccess();
                                      approvePendingBankNotification(item.id);
                                    }}
                                    className="pressable min-h-[38px] px-3.5 rounded-full bg-[#246A49] hover:bg-[#1D573B] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Aprovar</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticSelection();
                                    onClose();
                                    if (onReviewPendingBank) {
                                      onReviewPendingBank(item.id);
                                    } else {
                                      onOpenFinance?.();
                                    }
                                  }}
                                  className="pressable min-h-[38px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Revisar
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticSelection();
                                    dismissPendingBankNotification(item.id);
                                  }}
                                  className="pressable min-h-[38px] px-3 rounded-full text-[11px] font-medium text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#B93842] dark:hover:text-[#E06A72] hover:bg-[#F9EBEC] dark:hover:bg-[#2D181B] ml-auto cursor-pointer whitespace-nowrap"
                                >
                                  Descartar
                                </button>
                              </div>
                            </article>
                          );
                        })}

                        {visiblePendingBank.length > 3 && onOpenFinance && (
                          <button
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              onClose();
                              onOpenFinance();
                            }}
                            className="pressable w-full min-h-[40px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <span>+{visiblePendingBank.length - 3} na fila completa em Finanças</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </section>
                  )}

                  {/* Resumo compacto da Agenda de Hoje */}
                  {(dueTodayCount > 0 || todayEventsCount > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        onClose();
                        onOpenAgenda?.();
                      }}
                      className="pressable w-full p-3.5 rounded-2xl bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5]/60 dark:hover:bg-[#24272E] flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#FCF2F1] dark:bg-[#2A1A18] text-[#E05A47] dark:text-[#F08070] flex items-center justify-center shrink-0">
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            Agenda de hoje
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3] truncate">
                            {[
                              dueTodayCount > 0 ? `${dueTodayCount} tarefa(s) pendente(s)` : null,
                              todayEventsCount > 0 ? `${todayEventsCount} compromisso(s)` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span>Abrir Agenda</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  )}

                  {/* Lembrete compacto de Backup */}
                  {backupHealth.shouldRemind && (
                    <div className="p-3.5 rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1C21] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center shrink-0">
                          <HardDrive className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                            Backup portátil recomendado
                          </p>
                          <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] line-clamp-2">
                            {backupHealth.daysSinceLastBackup !== null
                              ? `Último backup há ${backupHealth.daysSinceLastBackup} dia(s).`
                              : 'Nenhum backup portátil exportado ainda.'}
                          </p>
                        </div>
                      </div>
                      {onOpenBackupSettings && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            onClose();
                            onOpenBackupSettings();
                          }}
                          className="pressable min-h-[38px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:text-[#111215] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span>Cofre</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              )
            ) : (
              /* Aba Histórico: Push Android decididos + Alertas do app */
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] text-[11px]">
                    {(
                      [
                        { id: 'all', label: 'Tudo' },
                        { id: 'bank', label: 'Push Android' },
                        { id: 'app', label: 'Alertas do app' },
                      ] as const
                    ).map((flt) => (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setHistoryFilter(flt.id);
                        }}
                        className={`h-7 px-3 rounded-full cursor-pointer whitespace-nowrap transition-colors ${
                          historyFilter === flt.id
                            ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] font-semibold'
                            : 'text-[#6B7280] dark:text-[#A1A6B3] font-medium hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                        }`}
                      >
                        {flt.label}
                      </button>
                    ))}
                  </div>

                  {combinedHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearVisibleHistory}
                      className="text-[11px] text-[#6B7280] hover:text-[#B93842] dark:text-[#A1A6B3] dark:hover:text-[#E06A72] transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Limpar</span>
                    </button>
                  )}
                </div>

                {combinedHistory.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <div className="w-11 h-11 rounded-2xl bg-[#F2F3F5] dark:bg-[#24272E] text-[#9CA3AF] mx-auto flex items-center justify-center">
                      <Clock className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                      Nenhum registro neste histórico
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] max-w-xs mx-auto leading-relaxed">
                      As aprovações ou descartes de push bancário e os alertas recebidos ficam salvos aqui.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F3F4F6] dark:divide-[#22252C] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl overflow-hidden bg-[#FFFFFF] dark:bg-[#1A1C21]">
                    {combinedHistory.map((item) => {
                      if (item.kind === 'bank') {
                        const { entry } = item;
                        const statusLabel =
                          entry.decision === 'approved'
                            ? 'Aprovada'
                            : entry.decision === 'edited'
                              ? 'Revisada'
                              : 'Descartada';
                        const statusColor =
                          entry.decision === 'approved'
                            ? 'text-[#246A49] dark:text-[#4AA878]'
                            : entry.decision === 'edited'
                              ? 'text-[#8C5E22] dark:text-[#E2C8A0]'
                              : 'text-[#9CA3AF]';

                        return (
                          <div
                            key={`bank-hist-${entry.id}`}
                            className="p-3.5 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A1A6B3] truncate">
                                <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                                {' · '}
                                <span>{entry.bankName}</span>
                                {' · '}
                                <span className="font-mono tabular-nums">
                                  {formatNotificationTimestamp(entry.decidedAt)}
                                </span>
                              </p>
                              <div className="flex items-baseline justify-between gap-2">
                                <p className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                                  {entry.title}
                                </p>
                                <span
                                  className={`text-xs font-bold font-mono tabular-nums shrink-0 ${
                                    shouldMaskFinance
                                      ? 'text-[#6B7280] dark:text-[#A1A6B3]'
                                      : entry.type === 'receita'
                                        ? 'text-[#246A49] dark:text-[#4AA878]'
                                        : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                                  }`}
                                >
                                  {shouldMaskFinance
                                    ? 'R$ •••'
                                    : `${entry.type === 'receita' ? '+' : '-'}${formatMoney(entry.amount)}`}
                                </span>
                              </div>
                              {entry.rawText && entry.rawText !== entry.title && (
                                <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] line-clamp-2 leading-relaxed">
                                  “{entry.rawText}”
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => removeBankHistoryEntry(entry.id)}
                              aria-label="Remover item do histórico"
                              title="Remover item do histórico"
                              className="pressable w-8 h-8 rounded-full flex items-center justify-center text-[#9CA3AF] hover:text-[#B93842] dark:hover:text-[#E06A72] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      }

                      const { notif } = item;
                      return (
                        <div
                          key={`app-hist-${notif.id}`}
                          className="p-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] font-mono tabular-nums truncate">
                              Alerta · {formatNotificationTimestamp(notif.timestamp)}
                            </p>
                            <p className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                              {notif.title}
                            </p>
                            <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
                              {notif.body}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => dismissNotification(notif.id)}
                            aria-label="Excluir notificação"
                            title="Excluir notificação"
                            className="pressable w-8 h-8 rounded-full flex items-center justify-center text-[#9CA3AF] hover:text-[#B93842] dark:hover:text-[#E06A72] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="mt-4 pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35] flex justify-end shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="pressable min-h-[44px] px-5 py-2 rounded-full text-xs font-semibold bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2F333C] text-[#1A1B1E] dark:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
