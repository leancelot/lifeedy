import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Gift,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  StickyNote,
  Upload,
} from 'lucide-react';
import { usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { DraftImageAttachment, DraftNote, LocalCalendarEvent, TaskItem } from '../../types';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { formatMonthYearTitle, getAllUpcomingHolidays } from '../../utils/agendaMonthUtils';
import { formatLocalDateIso } from '../../utils/dateUtils';
import {
  buildDraftSummaryNote,
  extractAmountFromDraftText,
  guessFinanceCategoryFromText,
  matchesDraftSearch,
} from '../../utils/draftConversionUtils';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { ImageLightboxModal } from '../Common/ImageLightboxModal';
import { QuickCreateRequest } from '../Common/QuickCreateModal';
import { DraftDetailModal } from '../Dashboard/DraftDetailModal';
import { AgendaEventDetailModal, AgendaSpecialDateModal } from './AgendaModals';
import {
  AgendaDraftRow,
  AgendaEventRow,
  AgendaFocusBar,
  AgendaTaskRow,
  renderAgendaCategoryIcon,
} from './AgendaTimelineComponents';
import { MonthCalendarGrid } from './MonthCalendarGrid';

const RichDraftModal = lazyWithRetry(
  () => import('../Dashboard/RichDraftModal').then((m) => ({ default: m.RichDraftModal })),
  'rich-draft-modal'
);

interface AgendaTasksViewProps {
  onOpenQuickCreate?: (req: QuickCreateRequest) => void;
  initialFocusDate?: string | null;
  onConsumeInitialFocusDate?: () => void;
}

const toLocalDateStr = (d: Date): string => formatLocalDateIso(d);

const addDays = (dateStr: string, offset: number): string => {
  const base = new Date(`${dateStr}T12:00:00`);
  base.setDate(base.getDate() + offset);
  return toLocalDateStr(base);
};

const getWeekDays = (anchorDateStr: string): string[] => {
  const base = new Date(`${anchorDateStr}T12:00:00`);
  const dayOfWeek = base.getDay();
  const sunday = new Date(base);
  sunday.setDate(base.getDate() - dayOfWeek);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    return toLocalDateStr(d);
  });
};

const getEventDateStr = (ev: LocalCalendarEvent): string => {
  if (ev.start?.date) return ev.start.date.slice(0, 10);
  if (ev.start?.dateTime) return toLocalDateStr(new Date(ev.start.dateTime));
  return '';
};

