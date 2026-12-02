import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  MoreHorizontal,
  Plus,
  QrCode,
  SlidersHorizontal,
  Tag,
} from 'lucide-react';
import { useFinance, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { parseBankNotificationText } from '../../services/bankNotificationParser';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  FinanceCategory,
  FinancialGoal,
  Transaction,
  TransactionType,
} from '../../types';
import { evaluateMonthlyBudgetAlerts } from '../../utils/budgetAlertsUtils';
import { formatLocalDateIso } from '../../utils/dateUtils';
import {
  computeMonthlyCardInvoices,
  computeMonthlyComparisonSeries,
  computeMonthlyPayablesSummary,
  getEffectiveTransactionStatus,
  MonthlyCardInvoice,
} from '../../utils/financeCardAndPayablesUtils';
import { getFinanceCategoryLabel } from '../../utils/financeCategoryUtils';
import { exportMonthlyFinanceCsv } from '../../utils/financeCsvExport';
import {
  computeMonthlyRecurringSummary,
  getRecurringMonthDismissStorageKey,
  PendingRecurringExpense,
} from '../../utils/financeForecastUtils';
import {
  computePeriodSpendingAnalytics,
  shiftPeriodReferenceDate,
  SpendingPeriodMode,
} from '../../utils/financeSpendingAnalytics';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import type { QuickCreateRequest } from '../Common/QuickCreateModal';
import {
  CardInvoiceDetailModal,
  CreditCardManagerModal,
  CustomCategoryModal,
  DeleteInstallmentScopeModal,
} from './CreditCardModals';
import {
  FinanceAddToGoalModal,
  FinanceBudgetModal,
  FinanceGoalModal,
} from './FinanceModals';
import { FinanceMovementsTab } from './FinanceMovementsTab';
import { FinanceOverviewTab } from './FinanceOverviewTab';
import { FinancePasteBankModal } from './FinancePasteBankModal';
import { StatementImportModal } from './StatementImportModal';

const ReceiptScannerModal = lazyWithRetry(
  () => import('./ReceiptScannerModal').then((m) => ({ default: m.ReceiptScannerModal })),
  'receipt-scanner-modal'
);

const BankCaptureConfigModal = lazyWithRetry(
  () => import('./BankCaptureConfigModal').then((m) => ({ default: m.BankCaptureConfigModal })),
  'bank-capture-config-modal'
);

const DISMISSED_RECURRING_STORAGE_KEY = 'vidaorganizada_dismissed_recurring_v1';

const getLocalTodayStr = (): string => formatLocalDateIso();

type FinanceSubTab = 'visao_geral' | 'movimentos';

const PAYMENT_METHOD_LABELS: Record<NonNullable<Transaction['paymentMethod']>, string> = {
  pix: 'Pix',
  cartao_credito: 'Cartão de Crédito',
  cartao_debito: 'Cartão de Débito',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
};

