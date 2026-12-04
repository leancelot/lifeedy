import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CalendarPlus,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  CreditCard,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pencil,
  Plus,
  QrCode,
  Send,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { askAssistantWithGemini } from '../../services/aiAssistantService';
import { hapticSelection, hapticSuccess, hapticWarning } from '../../services/hapticsService';
import { AssistantActionPayload } from '../../services/localAiAssistantEngine';
import {
  DraftColorId,
  DraftImageAttachment,
  FinanceCategory,
  LocalCalendarEvent,
  PendingBankNotification,
  TaskItem,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../../types';
import { formatLocalDateIso } from '../../utils/dateUtils';
import { DRAFT_COLOR_OPTIONS } from '../../utils/draftConversionUtils';
import {
  buildInstallmentTransactions,
  computeFirstInvoiceMonth,
} from '../../utils/financeCardAndPayablesUtils';
import {
  getAllFinanceCategories,
  getFinanceCategoryLabel,
} from '../../utils/financeCategoryUtils';
import { EntityMediaPicker } from './EntityMediaPicker';
import { ImageLightboxModal } from './ImageLightboxModal';
import { ModalPortal } from './ModalPortal';

export type QuickCreateTab = 'ai' | 'task' | 'event' | 'transaction' | 'draft';

export interface QuickCreateRequest {
  mode?: 'create' | 'edit';
  tab?: QuickCreateTab;
  initialDate?: string;
  initialTxType?: TransactionType;
  initialTxCategory?: FinanceCategory;
  editingTask?: TaskItem | null;
  editingEvent?: LocalCalendarEvent | null;
  editingTransaction?: Transaction | null;
  editingPendingBank?: PendingBankNotification | null;
  eventPrefill?: {
    summary?: string;
    description?: string;
    date?: string;
  } | null;
  pastedBankPrefill?: {
    type: TransactionType;
    title: string;
    amount: number;
    category: FinanceCategory;
    date: string;
    paymentMethod?: Transaction['paymentMethod'];
    bankName?: string;
    isScheduled?: boolean;
    notes?: string;
  } | null;
}

interface QuickCreateModalProps {
  isOpen: boolean;
  request?: QuickCreateRequest | null;
  initialTab?: QuickCreateTab;
  initialTxType?: TransactionType;
  isFinanceLocked?: boolean;
  onClose: () => void;
  onUnlockFinance?: () => void;
  onOpenQrScanner?: () => void;
  onOpenCreditCards?: () => void;
  onOpenCustomCategories?: () => void;
  onCreated?: (message: string, targetTab?: 'dashboard' | 'agenda' | 'financas') => void;
}

const TABS: Array<{
  id: QuickCreateTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'ai', label: 'IA', Icon: Sparkles },
  { id: 'task', label: 'Tarefa', Icon: CheckSquare },
  { id: 'event', label: 'Compromisso', Icon: CalendarPlus },
  { id: 'transaction', label: 'Transação', Icon: CircleDollarSign },
  { id: 'draft', label: 'Rascunho', Icon: StickyNote },
];

const MONTH_ABBR_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function extractEventDateIso(ev?: LocalCalendarEvent | null): string {
  if (!ev) return formatLocalDateIso();
  if (ev.start?.date) return ev.start.date.slice(0, 10);
  if (ev.start?.dateTime) {
    const d = new Date(ev.start.dateTime);
    if (!Number.isNaN(d.getTime())) return formatLocalDateIso(d);
    return ev.start.dateTime.slice(0, 10);
  }
  return formatLocalDateIso();
}

