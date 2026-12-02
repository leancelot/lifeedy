import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  CreditCard,
  Lock,
  Plus,
  QrCode,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  DraftColorId,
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
import { ModalPortal } from './ModalPortal';

export type QuickCreateTab = 'task' | 'event' | 'transaction' | 'draft';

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
  const { enabledModules } = useWorkspace();
  const { addTask, updateTask, addLocalEvent, updateLocalEvent, addDraftNote } = usePlanner();
  const {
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

  const visibleTabs = TABS.filter(
    (tab) => tab.id !== 'draft' || enabledModules.dashboardDrafts
  );
  const resolvedInitialTab: QuickCreateTab =
    requestedTab === 'draft' && !enabledModules.dashboardDrafts ? 'task' : requestedTab;

  const [activeTab, setActiveTab] = useState<QuickCreateTab>(resolvedInitialTab);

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

    const nextTab: QuickCreateTab = request?.editingTask
      ? 'task'
      : request?.editingEvent || request?.eventPrefill
        ? 'event'
        : request?.editingTransaction || request?.editingPendingBank || request?.pastedBankPrefill
          ? 'transaction'
          : (request?.tab || initialTab) === 'draft' && !enabledModules.dashboardDrafts
            ? 'task'
            : request?.tab || initialTab;

    setActiveTab(nextTab);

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
    } else {
      setTaskTitle('');
      setTaskDescription('');
      setTaskDate(seedDate);
      setTaskTime('');
      setTaskPriority('medium');
      setTaskCategory('pessoal');
      setTaskSubtasks([]);
    }
    setNewSubtaskText('');

    // Event init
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
    } else if (request?.eventPrefill) {
      setEventSummary(request.eventPrefill.summary || '');
      setEventDescription(request.eventPrefill.description || '');
      setEventLocation('');
      setEventAllDay(false);
      setEventDate(request.eventPrefill.date || seedDate);
      setEventStartTime('09:00');
      setEventEndTime('10:00');
    } else {
      setEventSummary('');
      setEventDescription('');
      setEventLocation('');
      setEventAllDay(false);
      setEventDate(seedDate);
      setEventStartTime('09:00');
      setEventEndTime('10:00');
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
  }, [isOpen, request, initialTab, initialTxType, enabledModules.dashboardDrafts, creditCards]);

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
      });
      onCreated?.('Tarefa adicionada à Agenda.', 'agenda');
    }
    onClose();
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventSummary.trim() || !eventDate) return;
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
      updateLocalEvent(editingEvent.id, payload);
      onCreated?.('Compromisso atualizado na Agenda.', 'agenda');
    } else {
      addLocalEvent(payload);
      onCreated?.('Compromisso salvo na Agenda.', 'agenda');
    }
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
          className="w-full sm:max-w-lg max-h-[90dvh] bg-[#FAF7F2] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
        >
          {/* Fixed Editorial Header */}
          <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-6 pb-3 border-b border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#191513]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between gap-3">
              <h3
                id="quick-create-modal-title"
                className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6]"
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
                className="pressable w-10 h-10 rounded-full text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isEditingEntity && (
              <div
                role="tablist"
                aria-label="Tipo de registro"
                className={`grid border-b border-[#E5DEC9]/80 dark:border-[#2C2522] mt-2 -mx-5 sm:-mx-7 px-5 sm:px-7 ${
                  visibleTabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                }`}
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
                      className={`pressable min-h-[42px] px-1 border-b-2 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                        active
                          ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#A9442E] dark:text-[#E07A5F]'
                          : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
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
            {activeTab === 'task' && (
              <form onSubmit={handleSubmitTask} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                  <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                <div className="rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#13100E] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                      Etapas (Subtarefas)
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F]">
                      {taskSubtasks.length} {taskSubtasks.length === 1 ? 'etapa' : 'etapas'}
                    </span>
                  </div>

                  {taskSubtasks.length > 0 && (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {taskSubtasks.map((sub, idx) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-[#191513] border border-[#E5DEC9]/70 dark:border-[#2C2522] text-xs"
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
                              className="w-3.5 h-3.5 rounded accent-[#A9442E] cursor-pointer shrink-0"
                            />
                            <span
                              className={`truncate ${
                                sub.completed
                                  ? 'line-through text-[#8D827A]'
                                  : 'text-[#1D1816] dark:text-[#F5EFE6]'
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
                            className="text-[#8D827A] hover:text-[#B93842] cursor-pointer shrink-0 p-1"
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
                      className="pressable w-9 h-9 rounded-xl bg-[#EFE9DF] dark:bg-[#241E1B] text-[#1D1816] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5DEC9] dark:border-[#2C2522]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] cursor-pointer"
                  >
                    {editingTask ? 'Salvar Alterações' : 'Salvar Tarefa'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'event' && (
              <form onSubmit={handleSubmitEvent} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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

                <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eventAllDay}
                    onChange={(e) => setEventAllDay(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#A9442E] cursor-pointer"
                  />
                  <span>Evento de dia inteiro</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className={eventAllDay ? 'sm:col-span-3' : 'sm:col-span-1'}>
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                        <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                        <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                  <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                  <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5DEC9] dark:border-[#2C2522]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] cursor-pointer"
                  >
                    {editingEvent ? 'Salvar Alterações' : 'Salvar Compromisso'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'transaction' &&
              (isFinanceLocked ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#1D1816] dark:text-[#F5EFE6]">
                      Finanças protegidas por biometria
                    </p>
                    <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] max-w-xs mx-auto">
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
                      className="pressable min-h-[44px] px-5 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold cursor-pointer"
                    >
                      Desbloquear em Finanças
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitTransaction} className="space-y-3.5">
                  {editingInstallmentLabel && (
                    <div className="px-3 py-2 rounded-xl bg-[#F4E6DF] dark:bg-[#2B1F1B] border border-[#E5CBBF] dark:border-[#4A3229] text-xs font-semibold text-[#A9442E] dark:text-[#E07A5F]">
                      {editingInstallmentLabel}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 p-1 bg-[#EFE9DF] dark:bg-[#241E1B] rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setTxType('despesa');
                      }}
                      className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        txType === 'despesa'
                          ? 'bg-[#B93842] text-white shadow-xs'
                          : 'text-[#5C534E] dark:text-[#AFA69F]'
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
                      className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        txType === 'receita'
                          ? 'bg-[#246A49] text-white shadow-xs'
                          : 'text-[#5C534E] dark:text-[#AFA69F]'
                      }`}
                    >
                      Receita (Entrada)
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                      <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                      <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                        <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F]">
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
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:underline cursor-pointer"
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
                      <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <div className="rounded-2xl border border-[#E5CBBF] dark:border-[#4A3229] bg-[#F4E6DF]/55 dark:bg-[#2B1F1B]/60 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#A9442E] dark:text-[#E07A5F]">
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
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:underline cursor-pointer"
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
                          <label className="block text-[11px] font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                            <label className="block text-[11px] font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                          <div className="inline-flex rounded-lg bg-[#FFFFFF] dark:bg-[#191513] p-0.5 border border-[#E5DEC9] dark:border-[#2C2522] text-[11px]">
                            <button
                              type="button"
                              onClick={() => setTxInstallmentAmountMode('total')}
                              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                txInstallmentAmountMode === 'total'
                                  ? 'bg-[#A9442E] text-white dark:bg-[#E07A5F] dark:text-[#13100E]'
                                  : 'text-[#5C534E] dark:text-[#AFA69F]'
                              }`}
                            >
                              Informar Total
                            </button>
                            <button
                              type="button"
                              onClick={() => setTxInstallmentAmountMode('installment')}
                              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                txInstallmentAmountMode === 'installment'
                                  ? 'bg-[#A9442E] text-white dark:bg-[#E07A5F] dark:text-[#13100E]'
                                  : 'text-[#5C534E] dark:text-[#AFA69F]'
                              }`}
                            >
                              Valor da Parcela
                            </button>
                          </div>

                          {installmentPreview && (
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-[#A9442E] dark:text-[#E07A5F]">
                              {txInstallments}x de R$ {installmentPreview.perParcel.toFixed(2).replace('.', ',')}
                              {installmentPreview.firstInvoiceLabel
                                ? ` · 1ª fatura ${installmentPreview.firstInvoiceLabel}`
                                : ''}
                            </span>
                          )}
                        </div>
                      )}

                      {isCreatingTx && txInstallments === 1 && installmentPreview?.firstInvoiceLabel && (
                        <p className="text-[11px] font-mono tabular-nums text-[#A9442E] dark:text-[#E07A5F]">
                          Entra na fatura de {installmentPreview.firstInvoiceLabel}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Progressive Disclosure: Mais opções */}
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setShowTxAdvanced((prev) => !prev);
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#13100E] flex items-center justify-between text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] cursor-pointer"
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
                        <div className="rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#13100E] p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                              Situação do pagamento
                            </span>
                            <div className="inline-flex rounded-lg bg-[#EFE9DF] dark:bg-[#241E1B] p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setTxStatus('paid')}
                                className={`px-3 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                  txStatus === 'paid'
                                    ? 'bg-[#246A49] text-white shadow-xs'
                                    : 'text-[#5C534E] dark:text-[#AFA69F]'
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
                                className={`px-3 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                  txStatus === 'pending'
                                    ? 'bg-[#B46914] text-white shadow-xs'
                                    : 'text-[#5C534E] dark:text-[#AFA69F]'
                                }`}
                              >
                                A pagar
                              </button>
                            </div>
                          </div>

                          {(txStatus === 'pending' || Boolean(txDueDate)) && (
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                          className="w-4 h-4 rounded accent-[#A9442E] cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="txRecurringCheckbox"
                          className="text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer"
                        >
                          Lembrar todo mês no Resumo (despesa/entrada fixa)
                        </label>
                      </div>

                      <div className="rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#13100E] p-3 flex items-start gap-2.5">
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
                          <span className="block text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                            Apenas guardar nota (não somar nos gastos do mês)
                          </span>
                          <span className="block text-[11px] text-[#5C534E] dark:text-[#AFA69F] leading-relaxed">
                            Salva em Movimentos para histórico e controle, sem contar nos gastos ou entradas do período.
                          </span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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

                  <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DEC9] dark:border-[#2C2522]">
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
                        className="pressable min-h-[40px] px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#A9442E] dark:text-[#E07A5F]" />
                        <span>Ler QR Nota</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] cursor-pointer"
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
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#EFE9DF] dark:bg-[#241E1B] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setDraftMode('text');
                    }}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      draftMode === 'text'
                        ? 'bg-[#FFFFFF] dark:bg-[#191513] text-[#1D1816] dark:text-[#F5EFE6] shadow-2xs'
                        : 'text-[#5C534E] dark:text-[#AFA69F]'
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
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      draftMode === 'list'
                        ? 'bg-[#FFFFFF] dark:bg-[#191513] text-[#1D1816] dark:text-[#F5EFE6] shadow-2xs'
                        : 'text-[#5C534E] dark:text-[#AFA69F]'
                    }`}
                  >
                    Lista rápida
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] mb-1">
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
                    <label className="block text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F]">
                      Itens da lista
                    </label>
                    {draftItems.length > 0 && (
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {draftItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] dark:bg-[#13100E] border border-[#E5DEC9]/70 dark:border-[#2C2522] text-xs text-[#1D1816] dark:text-[#F5EFE6]"
                          >
                            <span className="truncate">{item}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remover item"
                              className="text-[#8D827A] hover:text-[#B93842] cursor-pointer"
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
                        className="pressable w-10 h-10 rounded-xl bg-[#EFE9DF] dark:bg-[#241E1B] text-[#1D1816] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Vínculo opcional com dia da Agenda + Cor sutil */}
                <div className="space-y-2.5 pt-2 border-t border-[#E5DEC9]/80 dark:border-[#2C2522]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F]">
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
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          draftScheduledDate === formatLocalDateIso()
                            ? 'bg-[#A9442E] dark:bg-[#E07A5F] border-[#A9442E] dark:border-[#E07A5F] text-white dark:text-[#13100E]'
                            : 'border-[#E5DEC9] dark:border-[#2C2522] text-[#5C534E] dark:text-[#AFA69F]'
                        }`}
                      >
                        Hoje
                      </button>
                      <input
                        type="date"
                        value={draftScheduledDate}
                        onChange={(e) => setDraftScheduledDate(e.target.value)}
                        aria-label="Data vinculada na Agenda"
                        className="h-8 px-2 rounded-lg border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#13100E] text-[11px] font-mono tabular-nums text-[#1D1816] dark:text-[#F5EFE6]"
                      />
                      {draftScheduledDate && (
                        <button
                          type="button"
                          onClick={() => setDraftScheduledDate('')}
                          aria-label="Remover data vinculada"
                          className="w-7 h-7 rounded-lg text-[#8D827A] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F]">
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
                                ? 'ring-2 ring-[#A9442E] dark:ring-[#E07A5F] ring-offset-1 ring-offset-[#FAF7F2] dark:ring-offset-[#191513] scale-105'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3 text-[#1D1816] dark:text-[#F5EFE6]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftPinned}
                    onChange={(e) => setDraftPinned(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#B46914] cursor-pointer"
                  />
                  <span>Fixar no topo dos Rascunhos</span>
                </label>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5DEC9] dark:border-[#2C2522]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] bg-[#EFE9DF] hover:bg-[#E5DEC9] dark:bg-[#241E1B] dark:hover:bg-[#2C2522] cursor-pointer"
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
                    className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] disabled:opacity-40 cursor-pointer"
                  >
                    Salvar Rascunho
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
