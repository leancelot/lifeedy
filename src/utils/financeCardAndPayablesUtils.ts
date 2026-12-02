import {
  CreditCardAccount,
  CustomFinanceCategory,
  Transaction,
  TransactionStatus,
} from '../types';
import { formatLocalDateIso } from './dateUtils';

export interface MonthlyPayablesSummary {
  pendingCount: number;
  paidCount: number;
  totalPending: number;
  totalPaid: number;
  overdueCount: number;
  dueTodayCount: number;
  overdueTotal: number;
  dueTodayTotal: number;
  pendingTransactions: Transaction[];
}

export interface MonthlyCardInvoice {
  cardId: string;
  cardName: string;
  color: string;
  closingDay?: number;
  dueDay?: number;
  limit?: number;
  closingDate?: string;
  dueDate?: string;
  status: 'open' | 'closed' | 'paid';
  total: number;
  paidTotal: number;
  pendingTotal: number;
  items: Transaction[];
}

export interface MonthlyComparisonPoint {
  key: string; // YYYY-MM
  year: number;
  monthIndex: number;
  shortLabel: string; // e.g. 'Jul'
  fullLabel: string; // e.g. 'Jul/26'
  income: number;
  expense: number;
  routineExpense: number;
  invested: number;
  balance: number;
  incomeCommitmentPct: number | null;
  isSelected: boolean;
}

export interface MonthlyComparisonSummary {
  points: MonthlyComparisonPoint[];
  expenseDeltaPct: number | null;
  routineDeltaPct: number | null;
  incomeDeltaPct: number | null;
  previousMonthExpense: number;
  previousMonthIncome: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getEffectiveTransactionStatus(tx: Pick<Transaction, 'status'>): TransactionStatus {
  return tx.status === 'pending' ? 'pending' : 'paid';
}

export function getEffectiveDueDate(tx: Pick<Transaction, 'date' | 'dueDate'>): string {
  if (tx.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.dueDate)) {
    return tx.dueDate;
  }
  return tx.date;
}

export function clampDayInMonth(year: number, monthIndex: number, day: number): string {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, Math.round(day)), daysInMonth);
  const ym = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  return `${ym}-${String(safeDay).padStart(2, '0')}`;
}

export function addMonthsToYearMonth(
  year: number,
  monthIndex: number,
  offsetMonths: number
): { year: number; monthIndex: number } {
  const d = new Date(year, monthIndex + offsetMonths, 1);
  return { year: d.getFullYear(), monthIndex: d.getMonth() };
}

/**
 * Determines the first invoice month (the month of the invoice's due date)
 * for a purchase made on `purchaseDate` with a card closing on `closingDay`
 * and due on `dueDay`.
 */
export function computeFirstInvoiceMonth(
  purchaseDate: string,
  closingDay: number,
  dueDay: number
): { year: number; monthIndex: number; dueDate: string } {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)
    ? purchaseDate
    : formatLocalDateIso();
  const pYear = parseInt(parsed.slice(0, 4), 10);
  const pMonthIndex = parseInt(parsed.slice(5, 7), 10) - 1;
  const pDay = parseInt(parsed.slice(8, 10), 10);

  const daysInPurchaseMonth = new Date(pYear, pMonthIndex + 1, 0).getDate();
  const effectiveClosingDay = Math.min(Math.max(1, closingDay), daysInPurchaseMonth);
  const afterClosing = pDay > effectiveClosingDay;

  // When dueDay <= closingDay (e.g. closes 25th, due 5th), the due date falls in the month AFTER closing.
  const baseOffset = dueDay > closingDay ? 0 : 1;
  const totalOffset = baseOffset + (afterClosing ? 1 : 0);

  const target = addMonthsToYearMonth(pYear, pMonthIndex, totalOffset);
  const dueDate = clampDayInMonth(target.year, target.monthIndex, dueDay);
  return { year: target.year, monthIndex: target.monthIndex, dueDate };
}

export interface BuildInstallmentOptions {
  baseTransaction: Omit<Transaction, 'id'>;
  installmentsCount: number;
  amountMode: 'total' | 'installment';
  inputAmount: number;
  card?: CreditCardAccount;
}

/**
 * Builds 1..N transactions for a purchase (cash or credit card installment),
 * automatically computing each installment's invoice due date & competence month
 * and distributing any centavo remainder cleanly.
 */