function extractEventTime(iso?: string, fallback = '09:00'): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const QuickCreateModal: React.FC<QuickCreateModalProps> = ({
  isOpen,
  request,
  initialTab = 'task',
  initialTxType = 'despesa',
  isFinanceLocked = false,
  onClose,
  onUnlockFinance,
  onOpenQrScanner,
  onOpenCreditCards,
  onOpenCustomCategories,
  onCreated,
}) => {
  const { enabledModules, signInWithGoogleAccount } = useWorkspace();
  const {
    tasks,
    calendarEvents,
    addTask,
    updateTask,
    addLocalEvent,
    updateLocalEvent,
    addDraftNote,
    googleCalendarState,
    createGoogleEvent,
    updateGoogleEvent,
    updateEventImages,
  } = usePlanner();
  const {
    transactions,
    addTransaction,
    addTransactionsBatch,
    updateTransaction,
    approvePendingBankNotification,
    creditCards,
    customCategories,
  } = useFinance();

  const editingTask = request?.editingTask || null;
  const editingEvent = request?.editingEvent || null;
  const editingTransaction = request?.editingTransaction || null;
  const editingPendingBank = request?.editingPendingBank || null;
  const pastedBankPrefill = request?.pastedBankPrefill || null;
  const eventPrefill = request?.eventPrefill || null;

  const isEditingEntity = Boolean(
    editingTask || editingEvent || editingTransaction || editingPendingBank
  );

  const requestedTab: QuickCreateTab = editingTask
    ? 'task'
    : editingEvent || eventPrefill
      ? 'event'
      : editingTransaction || editingPendingBank || pastedBankPrefill
        ? 'transaction'
        : request?.tab || initialTab;

  const visibleTabs = TABS.filter((tab) => {
    if (tab.id === 'draft' && !enabledModules.dashboardDrafts) return false;
    if (tab.id === 'ai' && !enabledModules.aiAssistant) return false;
    return true;
  });
  const resolvedInitialTab: QuickCreateTab =
    (requestedTab === 'draft' && !enabledModules.dashboardDrafts) ||
    (requestedTab === 'ai' && !enabledModules.aiAssistant)
      ? 'task'
      : requestedTab;

  const [activeTab, setActiveTab] = useState<QuickCreateTab>(resolvedInitialTab);
  const [previewImage, setPreviewImage] = useState<DraftImageAttachment | null>(null);

  // AI Assistant tab state
  const [aiInput, setAiInput] = useState('');
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiAction, setAiAction] = useState<AssistantActionPayload | undefined>(undefined);
  const [aiSource, setAiSource] = useState<'ai' | 'offline' | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isAiSaving, setIsAiSaving] = useState(false);
  const [isAiListening, setIsAiListening] = useState(false);
  const aiRecognitionRef = useRef<any>(null);

  // Task fields
  const [taskTitle, setTaskTitle] = useState(() => editingTask?.title || '');
  const [taskDescription, setTaskDescription] = useState(() => editingTask?.description || '');
  const [taskDate, setTaskDate] = useState(
    () => editingTask?.dueDate || request?.initialDate || formatLocalDateIso()
  );
  const [taskTime, setTaskTime] = useState(() => editingTask?.dueTime || '');
  const [taskPriority, setTaskPriority] = useState<TaskItem['priority']>(
    () => editingTask?.priority || 'medium'
  );
  const [taskCategory, setTaskCategory] = useState<TaskItem['category']>(
    () => editingTask?.category || 'pessoal'
  );
  const [taskSubtasks, setTaskSubtasks] = useState<TaskItem['subtasks']>(() =>
    editingTask?.subtasks ? [...editingTask.subtasks] : []
  );
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [taskImages, setTaskImages] = useState<DraftImageAttachment[]>(() =>
    editingTask?.images ? [...editingTask.images] : []
  );

  // Event fields
  const [eventSummary, setEventSummary] = useState(
    () => editingEvent?.summary || eventPrefill?.summary || ''
  );
  const [eventDescription, setEventDescription] = useState(
    () => editingEvent?.description || eventPrefill?.description || ''
  );
  const [eventLocation, setEventLocation] = useState(() => editingEvent?.location || '');
  const [eventAllDay, setEventAllDay] = useState(() =>
    Boolean(editingEvent?.start?.date && !editingEvent?.start?.dateTime)
  );
  const [eventDate, setEventDate] = useState(() =>
    editingEvent
      ? extractEventDateIso(editingEvent)
      : eventPrefill?.date || request?.initialDate || formatLocalDateIso()
  );
  const [eventStartTime, setEventStartTime] = useState(() =>
    editingEvent && !(editingEvent.start?.date && !editingEvent.start?.dateTime)
      ? extractEventTime(editingEvent.start?.dateTime, '09:00')
      : '09:00'
  );
  const [eventEndTime, setEventEndTime] = useState(() =>
    editingEvent && !(editingEvent.start?.date && !editingEvent.start?.dateTime)
      ? extractEventTime(editingEvent.end?.dateTime, '10:00')
      : '10:00'
  );
  const writableGoogleCalendars = useMemo(
    () =>
      (googleCalendarState?.calendars || []).filter(
        (c) => c.accessRole === 'owner' || c.accessRole === 'writer'
      ),
    [googleCalendarState?.calendars]
  );
  const [eventDestination, setEventDestination] = useState<'local' | 'google'>(() =>
    editingEvent?.source === 'google'
      ? 'google'
      : !editingEvent && googleCalendarState?.hasLiveSession
        ? 'google'
        : 'local'
  );
  const [targetGoogleCalendarId, setTargetGoogleCalendarId] = useState<string>(
    () =>
      editingEvent?.googleCalendarId ||
      googleCalendarState?.defaultTargetCalendarId ||
      writableGoogleCalendars[0]?.id ||
      'primary'
  );
  const [isSavingGoogleEvent, setIsSavingGoogleEvent] = useState(false);
  const [googleEventError, setGoogleEventError] = useState<string | null>(null);
  const [eventImages, setEventImages] = useState<DraftImageAttachment[]>(() =>
    editingEvent?.images ? [...editingEvent.images] : []
  );

  // Transaction fields
  const seedInitTxType = request?.initialTxType || initialTxType || 'despesa';
  const [txType, setTxType] = useState<TransactionType>(
    () =>
      editingTransaction?.type ||
      editingPendingBank?.type ||
      pastedBankPrefill?.type ||
      seedInitTxType
  );
  const [txTitle, setTxTitle] = useState(
    () =>
      editingTransaction?.title ||
      editingPendingBank?.title ||
      pastedBankPrefill?.title ||
      ''
  );
  const [txAmount, setTxAmount] = useState(() => {
    if (editingTransaction) return String(editingTransaction.amount);
    if (editingPendingBank) return String(editingPendingBank.amount);
    if (pastedBankPrefill && pastedBankPrefill.amount > 0) return String(pastedBankPrefill.amount);
    return '';
  });
  const [txCategory, setTxCategory] = useState<FinanceCategory>(
    () =>
      editingTransaction?.category ||
      editingPendingBank?.category ||
      pastedBankPrefill?.category ||
      request?.initialTxCategory ||
      (seedInitTxType === 'receita' ? 'salario' : 'alimentacao')
  );
  const [txDate, setTxDate] = useState(
    () =>
      editingTransaction?.date ||
      editingPendingBank?.date ||
      pastedBankPrefill?.date ||
      request?.initialDate ||
      formatLocalDateIso()
  );
  const [txPaymentMethod, setTxPaymentMethod] = useState<Transaction['paymentMethod']>(
    () =>
      editingTransaction?.paymentMethod ||
      editingPendingBank?.paymentMethod ||
      pastedBankPrefill?.paymentMethod ||
      'pix'
  );
  const [txNotes, setTxNotes] = useState(() => {
    if (editingTransaction) return editingTransaction.notes || '';
    if (editingPendingBank) {
      return `Movimento capturado (${editingPendingBank.bankName})${
        editingPendingBank.isScheduled ? ' · Lembrete agendado' : ''
      }`;
    }
    if (pastedBankPrefill?.notes) return pastedBankPrefill.notes;
    if (pastedBankPrefill?.bankName) {
      return `Importado de texto (${pastedBankPrefill.bankName})${
        pastedBankPrefill.isScheduled ? ' · Lembrete agendado' : ''
      }`;
    }
    return '';
  });
  const [txRecurring, setTxRecurring] = useState(() =>
    Boolean(
      editingTransaction?.recurring ||
        editingPendingBank?.isScheduled ||
        pastedBankPrefill?.isScheduled
    )
  );
  const [txIgnoreInBalance, setTxIgnoreInBalance] = useState(() =>
    Boolean(editingTransaction?.ignoreInBalance)
  );
  const [txStatus, setTxStatus] = useState<TransactionStatus>(() =>
    editingTransaction?.status === 'pending' ? 'pending' : 'paid'
  );
  const [txDueDate, setTxDueDate] = useState(() => editingTransaction?.dueDate || '');
  const [txCardId, setTxCardId] = useState(
    () => editingTransaction?.cardId || creditCards[0]?.id || ''
  );
  const [txInstallments, setTxInstallments] = useState(1);
  const [txInstallmentAmountMode, setTxInstallmentAmountMode] = useState<'total' | 'installment'>('total');
  const [showTxAdvanced, setShowTxAdvanced] = useState(() =>
    Boolean(editingTransaction || editingPendingBank || pastedBankPrefill)
  );
  const [txImages, setTxImages] = useState<DraftImageAttachment[]>(() =>
    editingTransaction?.images ? [...editingTransaction.images] : []
  );

  // Draft fields
  const [draftMode, setDraftMode] = useState<'text' | 'list'>('text');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftItems, setDraftItems] = useState<string[]>([]);
  const [draftItemInput, setDraftItemInput] = useState('');
  const [draftPinned, setDraftPinned] = useState(true);
  const [draftScheduledDate, setDraftScheduledDate] = useState('');
  const [draftColor, setDraftColor] = useState<DraftColorId>('default');

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    if (!isOpen) return;
    const today = formatLocalDateIso();
    const seedDate = request?.initialDate || today;
    const seedTxType = request?.initialTxType || initialTxType || 'despesa';

    const requested = request?.tab || initialTab;
    const nextTab: QuickCreateTab = request?.editingTask
      ? 'task'
      : request?.editingEvent || request?.eventPrefill
        ? 'event'
        : request?.editingTransaction || request?.editingPendingBank || request?.pastedBankPrefill
          ? 'transaction'
          : (requested === 'draft' && !enabledModules.dashboardDrafts) ||
              (requested === 'ai' && !enabledModules.aiAssistant)
            ? 'task'
            : requested;

    setActiveTab(nextTab);
    setPreviewImage(null);
    setAiInput('');
    setAiReply(null);
    setAiAction(undefined);
    setAiSource(null);
    setAiError(null);
    setIsAiLoading(false);
    setIsAiSaving(false);

    // Task init
    if (request?.editingTask) {
      const t = request.editingTask;
      setTaskTitle(t.title);
      setTaskDescription(t.description || '');
      setTaskDate(t.dueDate || seedDate);
      setTaskTime(t.dueTime || '');
      setTaskPriority(t.priority || 'medium');
      setTaskCategory(t.category || 'pessoal');
      setTaskSubtasks(t.subtasks ? [...t.subtasks] : []);
      setTaskImages(t.images ? [...t.images] : []);
    } else {
      setTaskTitle('');
      setTaskDescription('');
      setTaskDate(seedDate);
      setTaskTime('');
      setTaskPriority('medium');
      setTaskCategory('pessoal');
      setTaskSubtasks([]);
      setTaskImages([]);
    }
    setNewSubtaskText('');

    // Event init
    setGoogleEventError(null);
    setIsSavingGoogleEvent(false);
    if (request?.editingEvent) {
      const ev = request.editingEvent;
      const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
      setEventSummary(ev.summary || '');
      setEventDescription(ev.description || '');
      setEventLocation(ev.location || '');
      setEventAllDay(isAllDay);
      setEventDate(extractEventDateIso(ev));
      setEventStartTime(isAllDay ? '09:00' : extractEventTime(ev.start?.dateTime, '09:00'));
      setEventEndTime(isAllDay ? '10:00' : extractEventTime(ev.end?.dateTime, '10:00'));
      setEventDestination(ev.source === 'google' ? 'google' : 'local');
      setTargetGoogleCalendarId(
        ev.googleCalendarId || googleCalendarState?.defaultTargetCalendarId || 'primary'
      );
      setEventImages(ev.images ? [...ev.images] : []);
    } else if (request?.eventPrefill) {
      setEventSummary(request.eventPrefill.summary || '');
      setEventDescription(request.eventPrefill.description || '');
      setEventLocation('');
      setEventAllDay(false);
      setEventDate(request.eventPrefill.date || seedDate);
      setEventStartTime('09:00');
      setEventEndTime('10:00');
      setEventDestination(googleCalendarState?.hasLiveSession ? 'google' : 'local');
      setTargetGoogleCalendarId(googleCalendarState?.defaultTargetCalendarId || 'primary');
      setEventImages([]);
    } else {
      setEventSummary('');
      setEventDescription('');
      setEventLocation('');
      setEventAllDay(false);
      setEventDate(seedDate);
      setEventStartTime('09:00');
      setEventEndTime('10:00');
      setEventDestination(googleCalendarState?.hasLiveSession ? 'google' : 'local');
      setTargetGoogleCalendarId(googleCalendarState?.defaultTargetCalendarId || 'primary');
      setEventImages([]);
    }

    // Transaction init
    if (request?.editingTransaction) {
      const tx = request.editingTransaction;
      setTxType(tx.type);
      setTxTitle(tx.title);
      setTxAmount(String(tx.amount));
      setTxCategory(tx.category);
      setTxDate(tx.date || seedDate);
      setTxPaymentMethod(tx.paymentMethod || 'pix');
      setTxNotes(tx.notes || '');
      setTxRecurring(Boolean(tx.recurring));
      setTxIgnoreInBalance(Boolean(tx.ignoreInBalance));
      setTxStatus(tx.status === 'pending' ? 'pending' : 'paid');
      setTxDueDate(tx.dueDate || '');
      setTxCardId(tx.cardId || '');
      setTxInstallments(1);
      setTxInstallmentAmountMode('total');
      setShowTxAdvanced(true);
      setTxImages(tx.images ? [...tx.images] : []);
    } else if (request?.editingPendingBank) {
      const bank = request.editingPendingBank;
      setTxType(bank.type);
      setTxTitle(bank.title);
      setTxAmount(String(bank.amount));
      setTxCategory(bank.category);
      setTxDate(bank.date || seedDate);
      setTxPaymentMethod(bank.paymentMethod || 'pix');
      setTxNotes(
        `Movimento capturado (${bank.bankName})${bank.isScheduled ? ' · Lembrete agendado' : ''}`
      );
      setTxRecurring(Boolean(bank.isScheduled));
      setTxIgnoreInBalance(false);
      setTxStatus('paid');
      setTxDueDate('');
      setTxCardId('');
      setTxInstallments(1);
      setTxInstallmentAmountMode('total');
      setShowTxAdvanced(true);
      setTxImages([]);
    } else if (request?.pastedBankPrefill) {
      const pre = request.pastedBankPrefill;
      setTxType(pre.type);
      setTxTitle(pre.title);
      setTxAmount(pre.amount > 0 ? String(pre.amount) : '');
      setTxCategory(pre.category);
      setTxDate(pre.date || seedDate);
      setTxPaymentMethod(pre.paymentMethod || 'pix');
      setTxNotes(
        pre.notes ??
          (pre.bankName
            ? `Importado de texto (${pre.bankName})${pre.isScheduled ? ' · Lembrete agendado' : ''}`
            : '')
      );
      setTxRecurring(Boolean(pre.isScheduled));
      setTxIgnoreInBalance(false);
      setTxStatus('paid');
      setTxDueDate('');
      setTxCardId('');
      setTxInstallments(1);
      setTxInstallmentAmountMode('total');
      setShowTxAdvanced(true);
      setTxImages([]);
    } else {
      setTxType(seedTxType);
      setTxTitle('');
      setTxAmount('');
      setTxCategory(
        request?.initialTxCategory || (seedTxType === 'receita' ? 'salario' : 'alimentacao')
      );
      setTxDate(seedDate);
      setTxPaymentMethod('pix');
      setTxNotes('');
      setTxRecurring(false);
      setTxIgnoreInBalance(false);
      setTxStatus('paid');
      setTxDueDate('');
      setTxCardId(creditCards[0]?.id || '');
      setTxInstallments(1);
      setTxInstallmentAmountMode('total');
      setShowTxAdvanced(false);
      setTxImages([]);
    }

    // Draft init
    setDraftMode('text');
    setDraftTitle('');
    setDraftContent('');
    setDraftItems([]);
    setDraftItemInput('');
    setDraftPinned(true);
    setDraftScheduledDate(
      nextTab === 'draft' && request?.initialDate ? request.initialDate : ''
    );
    setDraftColor('default');
  }, [
    isOpen,
    request,
    initialTab,
    initialTxType,
    enabledModules.dashboardDrafts,
    enabledModules.aiAssistant,
    creditCards,
    googleCalendarState?.defaultTargetCalendarId,
    googleCalendarState?.hasLiveSession,
  ]);

  useEffect(() => {
    if (!isOpen && aiRecognitionRef.current) {
      try {
        aiRecognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsAiListening(false);
    }
  }, [isOpen]);

  const categoryOptions = useMemo(
    () => getAllFinanceCategories(customCategories, txType),
    [customCategories, txType]
  );

  const categoryOptionsWithSelected = useMemo(() => {
    if (categoryOptions.some((c) => c.id === txCategory)) return categoryOptions;
    return [
      ...categoryOptions,
      {
        id: txCategory,
        name: getFinanceCategoryLabel(txCategory, customCategories),
        type: 'ambos' as const,
        color: '#9E8E84',
        isCustom: false,
      },
    ];
  }, [categoryOptions, customCategories, txCategory]);

  const selectedCard = useMemo(
    () => creditCards.find((c) => c.id === txCardId),
    [creditCards, txCardId]
  );

  const isCreatingTx = !editingTransaction;
  const showCreditCardControls =
    enabledModules.creditCards && txType === 'despesa' && txPaymentMethod === 'cartao_credito';

  const installmentPreview = useMemo(() => {
    if (!showCreditCardControls) return null;
    const rawNum = parseFloat(txAmount.replace(',', '.'));
    if (!Number.isFinite(rawNum) || rawNum <= 0) return null;

    const firstInvoice = selectedCard
      ? computeFirstInvoiceMonth(txDate, selectedCard.closingDay, selectedCard.dueDay)
      : null;

    const perParcel =
      txInstallments > 1 && txInstallmentAmountMode === 'total'
        ? rawNum / txInstallments
        : rawNum;
    const totalAmt =
      txInstallments > 1 && txInstallmentAmountMode === 'installment'
        ? rawNum * txInstallments
        : rawNum;

    return {
      perParcel,
      totalAmt,
      firstInvoiceLabel: firstInvoice
        ? `${MONTH_ABBR_PT[firstInvoice.monthIndex]}/${firstInvoice.year}`
        : null,
    };
  }, [
    selectedCard,
    showCreditCardControls,
    txAmount,
    txDate,
    txInstallmentAmountMode,
    txInstallments,
  ]);

  if (!isOpen) return null;

  const modalTitle = editingTask
    ? 'Editar Tarefa'
    : editingEvent
      ? 'Editar Compromisso'
      : editingPendingBank
        ? 'Revisar Lançamento Bancário'
        : editingTransaction
          ? 'Editar Transação'
          : 'Novo registro';

  const handleAddSubtaskDraft = () => {
    const clean = newSubtaskText.trim();
    if (!clean) return;
    hapticSelection();
    setTaskSubtasks((prev) => [
      ...prev,
      { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: clean, completed: false },
    ]);
    setNewSubtaskText('');
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskDate) return;
    hapticSuccess();
    const pendingExtraSub = newSubtaskText.trim();
    const finalSubtasks = pendingExtraSub
      ? [
          ...taskSubtasks,
          { id: `sub-${Date.now()}`, title: pendingExtraSub, completed: false },
        ]
      : taskSubtasks;

    if (editingTask) {
      updateTask(editingTask.id, {
        title: taskTitle.trim(),
        description: taskDescription.trim() || undefined,
        dueDate: taskDate,
        dueTime: taskTime || undefined,
        priority: taskPriority,
        category: taskCategory,
        subtasks: finalSubtasks,
        images: taskImages.length > 0 ? taskImages : undefined,
      });
      onCreated?.('Tarefa atualizada na Agenda.', 'agenda');
    } else {
      addTask({
        title: taskTitle.trim(),
        description: taskDescription.trim() || undefined,
        dueDate: taskDate,
        dueTime: taskTime || undefined,
        priority: taskPriority,
        category: taskCategory,
        completed: false,
        subtasks: finalSubtasks,
        images: taskImages.length > 0 ? taskImages : undefined,
      });
      onCreated?.('Tarefa adicionada à Agenda.', 'agenda');
    }
    onClose();
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventSummary.trim() || !eventDate) return;
    setGoogleEventError(null);
    hapticSuccess();

    const payload = eventAllDay
      ? {
          summary: eventSummary.trim(),
          description: eventDescription.trim() || undefined,
          location: eventLocation.trim() || undefined,
          allDay: true,
          date: eventDate,
          startDateTime: `${eventDate}T00:00:00Z`,
          endDateTime: `${eventDate}T23:59:59Z`,
        }
      : (() => {
          const startDate = new Date(`${eventDate}T${eventStartTime || '09:00'}:00`);
          let endDate = new Date(`${eventDate}T${eventEndTime || '10:00'}:00`);
          if (endDate <= startDate) {
            endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
          }
          return {
            summary: eventSummary.trim(),
            description: eventDescription.trim() || undefined,
            location: eventLocation.trim() || undefined,
            allDay: false,
            startDateTime: startDate.toISOString(),
            endDateTime: endDate.toISOString(),
          };
        })();

    if (editingEvent) {
      if (editingEvent.source === 'google') {
        if (!googleCalendarState.hasLiveSession) {
          setGoogleEventError('Reconecte sua conta Google antes de salvar alterações.');
          return;
        }
        const target = editingEvent;
        updateEventImages(target, eventImages);
        onClose();
        updateGoogleEvent(target, payload, () => {
          onCreated?.('Compromisso atualizado no Google Agenda.', 'agenda');
        });
        return;
      }
      updateLocalEvent(editingEvent.id, {
        ...payload,
        images: eventImages.length > 0 ? eventImages : undefined,
      });
      onCreated?.('Compromisso atualizado na Agenda.', 'agenda');
      onClose();
      return;
    }

    if (eventDestination === 'google') {
      if (!googleCalendarState.hasLiveSession) {
        setGoogleEventError('Conecte ou reconecte sua conta Google para salvar no Google Agenda.');
        return;
      }
      setIsSavingGoogleEvent(true);
      try {
        const res = await createGoogleEvent(payload, targetGoogleCalendarId);
        if (!res.ok) {
          setGoogleEventError(res.error || 'Erro ao salvar evento no Google Agenda.');
          return;
        }
        if (res.event && eventImages.length > 0) {
          updateEventImages(res.event, eventImages);
        }
        onCreated?.('Compromisso salvo no Google Agenda.', 'agenda');
        onClose();
      } finally {
        setIsSavingGoogleEvent(false);
      }
      return;
    }

    addLocalEvent({
      ...payload,
      images: eventImages.length > 0 ? eventImages : undefined,
    });
    onCreated?.('Compromisso salvo na Agenda Local.', 'agenda');
    onClose();
  };

  const handleSubmitTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(txAmount.replace(',', '.'));
    if (!txTitle.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    hapticSuccess();

    const cleanDate = txDate || formatLocalDateIso();
    const normalizedStatus: TransactionStatus =
      txType === 'receita' ? 'paid' : enabledModules.payables ? txStatus : 'paid';
    const normalizedDueDate =
      txType === 'despesa' && (normalizedStatus === 'pending' || txDueDate)
        ? txDueDate || cleanDate
        : undefined;

    if (editingTransaction) {
      updateTransaction(editingTransaction.id, {
        type: txType,
        title: txTitle.trim(),
        amount: parsedAmount,
        category: txCategory,
        date: cleanDate,
        paymentMethod: txPaymentMethod,
        notes: txNotes.trim() || undefined,
        recurring: txRecurring || undefined,
        ignoreInBalance: txIgnoreInBalance || undefined,
        status: normalizedStatus,
        dueDate: normalizedDueDate,
        paidAt:
          normalizedStatus === 'paid'
            ? editingTransaction.paidAt || cleanDate
            : undefined,
        cardId:
          txType === 'despesa' && txPaymentMethod === 'cartao_credito'
            ? txCardId || undefined
            : undefined,
        images: txImages.length > 0 ? txImages : undefined,
      });
      onCreated?.('Transação atualizada em Finanças.', 'financas');
      onClose();
      return;
    }

    const baseTransaction: Omit<Transaction, 'id'> = {
      type: txType,
      title: txTitle.trim(),
      amount: parsedAmount,
      category: txCategory,
      date: cleanDate,
      paymentMethod: txPaymentMethod,
      notes: txNotes.trim() || undefined,
      recurring: txRecurring || undefined,
      ignoreInBalance: txIgnoreInBalance || undefined,
      status: normalizedStatus,
      dueDate: normalizedDueDate,
      paidAt: normalizedStatus === 'paid' ? cleanDate : undefined,
      cardId:
        showCreditCardControls && txCardId
          ? txCardId
          : undefined,
      images: txImages.length > 0 ? txImages : undefined,
    };

    const built = buildInstallmentTransactions({
      baseTransaction,
      installmentsCount: showCreditCardControls ? txInstallments : 1,
      amountMode: txInstallmentAmountMode,
      inputAmount: parsedAmount,
      card: showCreditCardControls ? selectedCard : undefined,
    });

    if (editingPendingBank) {
      if (built.length > 0) {
        approvePendingBankNotification(editingPendingBank.id, built[0], 'edited');
      }
      if (built.length > 1) {
        addTransactionsBatch(built.slice(1));
      }
      onCreated?.('Lançamento bancário aprovado e registrado.', 'financas');
      onClose();
      return;
    }

    if (built.length === 1) {
      addTransaction(built[0]);
    } else if (built.length > 1) {
      addTransactionsBatch(built);
    }

    onCreated?.(
      txIgnoreInBalance
        ? 'Nota registrada em Movimentos (não somada nos gastos).'
        : built.length > 1
          ? `${built.length} parcelas lançadas em Finanças.`
          : txType === 'receita'
            ? 'Receita registrada em Finanças.'
            : 'Despesa registrada em Finanças.',
      'financas'
    );
    onClose();
  };

  const handleSubmitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedColor = draftColor === 'default' ? undefined : draftColor;
    const normalizedDate = draftScheduledDate || undefined;
    const feedbackTarget = normalizedDate ? 'agenda' : 'dashboard';

    if (draftMode === 'list') {
      const extra = draftItemInput.trim();
      const allLines = extra ? [...draftItems, extra] : draftItems;
      if (allLines.length === 0) return;
      hapticSuccess();
      addDraftNote({
        title: draftTitle.trim() || allLines[0].slice(0, 44) || 'Lista rápida',
        content: '',
        kind: 'list',
        checklistItems: allLines.map((text, idx) => ({
          id: `chk-${Date.now()}-${idx}`,
          text,
          completed: false,
        })),
        color: normalizedColor,
        scheduledDate: normalizedDate,
        isPinned: draftPinned,
      });
      onCreated?.(
        normalizedDate ? 'Lista salva e vinculada à Agenda.' : 'Lista salva nos Rascunhos.',
        feedbackTarget
      );
      onClose();
      return;
    }

    if (!draftTitle.trim() && !draftContent.trim()) return;
    hapticSuccess();
    const cleanContent = draftContent.trim();
    const cleanTitle = draftTitle.trim();
    addDraftNote({
      title: cleanTitle || cleanContent.split('\n')[0].slice(0, 44) || 'Rascunho',
      content: cleanContent || cleanTitle,
      kind: 'text',
      color: normalizedColor,
      scheduledDate: normalizedDate,
      isPinned: draftPinned,
    });
    onCreated?.(
      normalizedDate ? 'Rascunho salvo e vinculado à Agenda.' : 'Rascunho salvo no Início.',
      feedbackTarget
    );
    onClose();
  };

  const handleAskAi = async (promptOverride?: string) => {
    const query = (promptOverride !== undefined ? promptOverride : aiInput).trim();
    if (!query || isAiLoading) return;

    hapticSelection();
    if (promptOverride !== undefined) {
      setAiInput(promptOverride);
    }
    setAiError(null);
    setIsAiLoading(true);
    try {
      const response = await askAssistantWithGemini(query, {
        transactions,
        tasks,
        calendarEvents,
        customCategoryNames: customCategories.map((c) => c.name),
      });
      setAiReply(response.replyText);
      setAiAction(response.actionPayload);
      setAiSource(response.source);
      hapticSuccess();
    } catch (err) {
      hapticWarning();
      setAiError(
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Não foi possível consultar a IA agora.'
      );
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleToggleAiVoice = () => {
    setAiError(null);
    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      hapticWarning();
      setAiError('Reconhecimento de voz não suportado neste dispositivo.');
      return;
    }

    if (isAiListening && aiRecognitionRef.current) {
      aiRecognitionRef.current.stop();
      setIsAiListening(false);
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      setIsAiListening(false);
      if (spoken.trim()) {
        void handleAskAi(spoken.trim());
      }
    };
    recognition.onerror = () => setIsAiListening(false);
    recognition.onend = () => setIsAiListening(false);
    aiRecognitionRef.current = recognition;

    try {
      recognition.start();
      setIsAiListening(true);
    } catch {
      setIsAiListening(false);
    }
  };

  const handleConfirmAiAction = async () => {
    if (!aiAction || isAiSaving) return;
    setIsAiSaving(true);
    setAiError(null);
    try {
      hapticSuccess();
      if (aiAction.type === 'task' && aiAction.task) {
        addTask(aiAction.task);
        onCreated?.('Tarefa criada pela IA na Agenda.', 'agenda');
        onClose();
        return;
      }

      if (aiAction.type === 'transaction' && aiAction.transaction) {
        if (isFinanceLocked) {
          setAiError('Desbloqueie suas Finanças antes de confirmar um lançamento.');
          return;
        }
        addTransaction(aiAction.transaction);
        onCreated?.('Transação registrada pela IA em Finanças.', 'financas');
        onClose();
        return;
      }

      if (aiAction.type === 'event' && aiAction.event) {
        if (googleCalendarState.isConnectedAccount && googleCalendarState.hasLiveSession) {
          const res = await createGoogleEvent(aiAction.event, targetGoogleCalendarId);
          if (res.ok) {
            onCreated?.('Compromisso salvo no Google Agenda.', 'agenda');
            onClose();
            return;
          }
        }
        addLocalEvent(aiAction.event);
        onCreated?.('Compromisso salvo na Agenda Local.', 'agenda');
        onClose();
      }
    } finally {
      setIsAiSaving(false);
    }
  };

  const handleEditAiActionInForm = () => {
    if (!aiAction) return;
    hapticSelection();

    if (aiAction.type === 'task' && aiAction.task) {
      setTaskTitle(aiAction.task.title);
      setTaskDescription(aiAction.task.description || '');
      setTaskDate(aiAction.task.dueDate || formatLocalDateIso());
      setTaskTime(aiAction.task.dueTime || '');
      setTaskPriority(aiAction.task.priority || 'medium');
      setTaskCategory(aiAction.task.category || 'pessoal');
      setTaskSubtasks(aiAction.task.subtasks || []);
      setActiveTab('task');
      return;
    }

    if (aiAction.type === 'event' && aiAction.event) {
      const ev = aiAction.event;
      const dateStr = ev.date || ev.startDateTime.slice(0, 10) || formatLocalDateIso();
      setEventSummary(ev.summary);
      setEventDescription(ev.description || '');
      setEventLocation(ev.location || '');
      setEventAllDay(Boolean(ev.allDay));
      setEventDate(dateStr);
      if (!ev.allDay) {
        setEventStartTime(extractEventTime(ev.startDateTime, '09:00'));
        setEventEndTime(extractEventTime(ev.endDateTime, '10:00'));
      }
      setEventDestination(googleCalendarState.hasLiveSession ? 'google' : 'local');
      setActiveTab('event');
      return;
    }

    if (aiAction.type === 'transaction' && aiAction.transaction) {
      const tx = aiAction.transaction;
      setTxType(tx.type);
      setTxTitle(tx.title);
      setTxAmount(String(tx.amount));
      setTxCategory(tx.category);
      setTxDate(tx.date || formatLocalDateIso());
      setTxPaymentMethod(tx.paymentMethod || 'pix');
      setTxNotes(tx.notes || '');
      setActiveTab('transaction');
    }
  };

  const editingInstallmentLabel =
    editingTransaction?.installmentTotal && editingTransaction.installmentTotal > 1
      ? `Parcela ${editingTransaction.installmentNumber || 1} de ${editingTransaction.installmentTotal}${
          editingTransaction.totalPurchaseAmount
            ? ` · Compra total R$ ${editingTransaction.totalPurchaseAmount.toFixed(2).replace('.', ',')}`
            : ''
        }`
      : null;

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
          aria-labelledby="quick-create-modal-title"
          className="w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E6E8EE] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          {/* Fixed Header */}
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-3.5 border-b border-[#EEF0F4] dark:border-[#2A2D35] bg-white dark:bg-[#1A1C21]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#3A3E48] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-3">
              <h3
                id="quick-create-modal-title"
                className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#1A1B1E] dark:text-[#F4F5F7]"
              >
                {modalTitle}
              </h3>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onClose();
                }}
                aria-label="Fechar"
                className="pressable w-10 h-10 rounded-full text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F3F4F6] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isEditingEntity && (
              <div
                role="tablist"
                aria-label="Tipo de registro"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-3"
              >
                {visibleTabs.map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => {
                        hapticSelection();
                        setActiveTab(id);
                      }}
                      className={`pressable min-h-[38px] px-3.5 rounded-full text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215]'
                          : 'bg-[#F2F3F5] text-[#6B7280] hover:text-[#1A1B1E] dark:bg-[#24272E] dark:text-[#9CA3AF] dark:hover:text-[#F4F5F7]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Isolated Scrollable Form Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6">
            {activeTab === 'ai' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FAF2E4]/75 dark:bg-[#231D16] border border-[#EADBC3] dark:border-[#3D3225] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8A5A19] dark:text-[#E0A148]">
                    <Bot className="w-4 h-4 shrink-0" />
                    <span>Descreva o que deseja criar ou perguntar</span>
                  </div>
                  <p className="text-[11px] text-[#6B5B45] dark:text-[#C5B398] leading-relaxed">
                    Escreva ou fale em linguagem natural para lançar despesas, criar tarefas, agendar compromissos ou consultar seu resumo do mês.
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {[
                      'Gastei R$ 45 no almoço',
                      'Reunião amanhã às 15h',
                      'Lembrar de pagar internet',
                      'Resumo dos meus gastos',
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={isAiLoading}
                        onClick={() => void handleAskAi(chip)}
                        className="pressable px-2.5 py-1 rounded-full bg-white/90 dark:bg-[#1A1C21] border border-[#E6D6BC] dark:border-[#4A3B26] text-[11px] font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#1A1B1E] hover:text-white dark:hover:bg-[#F4F5F7] dark:hover:text-[#111215] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskAi();
                  }}
                  className="space-y-2.5"
                >
                  <textarea
                    rows={3}
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleAskAi();
                      }
                    }}
                    placeholder={
                      isAiListening
                        ? 'Ouvindo sua voz...'
                        : 'Ex: Paguei 89 reais de farmácia no Pix hoje...'
                    }
                    className="lifeedy-field min-h-[84px] resize-none"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleToggleAiVoice}
                      className={`pressable min-h-[42px] px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isAiListening
                          ? 'bg-rose-600 border-rose-700 text-white animate-pulse'
                          : 'bg-[#F2F3F5] dark:bg-[#24272E] border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7]'
                      }`}
                    >
                      {isAiListening ? (
                        <>
                          <MicOff className="w-4 h-4" />
                          <span>Parar</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span>Falar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="submit"
                      disabled={!aiInput.trim() || isAiLoading}
                      className="pressable min-h-[42px] px-5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] disabled:opacity-45 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isAiLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Analisando...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {aiError && (
                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/50 rounded-2xl px-3.5 py-2.5">
                    {aiError}
                  </p>
                )}

                {aiReply && (
                  <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-sm text-[#1A1B1E] dark:text-[#F4F5F7] leading-relaxed whitespace-pre-wrap">
                        {aiReply}
                      </p>
                      {aiSource === 'offline' && (
                        <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E5E7EB] dark:bg-[#24272E] text-[#5F6368] dark:text-[#9CA3AF]">
                          Offline
                        </span>
                      )}
                    </div>

                    {aiAction && (
                      <div className="rounded-xl bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] p-3 space-y-3">
                        <div className="space-y-1">
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#8A5A19] dark:text-[#E0A148]">
                            {aiAction.type === 'transaction'
                              ? aiAction.transaction?.type === 'receita'
                                ? 'Receita sugerida'
                                : 'Despesa sugerida'
                              : aiAction.type === 'event'
                                ? 'Compromisso sugerido'
                                : 'Tarefa sugerida'}
                          </span>
                          {aiAction.type === 'transaction' && aiAction.transaction && (
                            <div className="text-xs text-[#1A1B1E] dark:text-[#F4F5F7] space-y-0.5">
                              <p className="font-semibold">{aiAction.transaction.title}</p>
                              <p className="font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF]">
                                R$ {aiAction.transaction.amount.toFixed(2).replace('.', ',')} ·{' '}
                                {getFinanceCategoryLabel(aiAction.transaction.category, customCategories)} ·{' '}
                                {aiAction.transaction.date}
                              </p>
                            </div>
                          )}
                          {aiAction.type === 'event' && aiAction.event && (
                            <div className="text-xs text-[#1A1B1E] dark:text-[#F4F5F7] space-y-0.5">
                              <p className="font-semibold">{aiAction.event.summary}</p>
                              <p className="font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF]">
                                {aiAction.event.date || aiAction.event.startDateTime.slice(0, 10)}
                                {!aiAction.event.allDay
                                  ? ` · ${extractEventTime(aiAction.event.startDateTime)}`
                                  : ' · Dia todo'}
                                {googleCalendarState.hasLiveSession ? ' · Google Agenda' : ''}
                              </p>
                            </div>
                          )}
                          {aiAction.type === 'task' && aiAction.task && (
                            <div className="text-xs text-[#1A1B1E] dark:text-[#F4F5F7] space-y-0.5">
                              <p className="font-semibold">{aiAction.task.title}</p>
                              <p className="font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF]">
                                {aiAction.task.dueDate}
                                {aiAction.task.dueTime ? ` · ${aiAction.task.dueTime}` : ''}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isAiSaving}
                            onClick={() => void handleConfirmAiAction()}
                            className="pressable min-h-[40px] px-4 rounded-full bg-[#246A49] hover:bg-[#1D563B] dark:bg-[#4AA878] dark:hover:bg-[#3C9166] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isAiSaving ? 'Salvando...' : 'Confirmar e salvar'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleEditAiActionInForm}
                            className="pressable min-h-[40px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar detalhes / fotos</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'task' && (
              <form onSubmit={handleSubmitTask} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Título da tarefa *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="O que precisa ser feito?"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="lifeedy-field"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Data *
                    </label>
                    <input
                      type="date"
                      required
                      value={taskDate}
                      onChange={(e) => setTaskDate(e.target.value)}
                      className="lifeedy-field font-mono tabular-nums text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Horário (opcional)
                    </label>
                    <input
                      type="time"
                      value={taskTime}
                      onChange={(e) => setTaskTime(e.target.value)}
                      className="lifeedy-field font-mono tabular-nums text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Prioridade
                    </label>
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as TaskItem['priority'])}
                      className="lifeedy-field"
                    >
                      <option value="low">Baixa</option>
                      <option value="medium">Média</option>
                      <option value="high">Alta</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Categoria
                    </label>
                    <select
                      value={taskCategory}
                      onChange={(e) => setTaskCategory(e.target.value as TaskItem['category'])}
                      className="lifeedy-field"
                    >
                      <option value="pessoal">Pessoal</option>
                      <option value="trabalho">Trabalho</option>
                      <option value="saude">Saúde</option>
                      <option value="estudos">Estudos</option>
                      <option value="financas">Finanças</option>
                      <option value="outros">Outros</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Anotações (opcional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detalhes ou lembretes"
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    className="lifeedy-field min-h-[68px] resize-none"
                  />
                </div>

                {/* Etapas / Subtarefas */}
                <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#111215] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                      Etapas (Subtarefas)
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                      {taskSubtasks.length} {taskSubtasks.length === 1 ? 'etapa' : 'etapas'}
                    </span>
                  </div>

                  {taskSubtasks.length > 0 && (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {taskSubtasks.map((sub, idx) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#F7F8FA] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] text-xs"
                        >
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sub.completed}
                              onChange={() =>
                                setTaskSubtasks((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, completed: !s.completed } : s
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] cursor-pointer shrink-0"
                            />
                            <span
                              className={`truncate ${
                                sub.completed
                                  ? 'line-through text-[#9CA3AF]'
                                  : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                              }`}
                            >
                              {sub.title}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setTaskSubtasks((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remover etapa"
                            className="text-[#9CA3AF] hover:text-[#B93842] cursor-pointer shrink-0 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newSubtaskText}
                      onChange={(e) => setNewSubtaskText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newSubtaskText.trim()) {
                          e.preventDefault();
                          handleAddSubtaskDraft();
                        }
                      }}
                      placeholder="Adicionar etapa (Enter)"
                      className="lifeedy-field flex-1 min-w-0 min-h-0 h-9 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddSubtaskDraft}
                      aria-label="Adicionar etapa"
                      className="pressable w-9 h-9 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <EntityMediaPicker
                  images={taskImages}
                  onChange={setTaskImages}
                  onPreview={(img) => setPreviewImage(img)}
                  label="Fotos da tarefa (opcional)"
                  compact
                />

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] px-4 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E6E8EE] dark:bg-[#24272E] dark:hover:bg-[#2E323B] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="pressable min-h-[44px] px-5 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2A2D34] dark:bg-[#F4F5F7] dark:text-[#111215] cursor-pointer"
                  >
                    {editingTask ? 'Salvar Alterações' : 'Salvar Tarefa'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'event' && (
              <form onSubmit={(e) => void handleSubmitEvent(e)} className="space-y-3.5">
                {!editingEvent ? (
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                      Salvar em
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setEventDestination('local');
                          setGoogleEventError(null);
                        }}
                        className={`min-h-[40px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                          eventDestination === 'local'
                            ? 'bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215]'
                            : 'bg-[#F2F3F5] text-[#6B7280] dark:bg-[#24272E] dark:text-[#9CA3AF]'
                        }`}
                      >
                        Agenda Local
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setEventDestination('google');
                          setGoogleEventError(null);
                        }}
                        className={`min-h-[40px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                          eventDestination === 'google'
                            ? 'bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215]'
                            : 'bg-[#F2F3F5] text-[#6B7280] dark:bg-[#24272E] dark:text-[#9CA3AF]'
                        }`}
                      >
                        Google Agenda
                      </button>
                    </div>

                    {eventDestination === 'google' && (
                      googleCalendarState.hasLiveSession ? (
                        writableGoogleCalendars.length > 0 && (
                          <select
                            value={targetGoogleCalendarId}
                            onChange={(e) => setTargetGoogleCalendarId(e.target.value)}
                            aria-label="Calendário do Google Agenda"
                            className="lifeedy-field min-h-0 h-10 text-xs"
                          >
                            {writableGoogleCalendars.map((cal) => (
                              <option key={cal.id} value={cal.id}>
                                {cal.summary}
                                {cal.primary ? ' (Principal)' : ''}
                              </option>
                            ))}
                          </select>
                        )
                      ) : (
                        <div className="p-3 rounded-2xl bg-[#FAF2E4] dark:bg-[#251F17] border border-[#E6D6BC] dark:border-[#3D3324] flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#5C4930] dark:text-[#E5D3B3]">
                            Conecte sua conta Google para enviar ao Google Agenda.
                          </span>
                          <button
                            type="button"
                            onClick={() => void signInWithGoogleAccount()}
                            className="shrink-0 min-h-[34px] px-3 rounded-full bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215] font-semibold text-[11px] cursor-pointer"
                          >
                            Conectar
                          </button>
                        </div>
                      )
                    )}
                  </div>
                ) : editingEvent.source === 'google' ? (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-[#F3F4F6] dark:bg-[#24272E] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#1A1B1E] dark:text-[#F4F5F7] font-semibold truncate">
                      Google Agenda · {editingEvent.calendarSummary || 'Principal'}
                    </span>
                    {!googleCalendarState.hasLiveSession && (
                      <button
                        type="button"
                        onClick={() => void signInWithGoogleAccount()}
                        className="shrink-0 min-h-[32px] px-3 rounded-full bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215] font-semibold text-[11px] cursor-pointer"
                      >
                        Reconectar
                      </button>
                    )}
                  </div>
                ) : null}

                {googleEventError && (
                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/50 rounded-2xl px-3 py-2">
                    {googleEventError}
                  </p>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Título do compromisso *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Consulta médica, Reunião..."
                    value={eventSummary}
                    onChange={(e) => setEventSummary(e.target.value)}
                    className="lifeedy-field"
                  />
                </div>

                <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eventAllDay}
                    onChange={(e) => setEventAllDay(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] cursor-pointer"
                  />
                  <span>Evento de dia inteiro</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className={eventAllDay ? 'sm:col-span-3' : 'sm:col-span-1'}>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Data *
                    </label>
                    <input
                      type="date"
                      required
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="lifeedy-field font-mono tabular-nums text-xs"
                    />
                  </div>
                  {!eventAllDay && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                          Início *
                        </label>
                        <input
                          type="time"
                          required
                          value={eventStartTime}
                          onChange={(e) => setEventStartTime(e.target.value)}
                          className="lifeedy-field font-mono tabular-nums text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                          Fim *
                        </label>
                        <input
                          type="time"
                          required
                          value={eventEndTime}
                          onChange={(e) => setEventEndTime(e.target.value)}
                          className="lifeedy-field font-mono tabular-nums text-xs"
                        />
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Local ou link (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Endereço ou chamada de vídeo"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    className="lifeedy-field"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Descrição (opcional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detalhes do compromisso"
                    value={eventDescription}
                    onChange={(e) => setEventDescription(e.target.value)}
                    className="lifeedy-field min-h-[64px] resize-none"
                  />
                </div>

                <EntityMediaPicker
                  images={eventImages}
                  onChange={setEventImages}
                  onPreview={(img) => setPreviewImage(img)}
                  label="Fotos do compromisso (opcional)"
                  compact
                />

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] px-4 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E6E8EE] dark:bg-[#24272E] dark:hover:bg-[#2E323B] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingGoogleEvent}
                    className="pressable min-h-[44px] px-5 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2A2D34] dark:bg-[#F4F5F7] dark:text-[#111215] disabled:opacity-55 cursor-pointer"
                  >
                    {isSavingGoogleEvent
                      ? 'Salvando...'
                      : editingEvent
                        ? 'Salvar Alterações'
                        : eventDestination === 'google'
                          ? 'Salvar no Google Agenda'
                          : 'Salvar Compromisso'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'transaction' &&
              (isFinanceLocked ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                      Finanças protegidas por biometria
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] max-w-xs mx-auto">
                      Desbloqueie suas finanças para registrar ou editar lançamentos.
                    </p>
                  </div>
                  {onUnlockFinance && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        onClose();
                        onUnlockFinance();
                      }}
                      className="pressable min-h-[44px] px-5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer"
                    >
                      Desbloquear em Finanças
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitTransaction} className="space-y-3.5">
                  {editingInstallmentLabel && (
                    <div className="px-3.5 py-2 rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] text-xs font-semibold text-[#8C5E22] dark:text-[#E2C8A0]">
                      {editingInstallmentLabel}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2F3F5] dark:bg-[#24272E] rounded-full">
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setTxType('despesa');
                      }}
                      className={`py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                        txType === 'despesa'
                          ? 'bg-[#B93842] text-white shadow-xs'
                          : 'text-[#6B7280] dark:text-[#9CA3AF]'
                      }`}
                    >
                      Despesa (Saída)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setTxType('receita');
                        setTxStatus('paid');
                      }}
                      className={`py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                        txType === 'receita'
                          ? 'bg-[#246A49] text-white shadow-xs'
                          : 'text-[#6B7280] dark:text-[#9CA3AF]'
                      }`}
                    >
                      Receita (Entrada)
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Descrição da Transação *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Mercado, Aluguel, Freelance..."
                      value={txTitle}
                      onChange={(e) => setTxTitle(e.target.value)}
                      className="lifeedy-field"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                        {showCreditCardControls && isCreatingTx && txInstallments > 1
                          ? txInstallmentAmountMode === 'total'
                            ? 'Valor Total (R$) *'
                            : 'Valor da Parcela (R$) *'
                          : 'Valor (R$) *'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        placeholder="0,00"
                        value={txAmount}
                        onChange={(e) => setTxAmount(e.target.value)}
                        className="lifeedy-field font-mono tabular-nums font-semibold"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                        {showCreditCardControls && isCreatingTx ? 'Data da compra' : 'Data'}
                      </label>
                      <input
                        type="date"
                        required
                        value={txDate}
                        onChange={(e) => setTxDate(e.target.value)}
                        className="lifeedy-field font-mono tabular-nums text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                          Categoria
                        </label>
                        {onOpenCustomCategories && (
                          <button
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              onClose();
                              onOpenCustomCategories();
                            }}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline cursor-pointer"
                          >
                            <Tag className="w-3 h-3" />
                            <span>+ Criar</span>
                          </button>
                        )}
                      </div>
                      <select
                        value={txCategory}
                        onChange={(e) => setTxCategory(e.target.value as FinanceCategory)}
                        className="lifeedy-field"
                      >
                        {categoryOptionsWithSelected.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                        Método de Pagamento
                      </label>
                      <select
                        value={txPaymentMethod}
                        onChange={(e) => {
                          const nextPm = e.target.value as Transaction['paymentMethod'];
                          setTxPaymentMethod(nextPm);
                          if (nextPm === 'cartao_credito' && txType === 'despesa' && isCreatingTx) {
                            setTxStatus('pending');
                          }
                        }}
                        className="lifeedy-field"
                      >
                        <option value="pix">Pix</option>
                        {(enabledModules.creditCards || txPaymentMethod === 'cartao_credito') && (
                          <option value="cartao_credito">Cartão de Crédito</option>
                        )}
                        <option value="cartao_debito">Cartão de Débito</option>
                        <option value="dinheiro">Dinheiro</option>
                        <option value="transferencia">Transferência</option>
                      </select>
                    </div>
                  </div>

                  {/* Credit Card & Installments */}
                  {showCreditCardControls && (
                    <div className="rounded-2xl border border-[#E9D9BE] dark:border-[#4A3B26] bg-[#FAF2E4]/70 dark:bg-[#231D16] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#8C5E22] dark:text-[#E2C8A0]">
                          <CreditCard className="w-4 h-4 shrink-0" />
                          <span>Cartão e Parcelamento</span>
                        </div>
                        {onOpenCreditCards && (
                          <button
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              onClose();
                              onOpenCreditCards();
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C5E22] dark:text-[#E2C8A0] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>
                              {creditCards.length === 0 ? 'Cadastrar cartão' : 'Gerenciar cartões'}
                            </span>
                          </button>
                        )}
                      </div>

                      <div
                        className={`grid gap-2.5 ${
                          isCreatingTx ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                        }`}
                      >
                        <div className="min-w-0">
                          <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                            Cartão usado
                          </label>
                          <select
                            value={txCardId}
                            onChange={(e) => setTxCardId(e.target.value)}
                            className="lifeedy-field min-h-0 h-10 text-xs"
                          >
                            <option value="">Sem cartão vinculado</option>
                            {creditCards.map((card) => (
                              <option key={card.id} value={card.id}>
                                {card.name} (fecha {card.closingDay} · vence {card.dueDay})
                              </option>
                            ))}
                          </select>
                        </div>

                        {isCreatingTx && (
                          <div className="min-w-0">
                            <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                              Parcelas
                            </label>
                            <select
                              value={txInstallments}
                              onChange={(e) => setTxInstallments(Number(e.target.value) || 1)}
                              className="lifeedy-field min-h-0 h-10 text-xs font-mono tabular-nums"
                            >
                              <option value={1}>À vista (1x)</option>
                              {Array.from({ length: 23 }, (_, idx) => idx + 2).map((n) => (
                                <option key={n} value={n}>
                                  {n}x parcelas
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {isCreatingTx && txInstallments > 1 && (
                        <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                          <div className="inline-flex rounded-full bg-white dark:bg-[#1A1C21] p-0.5 border border-[#E5E7EB] dark:border-[#2A2D35] text-[11px]">
                            <button
                              type="button"
                              onClick={() => setTxInstallmentAmountMode('total')}
                              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                                txInstallmentAmountMode === 'total'
                                  ? 'bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215]'
                                  : 'text-[#6B7280] dark:text-[#9CA3AF]'
                              }`}
                            >
                              Informar Total
                            </button>
                            <button
                              type="button"
                              onClick={() => setTxInstallmentAmountMode('installment')}
                              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                                txInstallmentAmountMode === 'installment'
                                  ? 'bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215]'
                                  : 'text-[#6B7280] dark:text-[#9CA3AF]'
                              }`}
                            >
                              Valor da Parcela
                            </button>
                          </div>

                          {installmentPreview && (
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-[#8C5E22] dark:text-[#E2C8A0]">
                              {txInstallments}x de R$ {installmentPreview.perParcel.toFixed(2).replace('.', ',')}
                              {installmentPreview.firstInvoiceLabel
                                ? ` · 1ª fatura ${installmentPreview.firstInvoiceLabel}`
                                : ''}
                            </span>
                          )}
                        </div>
                      )}

                      {isCreatingTx && txInstallments === 1 && installmentPreview?.firstInvoiceLabel && (
                        <p className="text-[11px] font-mono tabular-nums text-[#8C5E22] dark:text-[#E2C8A0]">
                          Entra na fatura de {installmentPreview.firstInvoiceLabel}
                        </p>
                      )}
                    </div>
                  )}

                  <EntityMediaPicker
                    images={txImages}
                    onChange={setTxImages}
                    onPreview={(img) => setPreviewImage(img)}
                    label="Fotos / comprovantes (opcional)"
                    compact
                  />

                  {/* Progressive Disclosure: Mais opções */}
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setShowTxAdvanced((prev) => !prev);
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#111215] flex items-center justify-between text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] cursor-pointer"
                  >
                    <span>
                      Mais opções
                      {(txStatus === 'pending' || txRecurring || txIgnoreInBalance || txNotes) &&
                        !showTxAdvanced &&
                        ' · preenchido'}
                    </span>
                    {showTxAdvanced ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {showTxAdvanced && (
                    <div className="space-y-3 pt-1">
                      {enabledModules.payables && txType === 'despesa' && (
                        <div className="rounded-xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#111215] p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                              Situação do pagamento
                            </span>
                            <div className="inline-flex rounded-full bg-[#F2F3F5] dark:bg-[#24272E] p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setTxStatus('paid')}
                                className={`px-3 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                                  txStatus === 'paid'
                                    ? 'bg-[#246A49] text-white shadow-xs'
                                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                                }`}
                              >
                                Pago
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTxStatus('pending');
                                  if (!txDueDate) setTxDueDate(txDate);
                                }}
                                className={`px-3 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                                  txStatus === 'pending'
                                    ? 'bg-[#B46914] text-white shadow-xs'
                                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                                }`}
                              >
                                A pagar
                              </button>
                            </div>
                          </div>

                          {(txStatus === 'pending' || Boolean(txDueDate)) && (
                            <div>
                              <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                                Data de vencimento
                              </label>
                              <input
                                type="date"
                                value={txDueDate || txDate}
                                onChange={(e) => setTxDueDate(e.target.value)}
                                className="lifeedy-field min-h-0 h-10 font-mono tabular-nums text-xs"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 min-h-[36px]">
                        <input
                          type="checkbox"
                          id="txRecurringCheckbox"
                          checked={txRecurring}
                          onChange={(e) => setTxRecurring(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="txRecurringCheckbox"
                          className="text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer"
                        >
                          Lembrar todo mês no Resumo (despesa/entrada fixa)
                        </label>
                      </div>

                      <div className="rounded-xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#111215] p-3 flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          id="txIgnoreInBalanceCheckbox"
                          checked={txIgnoreInBalance}
                          onChange={(e) => setTxIgnoreInBalance(e.target.checked)}
                          className="w-4 h-4 mt-0.5 rounded accent-[#B46914] cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="txIgnoreInBalanceCheckbox"
                          className="cursor-pointer space-y-0.5 min-w-0"
                        >
                          <span className="block text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                            Apenas guardar nota (não somar nos gastos do mês)
                          </span>
                          <span className="block text-[11px] text-[#6B7280] dark:text-[#9CA3AF] leading-relaxed">
                            Salva em Movimentos para histórico e controle, sem contar nos gastos ou entradas do período.
                          </span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                          Notas / Observações
                        </label>
                        <input
                          type="text"
                          placeholder="Observações (opcional)"
                          value={txNotes}
                          onChange={(e) => setTxNotes(e.target.value)}
                          className="lifeedy-field"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
                    {onOpenQrScanner &&
                    enabledModules.receiptAndStatementImport &&
                    isCreatingTx &&
                    !editingPendingBank ? (
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          onClose();
                          onOpenQrScanner();
                        }}
                        className="pressable min-h-[40px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#E05A47] dark:text-[#F08070]" />
                        <span>Ler QR Nota</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="pressable min-h-[44px] px-4 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E6E8EE] dark:bg-[#24272E] dark:hover:bg-[#2E323B] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="pressable min-h-[44px] px-5 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2A2D34] dark:bg-[#F4F5F7] dark:text-[#111215] cursor-pointer"
                      >
                        {editingPendingBank
                          ? 'Confirmar e Lançar'
                          : editingTransaction
                            ? 'Salvar Alterações'
                            : showCreditCardControls && txInstallments > 1
                              ? `Lançar ${txInstallments}x Parcelas`
                              : 'Salvar Transação'}
                      </button>
                    </div>
                  </div>
                </form>
              ))}

            {activeTab === 'draft' && (
              <form onSubmit={handleSubmitDraft} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2F3F5] dark:bg-[#24272E] rounded-full">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setDraftMode('text');
                    }}
                    className={`py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      draftMode === 'text'
                        ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] shadow-2xs'
                        : 'text-[#6B7280] dark:text-[#9CA3AF]'
                    }`}
                  >
                    Nota de texto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setDraftMode('list');
                    }}
                    className={`py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      draftMode === 'list'
                        ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] shadow-2xs'
                        : 'text-[#6B7280] dark:text-[#9CA3AF]'
                    }`}
                  >
                    Lista rápida
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                    Título (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder={
                      draftMode === 'list' ? 'Ex: Compras do mercado' : 'Título do rascunho'
                    }
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="lifeedy-field"
                  />
                </div>

                {draftMode === 'text' ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-1">
                      Conteúdo *
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Anote uma ideia, lembrete ou texto rápido..."
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      className="lifeedy-field min-h-[88px] resize-none"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                      Itens da lista
                    </label>
                    {draftItems.length > 0 && (
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {draftItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] text-xs text-[#1A1B1E] dark:text-[#F4F5F7]"
                          >
                            <span className="truncate">{item}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remover item"
                              className="text-[#9CA3AF] hover:text-[#B93842] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draftItemInput}
                        onChange={(e) => setDraftItemInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftItemInput.trim()) {
                            e.preventDefault();
                            setDraftItems((prev) => [...prev, draftItemInput.trim()]);
                            setDraftItemInput('');
                          }
                        }}
                        placeholder="Item (Enter para adicionar)"
                        className="lifeedy-field flex-1 min-w-0 min-h-0 h-10 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!draftItemInput.trim()) return;
                          setDraftItems((prev) => [...prev, draftItemInput.trim()]);
                          setDraftItemInput('');
                        }}
                        aria-label="Adicionar item"
                        className="pressable w-10 h-10 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Vínculo opcional com dia da Agenda + Cor sutil */}
                <div className="space-y-2.5 pt-2 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                      Dia na Agenda (opcional)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const today = formatLocalDateIso();
                          hapticSelection();
                          setDraftScheduledDate((prev) => (prev === today ? '' : today));
                        }}
                        className={`min-h-[32px] px-3 rounded-full text-[11px] font-semibold border cursor-pointer ${
                          draftScheduledDate === formatLocalDateIso()
                            ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                            : 'border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#9CA3AF]'
                        }`}
                      >
                        Hoje
                      </button>
                      <input
                        type="date"
                        value={draftScheduledDate}
                        onChange={(e) => setDraftScheduledDate(e.target.value)}
                        aria-label="Data vinculada na Agenda"
                        className="h-8 px-2 rounded-xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-white dark:bg-[#111215] text-[11px] font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]"
                      />
                      {draftScheduledDate && (
                        <button
                          type="button"
                          onClick={() => setDraftScheduledDate('')}
                          aria-label="Remover data vinculada"
                          className="w-7 h-7 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                      Cor do card
                    </span>
                    <div className="flex items-center gap-1.5" role="group" aria-label="Cor do rascunho">
                      {DRAFT_COLOR_OPTIONS.map((opt) => {
                        const selected = draftColor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.label}
                            aria-label={`Cor ${opt.label}`}
                            aria-pressed={selected}
                            onClick={() => {
                              hapticSelection();
                              setDraftColor(opt.id);
                            }}
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-transform ${
                              opt.swatchClass
                            } ${
                              selected
                                ? 'ring-2 ring-[#1A1B1E] dark:ring-[#F4F5F7] ring-offset-1 ring-offset-white dark:ring-offset-[#1A1C21] scale-105'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3 text-[#1A1B1E] dark:text-[#F4F5F7]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftPinned}
                    onChange={(e) => setDraftPinned(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] cursor-pointer"
                  />
                  <span>Fixar no topo dos Rascunhos</span>
                </label>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] px-4 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] hover:bg-[#E6E8EE] dark:bg-[#24272E] dark:hover:bg-[#2E323B] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={
                      draftMode === 'list'
                        ? draftItems.length === 0 && !draftItemInput.trim()
                        : !draftTitle.trim() && !draftContent.trim()
                    }
                    className="pressable min-h-[44px] px-5 rounded-full text-xs font-semibold text-white bg-[#1A1B1E] hover:bg-[#2A2D34] dark:bg-[#F4F5F7] dark:text-[#111215] disabled:opacity-40 cursor-pointer"
                  >
                    Salvar Rascunho
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      <ImageLightboxModal
        image={previewImage}
        onClose={() => setPreviewImage(null)}
      />
    </ModalPortal>
  );
};