const getEventTimeStr = (ev: LocalCalendarEvent): string => {
  if (ev.start?.dateTime) {
    return new Date(ev.start.dateTime).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Dia todo';
};

const getEventSortTime = (ev: LocalCalendarEvent): string => {
  if (!ev.start?.dateTime) return '00:00';
  const d = new Date(ev.start.dateTime);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

type TimelineEntry =
  | { kind: 'event'; sortTime: string; hasTime: boolean; event: LocalCalendarEvent }
  | { kind: 'task'; sortTime: string; hasTime: boolean; task: TaskItem }
  | { kind: 'draft'; sortTime: string; hasTime: boolean; draft: DraftNote };

export const AgendaTasksView: React.FC<AgendaTasksViewProps> = ({
  onOpenQuickCreate,
  initialFocusDate,
  onConsumeInitialFocusDate,
}) => {
  const { enabledModules, googleDriveState, signInWithGoogleAccount } = useWorkspace();
  const {
    localEvents,
    calendarEvents,
    googleCalendarState,
    syncGoogleCalendarNow,
    toggleSelectedCalendar,
    setDefaultTargetCalendar,
    removeGoogleEvent,
    createTaskFromCalendarEvent,
    removeLocalEvent,
    addSpecialDate,
    importIcsCalendar,
    exportAgendaIcs,
    tasks,
    addTask,
    updateTask,
    toggleTaskCompletion,
    snoozeTaskToTomorrow,
    deleteTask,
    toggleSubtask,
    scheduleTaskInCalendar,
    draftNotes,
    updateDraftNote,
    convertDraftToTask,
  } = usePlanner();

  const todayStr = toLocalDateStr(new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('day');
  const [typeFilter, setTypeFilter] = useState<'all' | 'events' | 'specials' | 'tasks' | 'drafts'>(
    'all'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quickTaskTitle, setQuickTaskTitle] = useState<string>('');
  const [icsFeedback, setIcsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isAgendaMenuOpen, setIsAgendaMenuOpen] = useState(false);
  const [isGooglePickerOpen, setIsGooglePickerOpen] = useState(false);
  const icsFileInputRef = useRef<HTMLInputElement>(null);
  const agendaMenuRef = useRef<HTMLDivElement>(null);

  // Secondary Agenda modals
  const [isSpecialModalOpen, setIsSpecialModalOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<DraftNote | null>(null);
  const [previewImage, setPreviewImage] = useState<{
    image: DraftImageAttachment;
    title?: string;
  } | null>(null);

  // Special date / Birthday form
  const [specialTitle, setSpecialTitle] = useState('');
  const [specialDate, setSpecialDate] = useState(todayStr);
  const [specialCategory, setSpecialCategory] = useState<'birthday' | 'commemorative' | 'holiday'>(
    'birthday'
  );
  const [specialRecurring, setSpecialRecurring] = useState(true);
  const [specialNotes, setSpecialNotes] = useState('');

  // Focus Timer (Pomodoro 25m)
  const [focusTask, setFocusTask] = useState<TaskItem | null>(null);
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  useBackHandler(isSpecialModalOpen, () => {
    setIsSpecialModalOpen(false);
    return true;
  });

  const selectedEvent = useMemo(
    () => (selectedEventId ? calendarEvents.find((ev) => ev.id === selectedEventId) || null : null),
    [calendarEvents, selectedEventId]
  );

  useBackHandler(Boolean(selectedEvent), () => {
    setSelectedEventId(null);
    return true;
  });

  useBackHandler(isAgendaMenuOpen, () => {
    setIsAgendaMenuOpen(false);
    return true;
  });

  useEffect(() => {
    if (initialFocusDate && /^\d{4}-\d{2}-\d{2}$/.test(initialFocusDate)) {
      setSelectedDateStr(initialFocusDate);
      setViewMode('day');
      onConsumeInitialFocusDate?.();
    }
  }, [initialFocusDate, onConsumeInitialFocusDate]);

  useEffect(() => {
    if (!isAgendaMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (agendaMenuRef.current && !agendaMenuRef.current.contains(event.target as Node)) {
        setIsAgendaMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAgendaMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAgendaMenuOpen]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev - 1);
      }, 1000);
    } else if (timerSeconds === 0 && isTimerRunning) {
      setIsTimerRunning(false);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, timerSeconds]);

  const weekDays = useMemo(() => getWeekDays(selectedDateStr), [selectedDateStr]);

  // Todos os próximos feriados (a partir de hoje, incluindo próximos meses)
  const upcomingHolidays = useMemo(
    () => getAllUpcomingHolidays(calendarEvents, todayStr),
    [calendarEvents, todayStr]
  );

  const writableGoogleCalendars = useMemo(
    () =>
      googleCalendarState.calendars.filter(
        (c) => c.accessRole === 'owner' || c.accessRole === 'writer'
      ),
    [googleCalendarState.calendars]
  );

  const buildTimelineForDate = (dateStr: string): TimelineEntry[] => {
    const q = searchQuery.trim().toLowerCase();
    const entries: TimelineEntry[] = [];

    if (typeFilter !== 'tasks' && typeFilter !== 'drafts') {
      calendarEvents.forEach((ev) => {
        if (getEventDateStr(ev) !== dateStr) return;
        if (
          typeFilter === 'specials' &&
          ev.eventCategory !== 'birthday' &&
          ev.eventCategory !== 'holiday' &&
          ev.eventCategory !== 'commemorative'
        ) {
          return;
        }
        if (q) {
          const match =
            (ev.summary || '').toLowerCase().includes(q) ||
            (ev.description || '').toLowerCase().includes(q) ||
            (ev.location || '').toLowerCase().includes(q) ||
            (ev.calendarSummary || '').toLowerCase().includes(q);
          if (!match) return;
        }
        entries.push({
          kind: 'event',
          sortTime: getEventSortTime(ev),
          hasTime: Boolean(ev.start?.dateTime),
          event: ev,
        });
      });
    }

    if (
      enabledModules.dashboardDrafts &&
      (typeFilter === 'all' || typeFilter === 'drafts')
    ) {
      draftNotes.forEach((draft) => {
        if (draft.scheduledDate !== dateStr) return;
        if (!matchesDraftSearch(draft, searchQuery)) return;
        entries.push({
          kind: 'draft',
          sortTime: '00:30',
          hasTime: false,
          draft,
        });
      });
    }

    if (typeFilter !== 'events' && typeFilter !== 'specials' && typeFilter !== 'drafts') {
      tasks.forEach((task) => {
        if (task.dueDate !== dateStr) return;
        if (!showCompleted && task.completed) return;
        if (selectedCategory !== 'all' && task.category !== selectedCategory) return;
        if (q) {
          const match =
            task.title.toLowerCase().includes(q) ||
            (task.description || '').toLowerCase().includes(q);
          if (!match) return;
        }
        entries.push({
          kind: 'task',
          sortTime: task.dueTime || '99:99',
          hasTime: Boolean(task.dueTime),
          task,
        });
      });
    }

    return entries.sort((a, b) => {
      const rank = (entry: TimelineEntry) => {
        if (entry.kind === 'event' && !entry.hasTime) return 0;
        if (entry.kind === 'draft') return 1;
        if (entry.hasTime) return 2;
        return 3;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a.sortTime.localeCompare(b.sortTime);
    });
  };

  const dayTimeline = useMemo(
    () => buildTimelineForDate(selectedDateStr),
    [
      selectedDateStr,
      tasks,
      calendarEvents,
      draftNotes,
      enabledModules.dashboardDrafts,
      typeFilter,
      selectedCategory,
      showCompleted,
      searchQuery,
    ]
  );

  const overdueTasks = useMemo(() => {
    if (
      viewMode !== 'day' ||
      selectedDateStr !== todayStr ||
      typeFilter === 'events' ||
      typeFilter === 'specials' ||
      typeFilter === 'drafts'
    ) {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (t.completed || t.dueDate >= todayStr) return false;
        if (selectedCategory !== 'all' && t.category !== selectedCategory) return false;
        if (q) {
          return (
            t.title.toLowerCase().includes(q) ||
            (t.description || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [viewMode, selectedDateStr, todayStr, tasks, typeFilter, selectedCategory, searchQuery]);

  const activeDayTitle = useMemo(() => {
    if (viewMode === 'month') {
      const anchor = new Date(`${selectedDateStr}T12:00:00`);
      return formatMonthYearTitle(anchor.getFullYear(), anchor.getMonth());
    }
    if (viewMode === 'day') {
      const formatted = new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date(`${selectedDateStr}T12:00:00`));
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    }
    const start = new Date(`${weekDays[0]}T12:00:00`);
    const end = new Date(`${weekDays[6]}T12:00:00`);
    const startFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(start);
    const endFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(end);
    return `${startFmt} – ${endFmt}`;
  }, [viewMode, selectedDateStr, weekDays]);

  const totalPendingCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks]
  );

  const navigateStep = (direction: -1 | 1) => {
    hapticSelection();
    if (viewMode === 'month') {
      setSelectedDateStr((prev) => {
        const cur = new Date(`${prev}T12:00:00`);
        const targetMonth = cur.getMonth() + direction;
        const targetYear = cur.getFullYear();
        const maxDay = new Date(targetYear, targetMonth + 1, 0, 12, 0, 0).getDate();
        const nextDate = new Date(targetYear, targetMonth, Math.min(cur.getDate(), maxDay), 12, 0, 0);
        return toLocalDateStr(nextDate);
      });
      return;
    }
    const offset = viewMode === 'day' ? direction : direction * 7;
    setSelectedDateStr((prev) => addDays(prev, offset));
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    addTask({
      title: quickTaskTitle.trim(),
      dueDate: selectedDateStr,
      priority: 'medium',
      category: 'pessoal',
      completed: false,
      subtasks: [],
    });
    setQuickTaskTitle('');
  };

  const showIcsToast = (type: 'success' | 'error', text: string) => {
    setIcsFeedback({ type, text });
    setTimeout(() => {
      setIcsFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const handleImportIcsFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) {
        showIcsToast('error', 'Arquivo .ics vazio ou ilegível.');
        return;
      }
      const res = importIcsCalendar(content);
      if (res.addedCount > 0) {
        const extra =
          res.duplicateCount > 0 ? ` (${res.duplicateCount} repetido(s) ignorado(s))` : '';
        showIcsToast('success', `${res.addedCount} compromisso(s) importado(s)${extra}.`);
      } else if (res.duplicateCount > 0) {
        showIcsToast(
          'success',
          `Todos os ${res.duplicateCount} evento(s) do arquivo já estavam na agenda.`
        );
      } else {
        showIcsToast('error', 'Nenhum evento válido encontrado nesse arquivo .ics.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportIcs = () => {
    if (localEvents.length === 0) {
      showIcsToast('error', 'Crie ao menos um compromisso próprio antes de exportar.');
      return;
    }
    const count = exportAgendaIcs();
    showIcsToast('success', `${count} compromisso(s) exportado(s) em arquivo .ics.`);
  };

  // Todos os próximos feriados (futuros) + aniversários/datas comemorativas próximos
  const upcomingSpecialDates = useMemo(() => {
    const birthdayLimitDate = addDays(todayStr, 120);
    const q = searchQuery.trim().toLowerCase();
    return calendarEvents
      .filter((ev) => {
        const isHoliday = ev.eventCategory === 'holiday';
        const isBirthdayOrComm =
          ev.eventCategory === 'birthday' || ev.eventCategory === 'commemorative';
        if (!isHoliday && !isBirthdayOrComm) return false;

        const d = getEventDateStr(ev);
        if (!d || d < todayStr) return false;
        if (!isHoliday && d > birthdayLimitDate) return false;

        if (q) {
          return (
            (ev.summary || '').toLowerCase().includes(q) ||
            (ev.description || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => getEventDateStr(a).localeCompare(getEventDateStr(b)));
  }, [calendarEvents, todayStr, searchQuery]);

  const handleSaveSpecialDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!specialTitle.trim() || !specialDate) return;
    const monthDay = specialRecurring ? specialDate.slice(5, 10) : specialDate;
    addSpecialDate({
      title: specialTitle.trim(),
      monthDay,
      category: specialCategory,
      notes: specialNotes.trim() || undefined,
      recurringYearly: specialRecurring,
    });
    hapticSuccess();
    setSpecialTitle('');
    setSpecialNotes('');
    setIsSpecialModalOpen(false);
  };

  const openTaskCreate = (dateStr: string) => {
    onOpenQuickCreate?.({ mode: 'create', tab: 'task', initialDate: dateStr });
  };

  const openEventCreate = (dateStr: string) => {
    onOpenQuickCreate?.({ mode: 'create', tab: 'event', initialDate: dateStr });
  };

  const openTaskEdit = (task: TaskItem) => {
    onOpenQuickCreate?.({ mode: 'edit', tab: 'task', editingTask: task });
  };

  const openEventEdit = (ev: LocalCalendarEvent) => {
    onOpenQuickCreate?.({ mode: 'edit', tab: 'event', editingEvent: ev });
  };

  const openDraftCreate = (dateStr: string) => {
    onOpenQuickCreate?.({ mode: 'create', tab: 'draft', initialDate: dateStr });
  };

  const openDraftFinanceConversion = (draft: DraftNote) => {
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
        date: draft.scheduledDate || selectedDateStr,
        paymentMethod: 'pix',
        notes: notes || undefined,
      },
    });
  };

  const openDraftEventConversion = (draft: DraftNote) => {
    const { title, notes } = buildDraftSummaryNote(draft);
    onOpenQuickCreate?.({
      tab: 'event',
      eventPrefill: {
        summary: title,
        description: notes || undefined,
        date: draft.scheduledDate || selectedDateStr,
      },
    });
  };

  const renderTaskCard = (task: TaskItem, compact = false) => (
    <AgendaTaskRow
      key={`task-${task.id}`}
      task={task}
      compact={compact}
      onToggleCompletion={toggleTaskCompletion}
      onSnoozeTomorrow={snoozeTaskToTomorrow}
      onRescheduleDate={(id, nextDate) => updateTask(id, { dueDate: nextDate })}
      onScheduleInCalendar={scheduleTaskInCalendar}
      onStartFocus={(t) => {
        setFocusTask(t);
        setTimerSeconds(25 * 60);
        setIsTimerRunning(true);
      }}
      onEditTask={openTaskEdit}
      onDeleteTask={deleteTask}
      onToggleSubtask={toggleSubtask}
      onPreviewImage={(image, title) => setPreviewImage({ image, title })}
    />
  );

  const renderEventCard = (ev: LocalCalendarEvent, compact = false, showDateBadge = false) => {
    const evDate = getEventDateStr(ev);
    return (
      <AgendaEventRow
        key={`event-${ev.calendarId || ev.source || 'ev'}-${ev.id}-${evDate}`}
        event={ev}
        todayStr={todayStr}
        compact={compact}
        showDateBadge={showDateBadge}
        getEventDateStr={getEventDateStr}
        getEventTimeStr={getEventTimeStr}
        onSelectEvent={(selected) => {
          hapticSelection();
          setSelectedEventId(selected.id);
        }}
        onCreateTaskFromEvent={createTaskFromCalendarEvent}
        onDeleteEvent={removeLocalEvent}
        onDeleteGoogleEvent={removeGoogleEvent}
        onPreviewImage={(image, title) => setPreviewImage({ image, title })}
      />
    );
  };

  const renderDraftCard = (draft: DraftNote, compact = false) => (
    <AgendaDraftRow
      key={`draft-${draft.id}`}
      draft={draft}
      compact={compact}
      onSelectDraft={(selected) => {
        hapticSelection();
        setSelectedDraftId(selected.id);
      }}
    />
  );

  return (
    <div className="space-y-5 pb-20">
      {/* Cabeçalho Principal + Google Agenda + Faixa dos 7 Dias */}
      <section className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-4 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(17,18,21,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-balance text-[#1A1B1E] dark:text-[#F4F5F7]">
              Agenda &amp; Tarefas
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5F6368] dark:text-[#9CA3AF] tabular-nums">
              <span>{totalPendingCount} pendente(s)</span>
              <span aria-hidden="true">·</span>
              <span>{calendarEvents.length} compromisso(s)</span>
            </div>
            <input
              ref={icsFileInputRef}
              type="file"
              accept={
                Capacitor.isNativePlatform()
                  ? undefined
                  : '.ics,text/calendar,application/ics,application/octet-stream'
              }
              onChange={handleImportIcsFile}
              className="hidden"
            />
            {icsFeedback && (
              <div
                className={`mt-2 px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-medium ${
                  icsFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300'
                }`}
              >
                {icsFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{icsFeedback.text}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 w-full lg:w-auto">
            <div className="flex items-center gap-1.5 bg-[#F2F3F5] dark:bg-[#24272E] p-1 rounded-full text-xs font-semibold">
              {(
                [
                  { id: 'day', label: 'Dia' },
                  { id: 'week', label: 'Semana' },
                  { id: 'month', label: 'Mês' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setViewMode(tab.id);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-full transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center ${
                    viewMode === tab.id
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                      : 'text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openTaskCreate(selectedDateStr)}
                className="pressable h-10 px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:hover:bg-[#E2E4E9] text-white dark:text-[#111215] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Tarefa</span>
              </button>

              <div className="relative" ref={agendaMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setIsAgendaMenuOpen((prev) => !prev);
                  }}
                  aria-label="Mais ações da agenda"
                  aria-expanded={isAgendaMenuOpen}
                  aria-haspopup="menu"
                  className="pressable w-10 h-10 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#5F6368] dark:text-[#9CA3AF] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {isAgendaMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] shadow-xl p-1.5 z-30 animate-sheet-up"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsAgendaMenuOpen(false);
                        openEventCreate(selectedDateStr);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center gap-2.5 cursor-pointer"
                    >
                      <CalendarPlus className="w-4 h-4 text-[#1A1B1E] dark:text-[#E2E4E9] shrink-0" />
                      <span>Novo Compromisso</span>
                    </button>
                    {enabledModules.dashboardDrafts && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsAgendaMenuOpen(false);
                          openDraftCreate(selectedDateStr);
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center gap-2.5 cursor-pointer"
                      >
                        <StickyNote className="w-4 h-4 text-[#B46914] dark:text-[#E0A148] shrink-0" />
                        <span>Novo Rascunho neste dia</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsAgendaMenuOpen(false);
                        hapticSelection();
                        setSpecialDate(selectedDateStr);
                        setIsSpecialModalOpen(true);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Gift className="w-4 h-4 text-[#B46914] dark:text-[#E0A148] shrink-0" />
                      <span>Aniversário ou Data</span>
                    </button>
                    <div className="my-1 border-t border-[#F2F3F5] dark:border-[#24272E]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsAgendaMenuOpen(false);
                        icsFileInputRef.current?.click();
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[#80868B] dark:text-[#9CA3AF] shrink-0" />
                      <span>Importar arquivo .ics</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsAgendaMenuOpen(false);
                        handleExportIcs();
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#80868B] dark:text-[#9CA3AF] shrink-0" />
                      <span>Exportar agenda .ics</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Barra de Sincronização Google Agenda + Cache Offline */}
        <div className="pt-3 border-t border-[#F2F3F5] dark:border-[#24272E] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Google Agenda
              </p>
              <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] font-mono tabular-nums truncate">
                {!googleCalendarState.isConnectedAccount
                  ? 'Conecte para ler, criar, editar e excluir eventos'
                  : googleCalendarState.lastSyncedAt
                  ? `Sincronizado às ${new Date(
                      googleCalendarState.lastSyncedAt
                    ).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })} · ${googleCalendarState.cachedEventsCount} evento(s)`
                  : `Cache offline · ${googleCalendarState.cachedEventsCount} evento(s)`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {googleCalendarState.isConnectedAccount &&
                googleCalendarState.calendars.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setIsGooglePickerOpen((prev) => !prev);
                    }}
                    className="pressable min-h-[36px] px-3 rounded-full bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2E323B] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      Minhas agendas ({googleCalendarState.selectedCalendarIds.length})
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        isGooglePickerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}

              {!googleCalendarState.isConnectedAccount || !googleCalendarState.hasLiveSession ? (
                <button
                  type="button"
                  disabled={googleDriveState.isAuthBusy || googleCalendarState.isSyncing}
                  onClick={() => {
                    hapticSelection();
                    void signInWithGoogleAccount();
                  }}
                  className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:hover:bg-[#E2E4E9] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      googleDriveState.isAuthBusy || googleCalendarState.isSyncing
                        ? 'animate-spin'
                        : ''
                    }`}
                  />
                  <span>
                    {googleCalendarState.isConnectedAccount
                      ? 'Reconectar Google'
                      : 'Conectar Google Agenda'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={googleCalendarState.isSyncing}
                  onClick={() => {
                    hapticSelection();
                    void syncGoogleCalendarNow();
                  }}
                  className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:hover:bg-[#E2E4E9] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${googleCalendarState.isSyncing ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {googleCalendarState.isSyncing ? 'Sincronizando...' : 'Sincronizar ao vivo'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {googleCalendarState.syncError && (
            <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300 bg-[#FAF2E4] dark:bg-[#231D16] border border-[#EADBC3] dark:border-[#3D3225] rounded-xl px-3 py-2">
              {googleCalendarState.syncError}
            </p>
          )}

          {isGooglePickerOpen && googleCalendarState.calendars.length > 0 && (
            <div className="p-3 rounded-2xl bg-[#F7F8FA] dark:bg-[#24272E]/70 border border-[#E5E7EB] dark:border-[#2A2D35] space-y-2.5">
              <p className="text-[11px] font-semibold text-[#5F6368] dark:text-[#9CA3AF]">
                Agendas visíveis
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {googleCalendarState.calendars.map((cal) => {
                  const checked = googleCalendarState.selectedCalendarIds.includes(cal.id);
                  return (
                    <label
                      key={cal.id}
                      className="flex items-center gap-2 text-xs text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer py-1"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          hapticSelection();
                          toggleSelectedCalendar(cal.id);
                        }}
                        className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] shrink-0"
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cal.backgroundColor || '#4285F4' }}
                      />
                      <span className="truncate">{cal.summary}</span>
                    </label>
                  );
                })}
              </div>

              {writableGoogleCalendars.length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#323642] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label
                    htmlFor="default-google-calendar-select"
                    className="text-[11px] font-semibold text-[#5F6368] dark:text-[#9CA3AF]"
                  >
                    Salvar novos eventos em:
                  </label>
                  <select
                    id="default-google-calendar-select"
                    value={googleCalendarState.defaultTargetCalendarId}
                    onChange={(e) => {
                      hapticSelection();
                      setDefaultTargetCalendar(e.target.value);
                    }}
                    className="lifeedy-field min-h-0 h-9 w-full sm:w-auto px-3 py-1 text-xs font-medium cursor-pointer"
                  >
                    {writableGoogleCalendars.map((cal) => (
                      <option key={cal.id} value={cal.id}>
                        {cal.summary}
                        {cal.primary ? ' (Principal)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Navegação de Data + Faixa Horizontal dos 7 Dias */}
        <div className="pt-3 border-t border-[#F2F3F5] dark:border-[#24272E] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-balance text-[#1A1B1E] dark:text-[#F4F5F7]">
              {activeDayTitle}
            </h2>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigateStep(-1)}
                aria-label="Período anterior"
                className="pressable w-10 h-10 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#5F6368] dark:text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setSelectedDateStr(todayStr);
                }}
                className={`pressable h-10 px-4 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center ${
                  selectedDateStr === todayStr
                    ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                    : 'border border-[#E5E7EB] dark:border-[#2A2D35] text-[#5F6368] dark:text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                }`}
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => navigateStep(1)}
                aria-label="Próximo período"
                className="pressable w-10 h-10 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#5F6368] dark:text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {viewMode !== 'month' && (
            <div className="grid grid-cols-7 gap-1.5">
              {weekDays.map((dStr) => {
                const dateObj = new Date(`${dStr}T12:00:00`);
                const weekday = dateObj
                  .toLocaleDateString('pt-BR', { weekday: 'short' })
                  .replace('.', '');
                const dayNum = dateObj.getDate();
                const isSelected = dStr === selectedDateStr;
                const isToday = dStr === todayStr;
                const hasItems =
                  tasks.some((t) => t.dueDate === dStr && !t.completed) ||
                  calendarEvents.some((ev) => getEventDateStr(ev) === dStr) ||
                  (enabledModules.dashboardDrafts &&
                    draftNotes.some((d) => d.scheduledDate === dStr));

                return (
                  <button
                    key={dStr}
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setSelectedDateStr(dStr);
                      if (viewMode === 'week') setViewMode('day');
                    }}
                    className={`min-h-[54px] py-2 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                        : isToday
                        ? 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#1A1B1E] dark:text-[#F4F5F7] border border-[#EADBC3] dark:border-[#3D3225]'
                        : 'bg-[#F7F8FA] dark:bg-[#24272E]/70 text-[#1A1B1E] dark:text-[#F4F5F7] border border-[#E5E7EB]/80 dark:border-[#2A2D35] hover:bg-[#EFEFF2] dark:hover:bg-[#2D313B]'
                    }`}
                  >
                    <span className="text-[11px] uppercase font-semibold opacity-75">{weekday}</span>
                    <span className="text-sm font-bold font-mono tabular-nums">{dayNum}</span>
                    <span
                      className={`w-1 h-1 rounded-full ${
                        hasItems
                          ? isSelected
                            ? 'bg-white dark:bg-[#111215]'
                            : 'bg-[#E05A47]'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Destaque Areia Pastel para todos os Próximos Feriados */}
      {upcomingHolidays.length > 0 && typeFilter !== 'tasks' && typeFilter !== 'drafts' && (
        <section className="rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#EADBC3] dark:border-[#3D3225] p-3.5 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#8A5A19] dark:text-[#E0A148]">
              Próximos feriados ({upcomingHolidays.length})
            </h3>
            <span className="text-[11px] font-mono text-[#8A5A19]/80 dark:text-[#C5B398]">
              Todos os próximos
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {upcomingHolidays.map((holiday) => (
              <button
                key={`agenda-upcoming-hol-${holiday.event.id}-${holiday.dateKey}`}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setSelectedEventId(holiday.event.id);
                }}
                className="pressable min-h-[44px] px-3 py-2 rounded-xl bg-white/75 dark:bg-[#1A1C21]/75 hover:bg-white dark:hover:bg-[#1A1C21] border border-[#EADBC3]/80 dark:border-[#3D3225] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                    {holiday.event.summary}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[#6B5B45] dark:text-[#C5B398]">
                    {new Date(`${holiday.dateKey}T12:00:00`).toLocaleDateString('pt-BR', {
                      day: '2-digit',
                      month: 'short',
                    })}{' '}
                    ·{' '}
                    {holiday.daysUntil === 0
                      ? 'Hoje'
                      : holiday.daysUntil === 1
                      ? 'Amanhã'
                      : `em ${holiday.daysUntil} dias`}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Barra de Modo Foco (Pomodoro) */}
      {focusTask && (
        <AgendaFocusBar
          focusTask={focusTask}
          timerSeconds={timerSeconds}
          isTimerRunning={isTimerRunning}
          onToggleRunning={() => setIsTimerRunning(!isTimerRunning)}
          onReset={() => {
            setIsTimerRunning(false);
            setTimerSeconds(25 * 60);
          }}
          onClose={() => setFocusTask(null)}
        />
      )}

      {/* Filtros Cápsula & Busca */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Tudo' },
                { id: 'events', label: 'Compromissos' },
                { id: 'specials', label: 'Feriados & Aniv.' },
                { id: 'tasks', label: 'Tarefas' },
                ...(enabledModules.dashboardDrafts
                  ? [{ id: 'drafts' as const, label: 'Rascunhos' }]
                  : []),
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setTypeFilter(t.id);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  typeFilter === t.id
                    ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                    : 'bg-[#F2F3F5] dark:bg-[#1E2026] text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filtrar categoria"
            className="lifeedy-field min-h-0 h-10 w-auto px-3 py-1.5 text-xs font-medium cursor-pointer rounded-full"
          >
            <option value="all">Todas categorias</option>
            <option value="trabalho">Trabalho</option>
            <option value="pessoal">Pessoal</option>
            <option value="saude">Saúde</option>
            <option value="estudos">Estudos</option>
            <option value="financas">Finanças</option>
            <option value="outros">Outros</option>
          </select>

          <button
            type="button"
            onClick={() => setShowCompleted(!showCompleted)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showCompleted
                ? 'bg-white dark:bg-[#1A1C21] border-[#E5E7EB] dark:border-[#2A2D35] text-[#5F6368] dark:text-[#9CA3AF]'
                : 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
            }`}
          >
            {showCompleted ? 'Ocultar concluídas' : 'Mostrando pendentes'}
          </button>
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#80868B] pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar na agenda e tarefas..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="lifeedy-field min-h-0 h-10 pl-9 pr-4 rounded-full text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Entrada rápida na Visão Dia */}
      {viewMode === 'day' && (
        <form onSubmit={handleQuickAddTask} className="relative">
          <input
            type="text"
            value={quickTaskTitle}
            onChange={(e) => setQuickTaskTitle(e.target.value)}
            placeholder={
              selectedDateStr === todayStr
                ? 'Adicionar tarefa rápida para hoje...'
                : 'Adicionar tarefa rápida para este dia...'
            }
            className="lifeedy-field min-h-[48px] pl-4 pr-12 py-3 text-sm rounded-full"
          />
          <button
            type="submit"
            disabled={!quickTaskTitle.trim()}
            aria-label="Adicionar tarefa rápida"
            className="pressable absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:text-[#111215] disabled:opacity-30 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Conteúdo Principal: Dia, Mês ou Semana */}
      {viewMode === 'day' ? (
        <div className="space-y-6">
          {overdueTasks.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Pendentes anteriores ({overdueTasks.length})</span>
                </h3>
              </div>
              <div className="space-y-2.5">{overdueTasks.map((t) => renderTaskCard(t))}</div>
            </section>
          )}

          {dayTimeline.length === 0 && typeFilter !== 'specials' ? (
            <div className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-8 sm:p-10 text-center space-y-3 shadow-[0_1px_2px_rgba(17,18,21,0.03)]">
              <div className="w-12 h-12 rounded-2xl bg-[#F2F3F5] dark:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-display text-base font-bold text-balance text-[#1A1B1E] dark:text-[#F4F5F7]">
                Nada agendado para este dia
              </h3>
              <p className="text-xs text-[#5F6368] dark:text-[#9CA3AF] max-w-sm mx-auto leading-relaxed">
                Adicione uma tarefa acima, registre um evento ou salve um aniversário.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openTaskCreate(selectedDateStr)}
                  className="pressable min-h-[44px] px-4 py-2 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer"
                >
                  Nova Tarefa
                </button>
                <button
                  type="button"
                  onClick={() => openEventCreate(selectedDateStr)}
                  className="pressable min-h-[44px] px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold cursor-pointer"
                >
                  Novo Evento
                </button>
                {enabledModules.dashboardDrafts && (
                  <button
                    type="button"
                    onClick={() => openDraftCreate(selectedDateStr)}
                    className="pressable min-h-[44px] px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold cursor-pointer"
                  >
                    Novo Rascunho
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSpecialDate(selectedDateStr);
                    setIsSpecialModalOpen(true);
                  }}
                  className="pressable min-h-[44px] px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold cursor-pointer"
                >
                  Novo Aniversário
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {dayTimeline.length > 0 && (
                <div className="space-y-2.5">
                  {dayTimeline.map((entry) =>
                    entry.kind === 'event'
                      ? renderEventCard(entry.event)
                      : entry.kind === 'draft'
                      ? renderDraftCard(entry.draft)
                      : renderTaskCard(entry.task)
                  )}
                </div>
              )}

              {typeFilter === 'specials' && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-semibold text-[#5F6368] dark:text-[#9CA3AF]">
                      Próximos feriados &amp; Aniversários
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSpecialDate(selectedDateStr);
                        setIsSpecialModalOpen(true);
                      }}
                      className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:underline cursor-pointer"
                    >
                      + Adicionar data
                    </button>
                  </div>
                  {upcomingSpecialDates.length === 0 ? (
                    <div className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-6 text-center text-xs text-[#5F6368] dark:text-[#9CA3AF]">
                      Nenhuma data especial encontrada neste filtro.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {upcomingSpecialDates.map((ev) => renderEventCard(ev, true, true))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      ) : viewMode === 'month' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <MonthCalendarGrid
              selectedDateStr={selectedDateStr}
              todayStr={todayStr}
              tasks={tasks}
              events={calendarEvents}
              draftNotes={enabledModules.dashboardDrafts ? draftNotes : []}
              onSelectDate={(dStr) => setSelectedDateStr(dStr)}
            />
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F2F3F5] dark:border-[#24272E]">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] capitalize truncate">
                  {new Intl.DateTimeFormat('pt-BR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                  }).format(new Date(`${selectedDateStr}T12:00:00`))}
                </h3>
                <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] font-mono tabular-nums">
                  {dayTimeline.length} registro(s) neste dia
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setViewMode('day');
                }}
                className="pressable h-9 px-3.5 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold hover:bg-[#E5E7EB] dark:hover:bg-[#2E323B] cursor-pointer shrink-0"
              >
                Abrir dia
              </button>
            </div>

            <form onSubmit={handleQuickAddTask} className="relative">
              <input
                type="text"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="Adicionar tarefa neste dia..."
                className="lifeedy-field min-h-0 h-10 pl-3 pr-10 rounded-full text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={!quickTaskTitle.trim()}
                aria-label="Adicionar tarefa rápida"
                className="pressable absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:text-[#111215] disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {dayTimeline.length === 0 ? (
              <p className="text-xs text-[#80868B] dark:text-[#9CA3AF] py-4 text-center">
                Dia livre. Use o campo acima ou o botão + Tarefa para agendar.
              </p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
                {dayTimeline.map((entry) =>
                  entry.kind === 'event'
                    ? renderEventCard(entry.event, true)
                    : entry.kind === 'draft'
                    ? renderDraftCard(entry.draft, true)
                    : renderTaskCard(entry.task, true)
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {weekDays.map((dStr) => {
            const entries = buildTimelineForDate(dStr);
            const isToday = dStr === todayStr;
            const formattedDay = new Intl.DateTimeFormat('pt-BR', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
            }).format(new Date(`${dStr}T12:00:00`));

            return (
              <section
                key={dStr}
                className={`bg-white dark:bg-[#1A1C21] border rounded-2xl p-4 space-y-3 ${
                  isToday
                    ? 'border-[#1A1B1E] dark:border-[#F4F5F7]'
                    : 'border-[#E5E7EB] dark:border-[#2A2D35]'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#F2F3F5] dark:border-[#24272E]">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setSelectedDateStr(dStr);
                      setViewMode('day');
                    }}
                    className="flex items-center gap-2 text-left cursor-pointer group"
                  >
                    <span className="text-sm font-bold capitalize text-[#1A1B1E] dark:text-[#F4F5F7] group-hover:underline">
                      {formattedDay}
                    </span>
                    {isToday && (
                      <span className="text-xs font-semibold text-[#E05A47]">
                        · Hoje
                      </span>
                    )}
                    <span className="text-xs text-[#80868B] dark:text-[#9CA3AF] tabular-nums">
                      ({entries.length})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openTaskCreate(dStr)}
                    title="Adicionar tarefa neste dia"
                    className="min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] bg-[#F2F3F5] hover:bg-[#E5E7EB] dark:bg-[#24272E] dark:hover:bg-[#2E323B] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tarefa</span>
                  </button>
                </div>

                {entries.length === 0 ? (
                  <p className="text-xs text-[#80868B] dark:text-[#9CA3AF] py-1">
                    Sem registros para este dia.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {entries.map((entry) =>
                      entry.kind === 'event'
                        ? renderEventCard(entry.event, true)
                        : entry.kind === 'draft'
                        ? renderDraftCard(entry.draft, true)
                        : renderTaskCard(entry.task, true)
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <AgendaEventDetailModal
        selectedEvent={selectedEvent}
        renderCategoryIcon={renderAgendaCategoryIcon}
        getEventDateStr={getEventDateStr}
        getEventTimeStr={getEventTimeStr}
        onClose={() => setSelectedEventId(null)}
        onEditEvent={openEventEdit}
        onCreateTaskFromEvent={createTaskFromCalendarEvent}
        onDeleteEvent={removeLocalEvent}
        onDeleteGoogleEvent={removeGoogleEvent}
      />

      <ImageLightboxModal
        image={previewImage?.image || null}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />

      <DraftDetailModal
        draftId={selectedDraftId}
        onClose={() => setSelectedDraftId(null)}
        onEdit={(draft) => setEditingDraft(draft)}
        onConvertToTask={convertDraftToTask}
        onConvertToFinance={openDraftFinanceConversion}
        onConvertToEvent={openDraftEventConversion}
      />

      {editingDraft && (
        <Suspense fallback={null}>
          <RichDraftModal
            isOpen={Boolean(editingDraft)}
            onClose={() => setEditingDraft(null)}
            editingDraft={editingDraft}
            onSave={(draftData, existingId) => {
              if (existingId) {
                updateDraftNote(existingId, draftData);
              }
            }}
          />
        </Suspense>
      )}

      <AgendaSpecialDateModal
        isOpen={isSpecialModalOpen}
        specialTitle={specialTitle}
        setSpecialTitle={setSpecialTitle}
        specialCategory={specialCategory}
        setSpecialCategory={setSpecialCategory}
        specialDate={specialDate}
        setSpecialDate={setSpecialDate}
        specialRecurring={specialRecurring}
        setSpecialRecurring={setSpecialRecurring}
        specialNotes={specialNotes}
        setSpecialNotes={setSpecialNotes}
        onClose={() => setIsSpecialModalOpen(false)}
        onSubmit={handleSaveSpecialDate}
      />
    </div>
  );
};