export function buildInstallmentTransactions({
  baseTransaction,
  installmentsCount,
  amountMode,
  inputAmount,
  card,
}: BuildInstallmentOptions): Omit<Transaction, 'id'>[] {
  const count = Math.min(24, Math.max(1, Math.round(installmentsCount)));
  const cleanAmount = roundCurrency(inputAmount);
  if (cleanAmount <= 0) return [];

  if (count === 1) {
    if (card && baseTransaction.paymentMethod === 'cartao_credito') {
      const firstInv = computeFirstInvoiceMonth(
        baseTransaction.date,
        card.closingDay,
        card.dueDay
      );
      const purchaseBr = baseTransaction.date.split('-').reverse().join('/');
      const extraNote =
        firstInv.dueDate.slice(0, 7) !== baseTransaction.date.slice(0, 7)
          ? `Compra em ${purchaseBr}`
          : '';
      const mergedNotes = [baseTransaction.notes, extraNote].filter(Boolean).join(' · ');
      return [
        {
          ...baseTransaction,
          amount: cleanAmount,
          date: firstInv.dueDate,
          dueDate: firstInv.dueDate,
          cardId: card.id,
          status: baseTransaction.status || 'pending',
          notes: mergedNotes || undefined,
        },
      ];
    }

    return [
      {
        ...baseTransaction,
        amount: cleanAmount,
        cardId: card?.id || baseTransaction.cardId,
      },
    ];
  }

  const totalPurchaseAmount =
    amountMode === 'total' ? cleanAmount : roundCurrency(cleanAmount * count);
  const perInstallment =
    amountMode === 'total'
      ? Math.floor((cleanAmount / count) * 100) / 100
      : cleanAmount;
  const remainderCents = Math.round((totalPurchaseAmount - perInstallment * count) * 100);

  const groupId = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(baseTransaction.date)
    ? baseTransaction.date
    : formatLocalDateIso();
  const purchaseBr = purchaseDate.split('-').reverse().join('/');
  const purchaseDay = parseInt(purchaseDate.slice(8, 10), 10);

  const firstInvoice = card
    ? computeFirstInvoiceMonth(purchaseDate, card.closingDay, card.dueDay)
    : {
        year: parseInt(purchaseDate.slice(0, 4), 10),
        monthIndex: parseInt(purchaseDate.slice(5, 7), 10) - 1,
        dueDate: purchaseDate,
      };

  const results: Omit<Transaction, 'id'>[] = [];
  for (let i = 0; i < count; i++) {
    const targetMonth = addMonthsToYearMonth(firstInvoice.year, firstInvoice.monthIndex, i);
    const installmentDueDate = card
      ? clampDayInMonth(targetMonth.year, targetMonth.monthIndex, card.dueDay)
      : clampDayInMonth(targetMonth.year, targetMonth.monthIndex, purchaseDay);

    const extraCent = i === 0 ? remainderCents / 100 : 0;
    const installmentAmount = roundCurrency(perInstallment + extraCent);

    const purchaseNote = i === 0 ? `Compra em ${purchaseBr}` : `Compra de ${purchaseBr}`;
    const mergedNotes = [baseTransaction.notes, purchaseNote].filter(Boolean).join(' · ');

    results.push({
      ...baseTransaction,
      amount: installmentAmount,
      date: installmentDueDate,
      dueDate: baseTransaction.dueDate && i === 0 ? baseTransaction.dueDate : installmentDueDate,
      status: baseTransaction.status || 'pending',
      paidAt: baseTransaction.status === 'paid' ? baseTransaction.paidAt || installmentDueDate : undefined,
      cardId: card?.id || baseTransaction.cardId,
      installmentGroupId: groupId,
      installmentNumber: i + 1,
      installmentTotal: count,
      totalPurchaseAmount,
      notes: mergedNotes || undefined,
    });
  }

  return results;
}

