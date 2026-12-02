import React, { useCallback, useEffect, useState } from 'react';
import { hapticImpactLight, hapticSuccess, hapticWarning } from '../../services/hapticsService';
import {
  BudgetLimit,
  CreditCardAccount,
  CustomFinanceCategory,
  FinancialGoal,
  Transaction,
} from '../../types';
import { formatLocalDateIso } from '../../utils/dateUtils';
import { CARD_COLOR_PALETTE, CATEGORY_COLOR_PALETTE } from '../../utils/financeCategoryUtils';

const STORAGE_KEY_HIDE_VALUES = 'vidaorganizada_hide_values_v1';
const STORAGE_KEY_FINANCE_LOCK = 'vidaorganizada_finance_lock_v1';

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

interface UseFinanceActionsOptions {
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  setFinancialGoals: React.Dispatch<React.SetStateAction<FinancialGoal[]>>;
  setBudgetLimits: React.Dispatch<React.SetStateAction<BudgetLimit[]>>;
  creditCards: CreditCardAccount[];
  setCreditCards: React.Dispatch<React.SetStateAction<CreditCardAccount[]>>;
  customCategories: CustomFinanceCategory[];
  setCustomCategories: React.Dispatch<React.SetStateAction<CustomFinanceCategory[]>>;
  onDataChanged: () => void;
  showUndoToast: (message: string, onUndo: () => void) => void;
}

/**
 * Reúne lançamentos financeiros, contas a pagar, cartões/parcelas, categorias próprias,
 * metas, limites por categoria, modo privacidade (ocultar valores) e bloqueio biométrico.
 */