interface FinanceViewProps {
  quickOpenAction?:
    | 'scan-receipt'
    | 'scan-qr'
    | 'bank-sources'
    | 'payables'
    | 'invoices'
    | 'credit-cards'
    | 'custom-categories'
    | null;
  onConsumeQuickOpen?: () => void;
  initialReceiptFile?: File | null;
  onConsumeInitialReceiptFile?: () => void;
  reviewPendingBankId?: string | null;
  onConsumeReviewPendingBankId?: () => void;
  onOpenQuickCreate?: (req: QuickCreateRequest) => void;
  onRelockFinance?: () => void;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  quickOpenAction,
  onConsumeQuickOpen,
  initialReceiptFile,
  onConsumeInitialReceiptFile,
  reviewPendingBankId,
  onConsumeReviewPendingBankId,
  onOpenQuickCreate,
  onRelockFinance,
}) => {
  const { enabledModules } = useWorkspace();
  const {
    transactions,
    addTransaction,
    addTransactionsBatch,
    toggleTransactionStatus,
    payCardInvoice,
    deleteTransaction,
    deleteInstallmentGroup,
    creditCards,
    addCreditCard,
    updateCreditCard,
    deleteCreditCard,
    customCategories,
    addCustomCategory,
    updateCustomCategory,
    deleteCustomCategory,
    financialGoals,
    updateGoal,
    addGoal,
    deleteGoal,
    budgetLimits,
    updateBudgetLimit,
    hideValues,
    toggleHideValues,
    formatMoney,
    financeLockEnabled,
    pendingBankNotifications,
    bankListenerSupported,
    bankListenerPermission,
    refreshBankListenerPermission,
    openBankListenerSettings,
    enqueueParsedBankText,
    approvePendingBankNotification,
    approveAllPendingBankNotifications,
    dismissPendingBankNotification,
    clearPendingBankNotifications,
    bankCaptureSettings,
    scheduledValueMessages,
  } = useFinance();

  const [activeSubTab, setActiveSubTab] = useState<FinanceSubTab>('visao_geral');
  const [periodMode, setPeriodMode] = useState<SpendingPeriodMode>('monthly');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [filterType, setFilterType] = useState<
    'all' | 'receita' | 'despesa' | 'pendentes' | 'registro'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState<FinanceCategory | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerInitialMode, setScannerInitialMode] = useState<'upload' | 'qr'>('upload');
  const [isPasteBankModalOpen, setIsPasteBankModalOpen] = useState(false);
  const [isCaptureConfigOpen, setIsCaptureConfigOpen] = useState(false);
  const [captureConfigInitialTab, setCaptureConfigInitialTab] = useState<
    'sources' | 'manual_apps' | 'scheduled'
  >('sources');
  const [isCardManagerOpen, setIsCardManagerOpen] = useState(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [isStatementImportOpen, setIsStatementImportOpen] = useState(false);
  const [activeInvoiceDetail, setActiveInvoiceDetail] = useState<MonthlyCardInvoice | null>(null);
  const [deletingInstallmentTx, setDeletingInstallmentTx] = useState<Transaction | null>(null);

  // Paste Bank Alert / SMS state
  const [pasteBankText, setPasteBankText] = useState('');
  const [pasteBankName, setPasteBankName] = useState('');
  const [includeScheduledInPaste, setIncludeScheduledInPaste] = useState(true);
  const [pasteError, setPasteError] = useState<string | null>(null);

  // New / Edit Goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDate, setGoalDate] = useState('');

  // Add amount to existing goal modal
  const [addingToGoal, setAddingToGoal] = useState<{ id: string; title: string } | null>(null);
  const [addGoalAmount, setAddGoalAmount] = useState('');
  const [addGoalRecordTx, setAddGoalRecordTx] = useState(true);

  // Budget drafts when editing limits
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const [showRecurringDetails, setShowRecurringDetails] = useState<boolean>(false);
  const [dismissedRecurringByMonth, setDismissedRecurringByMonth] = useState<
    Record<string, string[]>
  >(() => {
    try {
      const saved = localStorage.getItem(DISMISSED_RECURRING_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);
  const moreActionsRef = useRef<HTMLDivElement>(null);

  useBackHandler(isMoreActionsOpen, () => {
    setIsMoreActionsOpen(false);
    return true;
  });

  useEffect(() => {
    if (!isMoreActionsOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (moreActionsRef.current && !moreActionsRef.current.contains(ev.target as Node)) {
        setIsMoreActionsOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsMoreActionsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isMoreActionsOpen]);

  useBackHandler(isPasteBankModalOpen, () => {
    setIsPasteBankModalOpen(false);
    return true;
  });

  useBackHandler(isBudgetModalOpen, () => {
    setIsBudgetModalOpen(false);
    return true;
  });

  useBackHandler(isGoalModalOpen, () => {
    setIsGoalModalOpen(false);
    return true;
  });

  useBackHandler(Boolean(addingToGoal), () => {
    setAddingToGoal(null);
    return true;
  });

  useBackHandler(isCardManagerOpen, () => {
    setIsCardManagerOpen(false);
    return true;
  });

  useBackHandler(isCategoryManagerOpen, () => {
    setIsCategoryManagerOpen(false);
    return true;
  });

  useBackHandler(isStatementImportOpen, () => {
    setIsStatementImportOpen(false);
    return true;
  });

  useBackHandler(Boolean(activeInvoiceDetail), () => {
    setActiveInvoiceDetail(null);
    return true;
  });

  useBackHandler(Boolean(deletingInstallmentTx), () => {
    setDeletingInstallmentTx(null);
    return true;
  });

  useEffect(() => {
    if (!enabledModules.payables && filterType === 'pendentes') {
      setFilterType('all');
    }
  }, [enabledModules.payables, filterType]);

  useEffect(() => {
    if (!quickOpenAction) return;
    if (quickOpenAction === 'scan-receipt' && enabledModules.receiptAndStatementImport) {
      setScannerInitialMode('upload');
      setIsScannerOpen(true);
    } else if (quickOpenAction === 'scan-qr' && enabledModules.receiptAndStatementImport) {
      setScannerInitialMode('qr');
      setIsScannerOpen(true);
    } else if (quickOpenAction === 'bank-sources' && enabledModules.bankAutoCapture) {
      setActiveSubTab('movimentos');
      setCaptureConfigInitialTab('sources');
      setIsCaptureConfigOpen(true);
    } else if (quickOpenAction === 'payables' && enabledModules.payables) {
      setCategoryFilter(null);
      setFilterType('pendentes');
      setActiveSubTab('movimentos');
    } else if (quickOpenAction === 'invoices' && enabledModules.creditCards) {
      setActiveSubTab('visao_geral');
      window.requestAnimationFrame(() => {
        document.getElementById('finance-invoices-section')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    } else if (quickOpenAction === 'credit-cards' && enabledModules.creditCards) {
      setIsCardManagerOpen(true);
    } else if (quickOpenAction === 'custom-categories') {
      setIsCategoryManagerOpen(true);
    }
    onConsumeQuickOpen?.();
  }, [
    quickOpenAction,
    onConsumeQuickOpen,
    enabledModules.receiptAndStatementImport,
    enabledModules.bankAutoCapture,
    enabledModules.payables,
    enabledModules.creditCards,
  ]);

  useEffect(() => {
    if (initialReceiptFile) {
      setScannerInitialMode('upload');
      setIsScannerOpen(true);
    }
  }, [initialReceiptFile]);

  useEffect(() => {
    if (!reviewPendingBankId) return;
    const target = pendingBankNotifications.find((item) => item.id === reviewPendingBankId);
    if (target) {
      setActiveSubTab('movimentos');
      onOpenQuickCreate?.({ tab: 'transaction', editingPendingBank: target });
      onConsumeReviewPendingBankId?.();
      return;
    }

    const fallbackTimer = window.setTimeout(() => {
      setActiveSubTab('movimentos');
      onConsumeReviewPendingBankId?.();
    }, 1200);
    return () => window.clearTimeout(fallbackTimer);
  }, [
    reviewPendingBankId,
    pendingBankNotifications,
    onOpenQuickCreate,
    onConsumeReviewPendingBankId,
  ]);

  const prevPeriod = () => {
    hapticSelection();
    setCurrentDate((prev) => shiftPeriodReferenceDate(prev, periodMode, -1));
  };

  const nextPeriod = () => {
    hapticSelection();
    setCurrentDate((prev) => shiftPeriodReferenceDate(prev, periodMode, 1));
  };

  const currentMonthIndex = currentDate.getMonth();
  const currentYear = currentDate.getFullYear();

  const monthlyTransactions = useMemo(
    () =>
      transactions.filter((tx) => {
        const txDateObj = new Date(tx.date + 'T00:00:00');
        return (
          txDateObj.getMonth() === currentMonthIndex && txDateObj.getFullYear() === currentYear
        );
      }),
    [transactions, currentMonthIndex, currentYear]
  );

  const effectiveMonthlyTransactions = useMemo(
    () => monthlyTransactions.filter((tx) => !tx.ignoreInBalance),
    [monthlyTransactions]
  );

  const expenseList = effectiveMonthlyTransactions.filter((tx) => tx.type === 'despesa');
  const totalExpense = expenseList.reduce((sum, tx) => sum + tx.amount, 0);

  const recurringMonthKey = getRecurringMonthDismissStorageKey(currentYear, currentMonthIndex);
  const recurringSummary = useMemo(
    () =>
      computeMonthlyRecurringSummary(
        transactions,
        currentYear,
        currentMonthIndex,
        dismissedRecurringByMonth[recurringMonthKey] || []
      ),
    [transactions, currentYear, currentMonthIndex, dismissedRecurringByMonth, recurringMonthKey]
  );

  const todayStr = getLocalTodayStr();

  const spendingAnalytics = useMemo(
    () =>
      computePeriodSpendingAnalytics({
        transactions,
        referenceDate: currentDate,
        mode: periodMode,
        customCategories,
        pendingRecurringTotal: recurringSummary.pendingTotal,
        todayStr,
      }),
    [
      transactions,
      currentDate,
      periodMode,
      customCategories,
      recurringSummary.pendingTotal,
      todayStr,
    ]
  );

  const periodTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) =>
          tx.date >= spendingAnalytics.bounds.startDate &&
          tx.date <= spendingAnalytics.bounds.endDate
      ),
    [transactions, spendingAnalytics.bounds.startDate, spendingAnalytics.bounds.endDate]
  );

  const recordOnlyCount = useMemo(
    () => periodTransactions.filter((tx) => Boolean(tx.ignoreInBalance)).length,
    [periodTransactions]
  );

  const launchSingleRecurring = (item: PendingRecurringExpense) => {
    hapticSuccess();
    addTransaction({
      type: 'despesa',
      title: item.title,
      amount: item.amount,
      category: item.category,
      date: item.suggestedDate,
      paymentMethod: item.paymentMethod || 'pix',
      notes: item.notes,
      recurring: true,
    });
  };

  const launchAllPendingRecurring = () => {
    if (recurringSummary.pendingRecurring.length === 0) return;
    hapticSuccess();
    recurringSummary.pendingRecurring.forEach((item) => {
      addTransaction({
        type: 'despesa',
        title: item.title,
        amount: item.amount,
        category: item.category,
        date: item.suggestedDate,
        paymentMethod: item.paymentMethod || 'pix',
        notes: item.notes,
        recurring: true,
      });
    });
  };

  const dismissRecurringForMonth = (key: string) => {
    hapticSelection();
    setDismissedRecurringByMonth((prev) => {
      const currentList = prev[recurringMonthKey] || [];
      if (currentList.includes(key)) return prev;
      const next = { ...prev, [recurringMonthKey]: [...currentList, key] };
      try {
        localStorage.setItem(DISMISSED_RECURRING_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const payablesSummary = useMemo(
    () => computeMonthlyPayablesSummary(transactions, currentYear, currentMonthIndex, todayStr),
    [transactions, currentYear, currentMonthIndex, todayStr]
  );

  const cardInvoices = useMemo(
    () =>
      computeMonthlyCardInvoices(
        transactions,
        creditCards,
        currentYear,
        currentMonthIndex,
        todayStr
      ),
    [transactions, creditCards, currentYear, currentMonthIndex, todayStr]
  );

  const comparisonSummary = useMemo(
    () =>
      computeMonthlyComparisonSeries(transactions, currentYear, currentMonthIndex, 6, {
        annualYear: periodMode === 'annual' ? currentYear : undefined,
        customCategories,
      }),
    [transactions, currentYear, currentMonthIndex, periodMode, customCategories]
  );

  const visibleTransactions = useMemo(
    () =>
      periodTransactions.filter((tx) => {
        if (filterType === 'registro') {
          if (!tx.ignoreInBalance) return false;
        } else if (filterType === 'pendentes') {
          if (
            tx.type !== 'despesa' ||
            tx.ignoreInBalance ||
            getEffectiveTransactionStatus(tx) !== 'pending'
          ) {
            return false;
          }
        } else if (filterType !== 'all' && tx.type !== filterType) {
          return false;
        }
        if (categoryFilter && tx.category !== categoryFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const match =
            tx.title.toLowerCase().includes(q) ||
            (tx.notes && tx.notes.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      }),
    [periodTransactions, filterType, categoryFilter, searchQuery]
  );

  const categoryExpenses: Record<string, number> = {};
  expenseList.forEach((tx) => {
    categoryExpenses[tx.category] = (categoryExpenses[tx.category] || 0) + tx.amount;
  });

  const getCategoryLabel = (cat: FinanceCategory) =>
    getFinanceCategoryLabel(cat, customCategories);

  const budgetCategoriesList = useMemo<FinanceCategory[]>(() => {
    const base: FinanceCategory[] = [
      'moradia',
      'alimentacao',
      'transporte',
      'saude',
      'educacao',
      'lazer',
      'outros',
    ];
    const customExpense = customCategories
      .filter((c) => c.type !== 'receita')
      .map((c) => c.id as FinanceCategory);
    return [...base, ...customExpense];
  }, [customCategories]);

  const cardNameById = useMemo(
    () => new Map(creditCards.map((c) => [c.id, c.name])),
    [creditCards]
  );

  const livePastePreview = useMemo(() => {
    if (!pasteBankText.trim()) return null;
    return parseBankNotificationText({
      rawText: pasteBankText,
      bankName: pasteBankName.trim() || undefined,
      source: 'manual',
      allowAmbiguous: true,
      includeScheduledMessages: includeScheduledInPaste,
    });
  }, [pasteBankText, pasteBankName, includeScheduledInPaste]);

  const monthlyBudgetAlerts = useMemo(
    () => evaluateMonthlyBudgetAlerts(transactions, budgetLimits, currentDate),
    [transactions, budgetLimits, currentDate]
  );

  const exportToCSV = async () => {
    if (monthlyTransactions.length === 0) {
      setCsvFeedback('Nenhuma transação registrada neste mês para exportar.');
      setTimeout(() => setCsvFeedback(null), 3500);
      return;
    }

    try {
      const delivery = await exportMonthlyFinanceCsv({
        transactions: monthlyTransactions,
        year: currentYear,
        monthIndex: currentMonthIndex,
        customCategories,
      });
      setCsvFeedback(
        delivery === 'download'
          ? 'Extrato CSV baixado com sucesso.'
          : 'Extrato CSV pronto para compartilhamento.'
      );
      setTimeout(() => setCsvFeedback(null), 3500);
    } catch {
      setCsvFeedback('Não foi possível exportar o extrato CSV agora.');
      setTimeout(() => setCsvFeedback(null), 3500);
    }
  };

  const openNewTransaction = (
    presetType: TransactionType = 'despesa',
    initialCategory?: FinanceCategory
  ) => {
    hapticImpactLight();
    onOpenQuickCreate?.({
      tab: 'transaction',
      initialTxType: presetType,
      initialTxCategory: initialCategory,
    });
  };

  const openEditTransaction = (tx: Transaction) => {
    hapticSelection();
    onOpenQuickCreate?.({
      tab: 'transaction',
      editingTransaction: tx,
    });
  };

  const handleRepeatTransactionToday = (tx: Transaction) => {
    hapticSuccess();
    addTransaction({
      type: tx.type,
      title: tx.title,
      amount: tx.amount,
      category: tx.category,
      date: getLocalTodayStr(),
      paymentMethod: tx.paymentMethod,
      notes: tx.notes,
      recurring: tx.recurring,
      ignoreInBalance: tx.ignoreInBalance,
      cardId: tx.cardId,
      status: tx.type === 'despesa' ? getEffectiveTransactionStatus(tx) : 'paid',
    });
  };

  const handleEnqueuePastedText = (e: React.FormEvent) => {
    e.preventDefault();
    setPasteError(null);
    const created = enqueueParsedBankText(pasteBankText, pasteBankName.trim() || undefined, {
      includeScheduledMessages: includeScheduledInPaste,
    });
    if (!created) {
      setPasteError('Não foi possível identificar um valor monetário neste texto.');
      return;
    }
    setPasteBankText('');
    setPasteBankName('');
    setIsPasteBankModalOpen(false);
    setActiveSubTab('movimentos');
  };

  const handleEditFromPastedText = () => {
    if (!livePastePreview) {
      setPasteError('Não foi possível identificar um valor monetário neste texto.');
      return;
    }
    const prefill = {
      type: livePastePreview.type,
      title: livePastePreview.title,
      amount: livePastePreview.amount,
      category: livePastePreview.category,
      date: livePastePreview.date,
      paymentMethod: livePastePreview.paymentMethod || 'pix',
      bankName: livePastePreview.bankName,
      isScheduled: livePastePreview.isScheduled,
    };
    setPasteBankText('');
    setPasteBankName('');
    setPasteError(null);
    setIsPasteBankModalOpen(false);
    onOpenQuickCreate?.({ tab: 'transaction', pastedBankPrefill: prefill });
  };

  const openNewGoalModal = () => {
    setEditingGoalId(null);
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('');
    setGoalDate('');
    setIsGoalModalOpen(true);
  };

  const openEditGoalModal = (goal: FinancialGoal) => {
    hapticSelection();
    setEditingGoalId(goal.id);
    setGoalTitle(goal.title);
    setGoalTarget(String(goal.targetAmount));
    setGoalCurrent(String(goal.currentAmount));
    setGoalDate(goal.targetDate || '');
    setIsGoalModalOpen(true);
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = parseFloat(goalTarget.replace(',', '.'));
    const currentNum = goalCurrent.trim() ? parseFloat(goalCurrent.replace(',', '.')) : 0;
    if (!goalTitle.trim() || isNaN(targetNum) || targetNum <= 0) return;

    if (editingGoalId) {
      updateGoal(editingGoalId, {
        title: goalTitle.trim(),
        targetAmount: targetNum,
        currentAmount: isNaN(currentNum) ? 0 : currentNum,
        targetDate: goalDate,
      });
    } else {
      addGoal({
        title: goalTitle.trim(),
        targetAmount: targetNum,
        currentAmount: isNaN(currentNum) ? 0 : currentNum,
        targetDate: goalDate,
        category: 'investimentos',
        color: '#A9442E',
      });
    }

    setEditingGoalId(null);
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('');
    setGoalDate('');
    setIsGoalModalOpen(false);
  };

  const openBudgetModal = () => {
    const drafts: Record<string, string> = {};
    budgetCategoriesList.forEach((cat) => {
      const existing = budgetLimits.find((b) => b.category === cat);
      drafts[cat] = existing && existing.monthlyLimit > 0 ? String(existing.monthlyLimit) : '';
    });
    setBudgetDrafts(drafts);
    setIsBudgetModalOpen(true);
  };

  const handleSaveBudgets = (e: React.FormEvent) => {
    e.preventDefault();
    budgetCategoriesList.forEach((cat) => {
      const raw = (budgetDrafts[cat] || '').trim();
      if (!raw) {
        updateBudgetLimit(cat, 0);
      } else {
        const val = parseFloat(raw.replace(',', '.'));
        if (!isNaN(val)) {
          updateBudgetLimit(cat, val);
        }
      }
    });
    setIsBudgetModalOpen(false);
  };

  const handleAddAmountToGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingToGoal) return;
    const num = parseFloat(addGoalAmount.replace(',', '.'));
    const targetGoal = financialGoals.find((g) => g.id === addingToGoal.id);
    if (!targetGoal || isNaN(num) || num <= 0) return;
    updateGoal(targetGoal.id, { currentAmount: targetGoal.currentAmount + num });
    if (addGoalRecordTx) {
      addTransaction({
        type: 'despesa',
        title: `Aporte: ${targetGoal.title}`,
        amount: num,
        category: 'investimentos',
        date: getLocalTodayStr(),
        paymentMethod: 'pix',
        notes: 'Aporte rápido na meta',
      });
    }
    hapticSuccess();
    setAddingToGoal(null);
    setAddGoalAmount('');
  };

  return (
    <div className="space-y-5 pb-16">
      {/* Month Bar + Actions + 2 Editorial Sub-tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center h-10 bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-xl p-0.5">
              <button
                type="button"
                onClick={prevPeriod}
                title="Período anterior"
                aria-label="Período anterior"
                className="pressable w-9 h-9 flex items-center justify-center rounded-lg text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-display px-2.5 text-sm sm:text-base font-semibold text-[#1D1816] dark:text-[#F5EFE6] whitespace-nowrap">
                {spendingAnalytics.bounds.label}
              </span>
              <button
                type="button"
                onClick={nextPeriod}
                title="Próximo período"
                aria-label="Próximo período"
                className="pressable w-9 h-9 flex items-center justify-center rounded-lg text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div
              role="group"
              aria-label="Janela de tempo de Finanças"
              className="inline-flex items-center h-10 p-1 rounded-xl bg-[#EFE9DF]/80 dark:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522]"
            >
              {(
                [
                  { id: 'monthly', label: 'Mensal' },
                  { id: 'semiannual', label: '6 meses' },
                  { id: 'annual', label: 'Anual' },
                ] as const
              ).map((opt) => {
                const active = periodMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setPeriodMode(opt.id);
                    }}
                    aria-pressed={active}
                    className={`px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#FFFFFF] dark:bg-[#191513] text-[#1D1816] dark:text-[#F5EFE6] shadow-xs'
                        : 'text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={toggleHideValues}
              title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              aria-pressed={hideValues}
              className={`pressable w-10 h-10 flex items-center justify-center rounded-xl border cursor-pointer shrink-0 transition-colors ${
                hideValues
                  ? 'bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] border-[#E5CBBF] dark:border-[#4A3229]'
                  : 'bg-[#FFFFFF] dark:bg-[#191513] text-[#5C534E] dark:text-[#AFA69F] border-[#E5DEC9] dark:border-[#2C2522] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B]'
              }`}
            >
              {hideValues ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {enabledModules.receiptAndStatementImport && (
              <button
                type="button"
                onClick={() => {
                  hapticImpactLight();
                  setScannerInitialMode('upload');
                  setIsScannerOpen(true);
                }}
                title="Ler Nota Fiscal (QR Code SEFAZ ou Foto)"
                className="pressable h-10 px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] text-[#1D1816] dark:text-[#F5EFE6] hover:border-[#A9442E]/50 dark:hover:border-[#E07A5F]/50 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <QrCode className="w-3.5 h-3.5 text-[#A9442E] dark:text-[#E07A5F] shrink-0" />
                <span>Ler Nota / QR</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openNewTransaction('despesa')}
              className="pressable h-10 px-3.5 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Nova</span>
            </button>

            <div ref={moreActionsRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setIsMoreActionsOpen((prev) => !prev);
                }}
                title="Mais ações"
                aria-label="Mais ações"
                aria-expanded={isMoreActionsOpen}
                aria-haspopup="menu"
                className="pressable w-10 h-10 rounded-xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isMoreActionsOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl shadow-xl p-1.5 z-30 space-y-0.5 animate-sheet-up"
                >
                  {enabledModules.receiptAndStatementImport && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMoreActionsOpen(false);
                        setIsStatementImportOpen(true);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F] shrink-0" />
                      <span>Importar extrato (OFX/CSV)</span>
                    </button>
                  )}

                  {enabledModules.creditCards && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMoreActionsOpen(false);
                        setIsCardManagerOpen(true);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center gap-2.5 cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 text-[#5C534E] dark:text-[#AFA69F] shrink-0" />
                      <span>Cartões de crédito</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      setIsCategoryManagerOpen(true);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Tag className="w-4 h-4 text-[#5C534E] dark:text-[#AFA69F] shrink-0" />
                    <span>Categorias próprias</span>
                  </button>

                  {enabledModules.budgetsAndGoals && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMoreActionsOpen(false);
                        openBudgetModal();
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center gap-2.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-[#5C534E] dark:text-[#AFA69F] shrink-0" />
                      <span>Limites de orçamento</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      void exportToCSV();
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#5C534E] dark:text-[#AFA69F] shrink-0" />
                    <span>Exportar CSV do mês</span>
                  </button>

                  {financeLockEnabled && onRelockFinance && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMoreActionsOpen(false);
                        hapticImpactLight();
                        onRelockFinance();
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Lock className="w-4 h-4 text-[#5C534E] dark:text-[#AFA69F] shrink-0" />
                      <span>Bloquear Finanças</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2 Sub-Tabs Enxutas: Visão Geral | Movimentos */}
        <div
          role="tablist"
          aria-label="Seções de Finanças"
          className="flex items-center gap-5 border-b border-[#E5DEC9] dark:border-[#2C2522] overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'visao_geral'}
            onClick={() => {
              hapticSelection();
              setActiveSubTab('visao_geral');
            }}
            className={`relative min-h-[42px] px-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center transition-colors border-b-2 -mb-px ${
              activeSubTab === 'visao_geral'
                ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#1D1816] dark:text-[#F5EFE6]'
                : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
            }`}
          >
            Visão Geral
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'movimentos'}
            onClick={() => {
              hapticSelection();
              setActiveSubTab('movimentos');
            }}
            className={`relative min-h-[42px] px-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 transition-colors border-b-2 -mb-px ${
              activeSubTab === 'movimentos'
                ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#1D1816] dark:text-[#F5EFE6]'
                : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6]'
            }`}
          >
            <span>Movimentos</span>
            {enabledModules.bankAutoCapture && pendingBankNotifications.length > 0 && (
              <span className="inline-flex items-center justify-center px-1.5 min-w-[18px] h-[18px] rounded-md bg-[#A9442E] dark:bg-[#E07A5F] text-white dark:text-[#13100E] text-[10px] font-bold tabular-nums">
                {pendingBankNotifications.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {csvFeedback && (
        <div className="px-3.5 py-2 rounded-xl bg-[#F8EFE2] dark:bg-[#241E15] border border-[#E7D3B3] dark:border-[#4A3B26] text-xs font-medium text-[#7D470B] dark:text-[#E0A148]">
          {csvFeedback}
        </div>
      )}

      {activeSubTab === 'visao_geral' && (
        <FinanceOverviewTab
          enabledModules={enabledModules}
          periodMode={periodMode}
          analytics={spendingAnalytics}
          monthlyBudgetAlerts={monthlyBudgetAlerts}
          totalExpense={totalExpense}
          payablesSummary={payablesSummary}
          cardInvoices={cardInvoices}
          creditCards={creditCards}
          recurringPending={recurringSummary.pendingRecurring}
          recurringPendingTotal={recurringSummary.pendingTotal}
          showRecurringDetails={showRecurringDetails}
          setShowRecurringDetails={setShowRecurringDetails}
          comparisonSummary={comparisonSummary}
          categoryExpenses={categoryExpenses}
          customCategories={customCategories}
          budgetLimits={budgetLimits}
          financialGoals={financialGoals}
          formatMoney={formatMoney}
          getCategoryLabel={getCategoryLabel}
          onSelectFilterAndOpenMovements={(filter, category = null) => {
            setCategoryFilter(category);
            setFilterType(filter);
            setActiveSubTab('movimentos');
          }}
          onNewTransaction={openNewTransaction}
          onEditTransaction={openEditTransaction}
          onOpenBudgetModal={openBudgetModal}
          onOpenCardManager={() => setIsCardManagerOpen(true)}
          onSelectInvoice={(inv) => setActiveInvoiceDetail(inv)}
          onPayCardInvoice={payCardInvoice}
          onLaunchSingleRecurring={launchSingleRecurring}
          onLaunchAllPendingRecurring={launchAllPendingRecurring}
          onDismissRecurringForMonth={dismissRecurringForMonth}
          onSelectMonth={(year, monthIdx) => {
            setCurrentDate(new Date(year, monthIdx, 1));
            if (periodMode === 'annual') {
              setPeriodMode('monthly');
            }
          }}
          onOpenNewGoal={openNewGoalModal}
          onOpenEditGoal={openEditGoalModal}
          onDeleteGoal={deleteGoal}
          onQuickUpdateGoalAmount={(id, nextAmount) =>
            updateGoal(id, { currentAmount: nextAmount })
          }
          onOpenAddToGoal={(goal) => {
            setAddingToGoal(goal);
            setAddGoalAmount('');
          }}
        />
      )}

      {activeSubTab === 'movimentos' && (
        <FinanceMovementsTab
          enabledModules={enabledModules}
          periodMode={periodMode}
          periodLabel={spendingAnalytics.bounds.label}
          onResetToMonthly={() => setPeriodMode('monthly')}
          todayStr={todayStr}
          bankListenerSupported={bankListenerSupported}
          bankListenerPermission={bankListenerPermission}
          pendingBankNotifications={pendingBankNotifications}
          scheduledValueMessages={scheduledValueMessages}
          monthlyTransactionsCount={periodTransactions.length}
          visibleTransactions={visibleTransactions}
          recordOnlyCount={recordOnlyCount}
          payablesSummary={payablesSummary}
          filterType={filterType}
          setFilterType={setFilterType}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          cardNameById={cardNameById}
          paymentMethodLabels={PAYMENT_METHOD_LABELS}
          formatMoney={formatMoney}
          getCategoryLabel={getCategoryLabel}
          onOpenBankListenerSettings={() => openBankListenerSettings()}
          onRefreshBankListenerPermission={() => refreshBankListenerPermission()}
          onOpenBankCaptureConfig={() => {
            setCaptureConfigInitialTab('sources');
            setIsCaptureConfigOpen(true);
          }}
          onApproveAllPendingBank={approveAllPendingBankNotifications}
          onClearPendingBank={clearPendingBankNotifications}
          onApprovePendingBank={approvePendingBankNotification}
          onEditPendingBank={(item) => {
            hapticSelection();
            onOpenQuickCreate?.({ tab: 'transaction', editingPendingBank: item });
          }}
          onDismissPendingBank={dismissPendingBankNotification}
          onOpenStatementImport={() => setIsStatementImportOpen(true)}
          onOpenPasteBankModal={() => {
            setPasteError(null);
            setIncludeScheduledInPaste(bankCaptureSettings.captureScheduledMessagesEnabled);
            setIsPasteBankModalOpen(true);
          }}
          onNewTransaction={openNewTransaction}
          onEditTransaction={openEditTransaction}
          onToggleTransactionStatus={toggleTransactionStatus}
          onRepeatTransactionToday={handleRepeatTransactionToday}
          onDeleteTransactionRequest={(tx) => {
            if (tx.installmentGroupId) {
              setDeletingInstallmentTx(tx);
            } else {
              deleteTransaction(tx.id);
            }
          }}
        />
      )}

      {/* Paste Bank Alert / SMS Modal */}
      {enabledModules.bankAutoCapture && (
        <FinancePasteBankModal
          isOpen={isPasteBankModalOpen}
          pasteBankText={pasteBankText}
          setPasteBankText={setPasteBankText}
          pasteBankName={pasteBankName}
          setPasteBankName={setPasteBankName}
          includeScheduledInPaste={includeScheduledInPaste}
          setIncludeScheduledInPaste={setIncludeScheduledInPaste}
          pasteError={pasteError}
          setPasteError={setPasteError}
          livePastePreview={livePastePreview}
          formatMoney={formatMoney}
          getCategoryLabel={getCategoryLabel}
          paymentMethodLabels={PAYMENT_METHOD_LABELS}
          onClose={() => setIsPasteBankModalOpen(false)}
          onEnqueue={handleEnqueuePastedText}
          onEditFields={handleEditFromPastedText}
        />
      )}

      {enabledModules.budgetsAndGoals && (
        <>
          <FinanceBudgetModal
            isOpen={isBudgetModalOpen}
            budgetCategories={budgetCategoriesList}
            budgetDrafts={budgetDrafts}
            setBudgetDrafts={setBudgetDrafts}
            getCategoryLabel={getCategoryLabel}
            onOpenCustomCategories={() => setIsCategoryManagerOpen(true)}
            onClose={() => setIsBudgetModalOpen(false)}
            onSubmit={handleSaveBudgets}
          />

          <FinanceGoalModal
            isOpen={isGoalModalOpen}
            editingGoalId={editingGoalId}
            goalTitle={goalTitle}
            setGoalTitle={setGoalTitle}
            goalTarget={goalTarget}
            setGoalTarget={setGoalTarget}
            goalCurrent={goalCurrent}
            setGoalCurrent={setGoalCurrent}
            goalDate={goalDate}
            setGoalDate={setGoalDate}
            onClose={() => setIsGoalModalOpen(false)}
            onSubmit={handleCreateGoal}
          />

          <FinanceAddToGoalModal
            addingToGoal={addingToGoal}
            addGoalAmount={addGoalAmount}
            setAddGoalAmount={setAddGoalAmount}
            recordTransaction={addGoalRecordTx}
            setRecordTransaction={setAddGoalRecordTx}
            onClose={() => setAddingToGoal(null)}
            onSubmit={handleAddAmountToGoal}
          />
        </>
      )}

      {enabledModules.creditCards && (
        <CreditCardManagerModal
          isOpen={isCardManagerOpen}
          creditCards={creditCards}
          onAddCard={(card) => addCreditCard(card)}
          onUpdateCard={updateCreditCard}
          onDeleteCard={deleteCreditCard}
          onClose={() => setIsCardManagerOpen(false)}
        />
      )}

      <CustomCategoryModal
        isOpen={isCategoryManagerOpen}
        customCategories={customCategories}
        onAddCategory={(cat) => addCustomCategory(cat)}
        onUpdateCategory={updateCustomCategory}
        onDeleteCategory={deleteCustomCategory}
        onClose={() => setIsCategoryManagerOpen(false)}
      />

      {enabledModules.creditCards && (
        <CardInvoiceDetailModal
          invoice={activeInvoiceDetail}
          monthLabel={(() => {
            const raw = new Intl.DateTimeFormat('pt-BR', {
              month: 'long',
              year: 'numeric',
            }).format(currentDate);
            return raw.charAt(0).toUpperCase() + raw.slice(1);
          })()}
          formatMoney={formatMoney}
          getCategoryLabel={getCategoryLabel}
          onPayInvoice={payCardInvoice}
          onEditTransaction={openEditTransaction}
          onClose={() => setActiveInvoiceDetail(null)}
        />
      )}

      <DeleteInstallmentScopeModal
        transaction={deletingInstallmentTx}
        onDeleteSingle={deleteTransaction}
        onDeleteFromHere={(groupId, fromDate) =>
          deleteInstallmentGroup(groupId, 'from_date', fromDate)
        }
        onDeleteAll={(groupId) => deleteInstallmentGroup(groupId, 'all')}
        onClose={() => setDeletingInstallmentTx(null)}
      />

      {enabledModules.receiptAndStatementImport && (
        <StatementImportModal
          isOpen={isStatementImportOpen}
          existingTransactions={transactions}
          creditCards={creditCards}
          customCategories={customCategories}
          enableCreditCards={enabledModules.creditCards}
          enablePayables={enabledModules.payables}
          formatMoney={formatMoney}
          onImportBatch={(importedItems) => {
            addTransactionsBatch(importedItems);
            setActiveSubTab('movimentos');
            setCsvFeedback(`${importedItems.length} lançamento(s) importado(s) com sucesso.`);
            setTimeout(() => setCsvFeedback(null), 4000);
          }}
          onClose={() => setIsStatementImportOpen(false)}
        />
      )}

      {isScannerOpen && enabledModules.receiptAndStatementImport && (
        <Suspense fallback={null}>
          <ReceiptScannerModal
            isOpen={isScannerOpen}
            onClose={() => {
              onConsumeInitialReceiptFile?.();
              setIsScannerOpen(false);
              setScannerInitialMode('upload');
            }}
            initialFile={initialReceiptFile}
            onConsumeInitialFile={onConsumeInitialReceiptFile}
            initialMode={scannerInitialMode}
          />
        </Suspense>
      )}

      {isCaptureConfigOpen && enabledModules.bankAutoCapture && (
        <Suspense fallback={null}>
          <BankCaptureConfigModal
            isOpen={isCaptureConfigOpen}
            initialTab={captureConfigInitialTab}
            onClose={() => setIsCaptureConfigOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