export function computeMonthlyPayablesSummary(
  transactions: Transaction[],
  targetYear: number,
  targetMonthIndex: number,
  todayStr: string = formatLocalDateIso()
): MonthlyPayablesSummary {
  const targetYm = `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}`;
  let pendingCount = 0;
  let paidCount = 0;
  let totalPending = 0;
  let totalPaid = 0;
  let overdueCount = 0;
  let dueTodayCount = 0;
  let overdueTotal = 0;
  let dueTodayTotal = 0;
  const pendingTransactions: Transaction[] = [];

  for (const tx of transactions) {
    if (tx.type !== 'despesa' || tx.ignoreInBalance || !tx.date?.startsWith(targetYm)) continue;
    const status = getEffectiveTransactionStatus(tx);
    if (status === 'pending') {
      pendingCount += 1;
      totalPending += tx.amount;
      pendingTransactions.push(tx);
      const due = getEffectiveDueDate(tx);
      if (due < todayStr) {
        overdueCount += 1;
        overdueTotal += tx.amount;
      } else if (due === todayStr) {
        dueTodayCount += 1;
        dueTodayTotal += tx.amount;
      }
    } else {
      paidCount += 1;
      totalPaid += tx.amount;
    }
  }

  pendingTransactions.sort((a, b) =>
    getEffectiveDueDate(a).localeCompare(getEffectiveDueDate(b))
  );

  return {
    pendingCount,
    paidCount,
    totalPending: roundCurrency(totalPending),
    totalPaid: roundCurrency(totalPaid),
    overdueCount,
    dueTodayCount,
    overdueTotal: roundCurrency(overdueTotal),
    dueTodayTotal: roundCurrency(dueTodayTotal),
    pendingTransactions,
  };
}

export function computeMonthlyCardInvoices(
  transactions: Transaction[],
  cards: CreditCardAccount[],
  targetYear: number,
  targetMonthIndex: number,
  todayStr: string = formatLocalDateIso()
): MonthlyCardInvoice[] {
  const targetYm = `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}`;
  const cardById = new Map(cards.map((c) => [c.id, c]));

  const itemsByBucket = new Map<string, Transaction[]>();
  for (const card of cards) {
    itemsByBucket.set(card.id, []);
  }

  for (const tx of transactions) {
    if (tx.type !== 'despesa' || tx.ignoreInBalance || !tx.date?.startsWith(targetYm)) continue;
    const isCardTx = tx.paymentMethod === 'cartao_credito' || Boolean(tx.cardId);
    if (!isCardTx) continue;

    const bucketId = tx.cardId && cardById.has(tx.cardId) ? tx.cardId : '__unassigned__';
    const existing = itemsByBucket.get(bucketId) || [];
    existing.push(tx);
    itemsByBucket.set(bucketId, existing);
  }

  const invoices: MonthlyCardInvoice[] = [];

  for (const [bucketId, items] of itemsByBucket.entries()) {
    const card = cardById.get(bucketId);
    if (!card && items.length === 0) continue;

    let total = 0;
    let paidTotal = 0;
    let pendingTotal = 0;
    for (const item of items) {
      total += item.amount;
      if (getEffectiveTransactionStatus(item) === 'pending') {
        pendingTotal += item.amount;
      } else {
        paidTotal += item.amount;
      }
    }

    total = roundCurrency(total);
    paidTotal = roundCurrency(paidTotal);
    pendingTotal = roundCurrency(pendingTotal);

    let closingDate: string | undefined;
    let dueDate: string | undefined;
    if (card) {
      dueDate = clampDayInMonth(targetYear, targetMonthIndex, card.dueDay);
      if (card.dueDay > card.closingDay) {
        closingDate = clampDayInMonth(targetYear, targetMonthIndex, card.closingDay);
      } else {
        const prevMonth = addMonthsToYearMonth(targetYear, targetMonthIndex, -1);
        closingDate = clampDayInMonth(prevMonth.year, prevMonth.monthIndex, card.closingDay);
      }
    }

    let status: MonthlyCardInvoice['status'] = 'open';
    if (items.length > 0 && pendingTotal === 0) {
      status = 'paid';
    } else if (closingDate && todayStr > closingDate) {
      status = 'closed';
    }

    invoices.push({
      cardId: bucketId,
      cardName: card ? card.name : 'Cartão (outros lançamentos)',
      color: card?.color || '#B6543C',
      closingDay: card?.closingDay,
      dueDay: card?.dueDay,
      limit: card?.limit,
      closingDate,
      dueDate,
      status,
      total,
      paidTotal,
      pendingTotal,
      items: [...items].sort((a, b) => a.date.localeCompare(b.date)),
    });
  }

  return invoices.sort((a, b) => b.total - a.total);
}

const SHORT_MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function isInvestmentCategoryId(
  category: string,
  customCategories: CustomFinanceCategory[] = []
): boolean {
  if (category === 'investimentos') return true;
  const custom = customCategories.find((c) => c.id === category);
  if (!custom) return false;
  return custom.name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .includes('investiment');
}