export function useFinanceActions({
  transactions,
  setTransactions,
  setFinancialGoals,
  setBudgetLimits,
  creditCards,
  setCreditCards,
  customCategories,
  setCustomCategories,
  onDataChanged,
  showUndoToast,
}: UseFinanceActionsOptions) {
  const [hideValues, setHideValues] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_HIDE_VALUES) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_HIDE_VALUES, String(hideValues));
    } catch {
      // ignora erro de armazenamento
    }
  }, [hideValues]);

  const toggleHideValues = useCallback(() => {
    hapticImpactLight();
    setHideValues((prev) => !prev);
  }, []);

  const formatMoney = useCallback(
    (amount: number) => {
      if (hideValues) return 'R$ •••••';
      return BRL_FORMATTER.format(amount);
    },
    [hideValues]
  );

  const [financeLockEnabled, setFinanceLockEnabledState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_FINANCE_LOCK) === 'true';
    } catch {
      return false;
    }
  });

  const setFinanceLockEnabled = useCallback((enabled: boolean) => {
    setFinanceLockEnabledState(enabled);
    try {
      localStorage.setItem(STORAGE_KEY_FINANCE_LOCK, String(enabled));
    } catch {
      // ignora erro de armazenamento
    }
  }, []);

  const addTransaction = useCallback(
    (txData: Omit<Transaction, 'id'>) => {
      const newTx: Transaction = {
        ...txData,
        id: 'tx-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      };
      hapticImpactLight();
      setTransactions((prev) => [newTx, ...prev]);
      onDataChanged();
    },
    [onDataChanged, setTransactions]
  );

  const addTransactionsBatch = useCallback(
    (txList: Omit<Transaction, 'id'>[]): Transaction[] => {
      if (!txList.length) return [];
      const baseTs = Date.now();
      const created: Transaction[] = txList.map((item, idx) => ({
        ...item,
        id: `tx-${baseTs}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      }));
      hapticSuccess();
      setTransactions((prev) => [...created, ...prev]);
      onDataChanged();
      return created;
    },
    [onDataChanged, setTransactions]
  );

  const updateTransaction = useCallback(
    (id: string, updates: Partial<Omit<Transaction, 'id'>>) => {
      hapticImpactLight();
      setTransactions((prev) => prev.map((tx) => (tx.id === id ? { ...tx, ...updates } : tx)));
      onDataChanged();
    },
    [onDataChanged, setTransactions]
  );

  const toggleTransactionStatus = useCallback(
    (id: string) => {
      const target = transactions.find((tx) => tx.id === id);
      if (!target) return;

      const wasPending = target.status === 'pending';
      const nextStatus = wasPending ? 'paid' : 'pending';
      const today = formatLocalDateIso();

      if (wasPending) {
        hapticSuccess();
      } else {
        hapticImpactLight();
      }

      setTransactions((prev) =>
        prev.map((tx) =>
          tx.id === id
            ? {
                ...tx,
                status: nextStatus,
                paidAt: nextStatus === 'paid' ? today : undefined,
              }
            : tx
        )
      );
      onDataChanged();

      if (wasPending) {
        showUndoToast(`"${target.title}" marcada como paga.`, () => {
          setTransactions((prev) =>
            prev.map((tx) =>
              tx.id === id
                ? {
                    ...tx,
                    status: 'pending',
                    paidAt: target.paidAt,
                  }
                : tx
            )
          );
          onDataChanged();
        });
      }
    },
    [onDataChanged, setTransactions, showUndoToast, transactions]
  );

  const payCardInvoice = useCallback(
    (txIds: string[], cardName: string) => {
      const idSet = new Set(txIds);
      const snapshot = transactions.filter((tx) => idSet.has(tx.id) && tx.status === 'pending');
      if (snapshot.length === 0) return;

      const today = formatLocalDateIso();
      hapticSuccess();
      setTransactions((prev) =>
        prev.map((tx) =>
          idSet.has(tx.id) && tx.status === 'pending'
            ? { ...tx, status: 'paid', paidAt: today }
            : tx
        )
      );
      onDataChanged();

      const snapMap = new Map(snapshot.map((s) => [s.id, s]));
      showUndoToast(`Fatura ${cardName} marcada como paga.`, () => {
        setTransactions((prev) =>
          prev.map((tx) => {
            const old = snapMap.get(tx.id);
            return old ? old : tx;
          })
        );
        onDataChanged();
      });
    },
    [onDataChanged, setTransactions, showUndoToast, transactions]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      const txToDelete = transactions.find((tx) => tx.id === id);
      if (!txToDelete) return;

      hapticWarning();
      setTransactions((prev) => prev.filter((tx) => tx.id !== id));
      onDataChanged();

      showUndoToast(`Transação "${txToDelete.title}" excluída.`, () => {
        setTransactions((prev) => [txToDelete, ...prev]);
        onDataChanged();
      });
    },
    [onDataChanged, setTransactions, showUndoToast, transactions]
  );

  const deleteInstallmentGroup = useCallback(
    (groupId: string, scope: 'all' | 'from_date', fromDate?: string) => {
      const removed = transactions.filter((tx) => {
        if (tx.installmentGroupId !== groupId) return false;
        if (scope === 'from_date' && fromDate) {
          return tx.date >= fromDate;
        }
        return true;
      });
      if (removed.length === 0) return;

      const removedIds = new Set(removed.map((r) => r.id));
      hapticWarning();
      setTransactions((prev) => prev.filter((tx) => !removedIds.has(tx.id)));
      onDataChanged();

      showUndoToast(`${removed.length} parcela(s) removida(s).`, () => {
        setTransactions((prev) => [...removed, ...prev]);
        onDataChanged();
      });
    },
    [onDataChanged, setTransactions, showUndoToast, transactions]
  );

  const addCreditCard = useCallback(
    (cardData: Omit<CreditCardAccount, 'id' | 'createdAt'>): CreditCardAccount => {
      const newCard: CreditCardAccount = {
        ...cardData,
        id: 'card-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
        color: cardData.color || CARD_COLOR_PALETTE[creditCards.length % CARD_COLOR_PALETTE.length],
        createdAt: new Date().toISOString(),
      };
      hapticSuccess();
      setCreditCards((prev) => [...prev, newCard]);
      onDataChanged();
      return newCard;
    },
    [creditCards.length, onDataChanged, setCreditCards]
  );

  const updateCreditCard = useCallback(
    (id: string, updates: Partial<Omit<CreditCardAccount, 'id'>>) => {
      hapticImpactLight();
      setCreditCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
      onDataChanged();
    },
    [onDataChanged, setCreditCards]
  );

  const deleteCreditCard = useCallback(
    (id: string) => {
      hapticWarning();
      setCreditCards((prev) => prev.filter((c) => c.id !== id));
      onDataChanged();
    },
    [onDataChanged, setCreditCards]
  );

  const addCustomCategory = useCallback(
    (catData: Omit<CustomFinanceCategory, 'id' | 'createdAt'>): CustomFinanceCategory => {
      const newCategory: CustomFinanceCategory = {
        ...catData,
        id: 'cat-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
        color:
          catData.color ||
          CATEGORY_COLOR_PALETTE[customCategories.length % CATEGORY_COLOR_PALETTE.length],
        createdAt: new Date().toISOString(),
      };
      hapticSuccess();
      setCustomCategories((prev) => [...prev, newCategory]);
      onDataChanged();
      return newCategory;
    },
    [customCategories.length, onDataChanged, setCustomCategories]
  );

  const updateCustomCategory = useCallback(
    (id: string, updates: Partial<Omit<CustomFinanceCategory, 'id'>>) => {
      hapticImpactLight();
      setCustomCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
      onDataChanged();
    },
    [onDataChanged, setCustomCategories]
  );

  const deleteCustomCategory = useCallback(
    (id: string) => {
      hapticWarning();
      setCustomCategories((prev) => prev.filter((c) => c.id !== id));
      // Migrate transactions & budgets referencing deleted custom category safely to 'outros'
      setTransactions((prev) =>
        prev.map((tx) => (tx.category === id ? { ...tx, category: 'outros' } : tx))
      );
      setBudgetLimits((prev) => prev.filter((b) => b.category !== id));
      onDataChanged();
    },
    [onDataChanged, setBudgetLimits, setCustomCategories, setTransactions]
  );

  const addGoal = useCallback(
    (goalData: Omit<FinancialGoal, 'id'>) => {
      const newGoal: FinancialGoal = {
        ...goalData,
        id: 'goal-' + Date.now(),
      };
      setFinancialGoals((prev) => [...prev, newGoal]);
      onDataChanged();
    },
    [onDataChanged, setFinancialGoals]
  );

  const updateGoal = useCallback(
    (id: string, updates: Partial<FinancialGoal>) => {
      setFinancialGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...updates } : g)));
      onDataChanged();
    },
    [onDataChanged, setFinancialGoals]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      setFinancialGoals((prev) => prev.filter((g) => g.id !== id));
      onDataChanged();
    },
    [onDataChanged, setFinancialGoals]
  );

  const updateBudgetLimit = useCallback(
    (category: Transaction['category'], limit: number) => {
      setBudgetLimits((prev) => {
        if (limit <= 0 || Number.isNaN(limit)) {
          return prev.filter((b) => b.category !== category);
        }
        const exists = prev.find((b) => b.category === category);
        if (exists) {
          return prev.map((b) => (b.category === category ? { ...b, monthlyLimit: limit } : b));
        }
        return [...prev, { category, monthlyLimit: limit }];
      });
      onDataChanged();
    },
    [onDataChanged, setBudgetLimits]
  );

  return {
    hideValues,
    toggleHideValues,
    formatMoney,
    financeLockEnabled,
    setFinanceLockEnabled,
    addTransaction,
    addTransactionsBatch,
    updateTransaction,
    toggleTransactionStatus,
    payCardInvoice,
    deleteTransaction,
    deleteInstallmentGroup,
    addCreditCard,
    updateCreditCard,
    deleteCreditCard,
    addCustomCategory,
    updateCustomCategory,
    deleteCustomCategory,
    addGoal,
    updateGoal,
    deleteGoal,
    updateBudgetLimit,
  };
}