export function computeMonthlyComparisonSeries(
  transactions: Transaction[],
  referenceYear: number,
  referenceMonthIndex: number,
  monthsCount = 6,
  options?: {
    annualYear?: number;
    customCategories?: CustomFinanceCategory[];
  }
): MonthlyComparisonSummary {
  const customCategories = options?.customCategories || [];
  const buckets = new Map<
    string,
    { income: number; expense: number; routineExpense: number; invested: number }
  >();
  for (const tx of transactions) {
    if (tx.ignoreInBalance || !tx.date || tx.date.length < 7) continue;
    const ym = tx.date.slice(0, 7);
    const entry = buckets.get(ym) || {
      income: 0,
      expense: 0,
      routineExpense: 0,
      invested: 0,
    };
    if (tx.type === 'receita') {
      entry.income += tx.amount;
    } else if (tx.type === 'despesa') {
      entry.expense += tx.amount;
      if (isInvestmentCategoryId(tx.category, customCategories)) {
        entry.invested += tx.amount;
      } else {
        entry.routineExpense += tx.amount;
      }
    }
    buckets.set(ym, entry);
  }

  const points: MonthlyComparisonPoint[] = [];

  if (options?.annualYear !== undefined) {
    const year = options.annualYear;
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
      const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
      const totals = buckets.get(key) || {
        income: 0,
        expense: 0,
        routineExpense: 0,
        invested: 0,
      };
      const income = roundCurrency(totals.income);
      const expense = roundCurrency(totals.expense);
      const routineExpense = roundCurrency(totals.routineExpense);
      const invested = roundCurrency(totals.invested);
      const balance = roundCurrency(income - expense);
      const incomeCommitmentPct =
        income > 0 ? Math.round((expense / income) * 100) : null;
      const shortLabel = SHORT_MONTHS_PT[monthIndex] || '';
      const fullLabel = `${shortLabel}/${String(year).slice(-2)}`;

      points.push({
        key,
        year,
        monthIndex,
        shortLabel,
        fullLabel,
        income,
        expense,
        routineExpense,
        invested,
        balance,
        incomeCommitmentPct,
        isSelected: year === referenceYear && monthIndex === referenceMonthIndex,
      });
    }
  } else {
    for (let offset = -(monthsCount - 1); offset <= 0; offset++) {
      const { year, monthIndex } = addMonthsToYearMonth(
        referenceYear,
        referenceMonthIndex,
        offset
      );
      const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
      const totals = buckets.get(key) || {
        income: 0,
        expense: 0,
        routineExpense: 0,
        invested: 0,
      };
      const income = roundCurrency(totals.income);
      const expense = roundCurrency(totals.expense);
      const routineExpense = roundCurrency(totals.routineExpense);
      const invested = roundCurrency(totals.invested);
      const balance = roundCurrency(income - expense);
      const incomeCommitmentPct =
        income > 0 ? Math.round((expense / income) * 100) : null;
      const shortLabel = SHORT_MONTHS_PT[monthIndex] || '';
      const fullLabel = `${shortLabel}/${String(year).slice(-2)}`;

      points.push({
        key,
        year,
        monthIndex,
        shortLabel,
        fullLabel,
        income,
        expense,
        routineExpense,
        invested,
        balance,
        incomeCommitmentPct,
        isSelected: offset === 0,
      });
    }
  }

  const selectedIdx = points.findIndex((p) => p.isSelected);
  const current = selectedIdx >= 0 ? points[selectedIdx] : points[points.length - 1];
  const previous =
    selectedIdx > 0
      ? points[selectedIdx - 1]
      : selectedIdx === -1 && points.length >= 2
        ? points[points.length - 2]
        : undefined;

  const expenseDeltaPct =
    previous && previous.expense > 0 && current
      ? Math.round(((current.expense - previous.expense) / previous.expense) * 100)
      : null;

  const routineDeltaPct =
    previous && previous.routineExpense > 0 && current
      ? Math.round(
          ((current.routineExpense - previous.routineExpense) / previous.routineExpense) * 100
        )
      : null;

  const incomeDeltaPct =
    previous && previous.income > 0 && current
      ? Math.round(((current.income - previous.income) / previous.income) * 100)
      : null;

  return {
    points,
    expenseDeltaPct,
    routineDeltaPct,
    incomeDeltaPct,
    previousMonthExpense: previous?.expense ?? 0,
    previousMonthIncome: previous?.income ?? 0,
  };
}
