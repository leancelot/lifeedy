import {
  CustomFinanceCategory,
  FinanceCategory,
  Transaction,
} from '../types';
import { formatLocalDateIso } from './dateUtils';
import {
  addMonthsToYearMonth,
  getEffectiveTransactionStatus,
  roundCurrency,
} from './financeCardAndPayablesUtils';

export type SpendingPeriodMode = 'monthly' | 'semiannual' | 'annual';

export interface SpendingPeriodBounds {
  mode: SpendingPeriodMode;
  referenceYear: number;
  referenceMonthIndex: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startYm: string; // YYYY-MM
  endYm: string; // YYYY-MM
  label: string;
  previousLabel: string;
  monthsCount: number;
  daysInPeriod: number;
  elapsedDays: number;
  isCurrentActiveMonth: boolean;
  includesToday: boolean;
}

export interface CategorySpendingEntry {
  category: FinanceCategory;
  amount: number;
  count: number;
  pctOfOutflows: number;
  pctOfRoutineSpend: number;
  barRatioPct: number;
  isInvestment: boolean;
}

export interface TopExpenseHighlight {
  transaction: Transaction;
  title: string;
  amount: number;
  category: FinanceCategory;
  date: string;
  isInvestment: boolean;
}

export interface MonthlySpendForecast {
  realizedRoutineSpend: number;
  realizedInvested: number;
  pendingPayablesTotal: number;
  pendingRecurringTotal: number;
  projectedVariableAddition: number;
  projectedRoutineTotal: number;
  projectedTotalOutflows: number;
  dailyVariableRate: number;
  remainingDays: number;
}

export interface PeriodSpendingAnalytics {
  bounds: SpendingPeriodBounds;
  incomeTotal: number;
  incomeCount: number;
  routineSpendTotal: number;
  routineSpendCount: number;
  investedTotal: number;
  investedCount: number;
  totalOutflows: number;
  totalOutflowsCount: number;
  routineSpendIncomePct: number | null;
  investedIncomePct: number | null;
  totalOutflowsIncomePct: number | null;
  previousRoutineSpendTotal: number;
  previousInvestedTotal: number;
  previousTotalOutflows: number;
  routineDeltaAmount: number;
  routineDeltaPct: number | null;
  totalOutflowsDeltaPct: number | null;
  dailyAverageRoutineSpend: number;
  highestRoutineExpense: TopExpenseHighlight | null;
  highestOutflowOverall: TopExpenseHighlight | null;
  categories: CategorySpendingEntry[];
  monthForecast: MonthlySpendForecast | null;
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

const LONG_MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isInvestmentCategory(
  category: FinanceCategory,
  customCategories: CustomFinanceCategory[] = []
): boolean {
  if (category === 'investimentos') return true;
  const custom = customCategories.find((c) => c.id === category);
  if (!custom) return false;
  return normalizeText(custom.name).includes('investiment');
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T12:00:00`);
  const end = new Date(`${endIso}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  return Math.max(1, diff);
}

function getMonthLastDayIso(year: number, monthIndex: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function getPeriodBounds(
  mode: SpendingPeriodMode,
  referenceDate: Date,
  todayStr: string = formatLocalDateIso()
): SpendingPeriodBounds {
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const todayYm = todayStr.slice(0, 7);

  if (mode === 'monthly') {
    const startYm = `${refYear}-${String(refMonth + 1).padStart(2, '0')}`;
    const endYm = startYm;
    const startDate = `${startYm}-01`;
    const endDate = getMonthLastDayIso(refYear, refMonth);
    const daysInPeriod = diffDaysInclusive(startDate, endDate);
    const isCurrentActiveMonth = startYm === todayYm;
    const includesToday = todayStr >= startDate && todayStr <= endDate;
    const elapsedDays = includesToday
      ? diffDaysInclusive(startDate, todayStr)
      : todayStr < startDate
        ? 1
        : daysInPeriod;

    const monthName = LONG_MONTHS_PT[refMonth] || '';
    const label = `${monthName} de ${refYear}`;
    const prev = addMonthsToYearMonth(refYear, refMonth, -1);
    const prevShort = `${SHORT_MONTHS_PT[prev.monthIndex]}/${String(prev.year).slice(-2)}`;

    return {
      mode,
      referenceYear: refYear,
      referenceMonthIndex: refMonth,
      startDate,
      endDate,
      startYm,
      endYm,
      label,
      previousLabel: prevShort,
      monthsCount: 1,
      daysInPeriod,
      elapsedDays,
      isCurrentActiveMonth,
      includesToday,
    };
  }

  if (mode === 'semiannual') {
    const startRef = addMonthsToYearMonth(refYear, refMonth, -5);
    const startYm = `${startRef.year}-${String(startRef.monthIndex + 1).padStart(2, '0')}`;
    const endYm = `${refYear}-${String(refMonth + 1).padStart(2, '0')}`;
    const startDate = `${startYm}-01`;
    const endDate = getMonthLastDayIso(refYear, refMonth);
    const daysInPeriod = diffDaysInclusive(startDate, endDate);
    const includesToday = todayStr >= startDate && todayStr <= endDate;
    const elapsedDays = includesToday
      ? diffDaysInclusive(startDate, todayStr)
      : todayStr < startDate
        ? 1
        : daysInPeriod;

    const startLabel = `${SHORT_MONTHS_PT[startRef.monthIndex]}/${String(startRef.year).slice(-2)}`;
    const endLabel = `${SHORT_MONTHS_PT[refMonth]}/${String(refYear).slice(-2)}`;

    return {
      mode,
      referenceYear: refYear,
      referenceMonthIndex: refMonth,
      startDate,
      endDate,
      startYm,
      endYm,
      label: `${startLabel} – ${endLabel}`,
      previousLabel: '6m anteriores',
      monthsCount: 6,
      daysInPeriod,
      elapsedDays,
      isCurrentActiveMonth: false,
      includesToday,
    };
  }

  // annual
  const startYm = `${refYear}-01`;
  const endYm = `${refYear}-12`;
  const startDate = `${refYear}-01-01`;
  const endDate = `${refYear}-12-31`;
  const daysInPeriod = diffDaysInclusive(startDate, endDate);
  const includesToday = todayStr >= startDate && todayStr <= endDate;
  const elapsedDays = includesToday
    ? diffDaysInclusive(startDate, todayStr)
    : todayStr < startDate
      ? 1
      : daysInPeriod;

  return {
    mode,
    referenceYear: refYear,
    referenceMonthIndex: refMonth,
    startDate,
    endDate,
    startYm,
    endYm,
    label: `Ano de ${refYear}`,
    previousLabel: String(refYear - 1),
    monthsCount: 12,
    daysInPeriod,
    elapsedDays,
    isCurrentActiveMonth: false,
    includesToday,
  };
}

export function shiftPeriodReferenceDate(
  date: Date,
  mode: SpendingPeriodMode,
  direction: -1 | 1
): Date {
  if (mode === 'annual') {
    return new Date(date.getFullYear() + direction, date.getMonth(), 1);
  }
  if (mode === 'semiannual') {
    return new Date(date.getFullYear(), date.getMonth() + direction * 6, 1);
  }
  return new Date(date.getFullYear(), date.getMonth() + direction, 1);
}

interface RangeTotals {
  incomeTotal: number;
  incomeCount: number;
  routineSpendTotal: number;
  routineSpendCount: number;
  investedTotal: number;
  investedCount: number;
  totalOutflows: number;
  totalOutflowsCount: number;
  routineExpenses: Transaction[];
  allOutflows: Transaction[];
}

function summarizeTransactionsInRange(
  transactions: Transaction[],
  startDate: string,
  endDate: string,
  customCategories: CustomFinanceCategory[]
): RangeTotals {
  let incomeTotal = 0;
  let incomeCount = 0;
  let routineSpendTotal = 0;
  let routineSpendCount = 0;
  let investedTotal = 0;
  let investedCount = 0;
  const routineExpenses: Transaction[] = [];
  const allOutflows: Transaction[] = [];

  for (const tx of transactions) {
    if (tx.ignoreInBalance || !tx.date) continue;
    if (tx.date < startDate || tx.date > endDate) continue;

    if (tx.type === 'receita') {
      incomeTotal += tx.amount;
      incomeCount += 1;
    } else if (tx.type === 'despesa') {
      allOutflows.push(tx);
      if (isInvestmentCategory(tx.category, customCategories)) {
        investedTotal += tx.amount;
        investedCount += 1;
      } else {
        routineSpendTotal += tx.amount;
        routineSpendCount += 1;
        routineExpenses.push(tx);
      }
    }
  }

  return {
    incomeTotal: roundCurrency(incomeTotal),
    incomeCount,
    routineSpendTotal: roundCurrency(routineSpendTotal),
    routineSpendCount,
    investedTotal: roundCurrency(investedTotal),
    investedCount,
    totalOutflows: roundCurrency(routineSpendTotal + investedTotal),
    totalOutflowsCount: routineSpendCount + investedCount,
    routineExpenses,
    allOutflows,
  };
}

export function computePeriodSpendingAnalytics(params: {
  transactions: Transaction[];
  referenceDate: Date;
  mode: SpendingPeriodMode;
  customCategories?: CustomFinanceCategory[];
  pendingRecurringTotal?: number;
  todayStr?: string;
}): PeriodSpendingAnalytics {
  const {
    transactions,
    referenceDate,
    mode,
    customCategories = [],
    pendingRecurringTotal = 0,
    todayStr = formatLocalDateIso(),
  } = params;

  const bounds = getPeriodBounds(mode, referenceDate, todayStr);
  const current = summarizeTransactionsInRange(
    transactions,
    bounds.startDate,
    bounds.endDate,
    customCategories
  );

  const prevRef = shiftPeriodReferenceDate(referenceDate, mode, -1);
  const prevBounds = getPeriodBounds(mode, prevRef, todayStr);
  const previous = summarizeTransactionsInRange(
    transactions,
    prevBounds.startDate,
    prevBounds.endDate,
    customCategories
  );

  const routineSpendIncomePct =
    current.incomeTotal > 0
      ? Math.round((current.routineSpendTotal / current.incomeTotal) * 100)
      : null;
  const investedIncomePct =
    current.incomeTotal > 0
      ? Math.round((current.investedTotal / current.incomeTotal) * 100)
      : null;
  const totalOutflowsIncomePct =
    current.incomeTotal > 0
      ? Math.round((current.totalOutflows / current.incomeTotal) * 100)
      : null;

  const routineDeltaAmount = roundCurrency(
    current.routineSpendTotal - previous.routineSpendTotal
  );
  const routineDeltaPct =
    previous.routineSpendTotal > 0
      ? Math.round(
          ((current.routineSpendTotal - previous.routineSpendTotal) /
            previous.routineSpendTotal) *
            100
        )
      : null;
  const totalOutflowsDeltaPct =
    previous.totalOutflows > 0
      ? Math.round(
          ((current.totalOutflows - previous.totalOutflows) / previous.totalOutflows) * 100
        )
      : null;

  const dailyAverageRoutineSpend = roundCurrency(
    current.routineSpendTotal / Math.max(1, bounds.elapsedDays)
  );

  let highestRoutineExpense: TopExpenseHighlight | null = null;
  for (const tx of current.routineExpenses) {
    if (
      !highestRoutineExpense ||
      tx.amount > highestRoutineExpense.amount ||
      (tx.amount === highestRoutineExpense.amount && tx.date > highestRoutineExpense.date)
    ) {
      highestRoutineExpense = {
        transaction: tx,
        title: tx.title,
        amount: tx.amount,
        category: tx.category,
        date: tx.date,
        isInvestment: false,
      };
    }
  }

  let highestOutflowOverall: TopExpenseHighlight | null = null;
  for (const tx of current.allOutflows) {
    if (
      !highestOutflowOverall ||
      tx.amount > highestOutflowOverall.amount ||
      (tx.amount === highestOutflowOverall.amount && tx.date > highestOutflowOverall.date)
    ) {
      highestOutflowOverall = {
        transaction: tx,
        title: tx.title,
        amount: tx.amount,
        category: tx.category,
        date: tx.date,
        isInvestment: isInvestmentCategory(tx.category, customCategories),
      };
    }
  }

  // Aggregate categories across all outflows
  const catBuckets = new Map<FinanceCategory, { amount: number; count: number; isInvestment: boolean }>();
  for (const tx of current.allOutflows) {
    const isInv = isInvestmentCategory(tx.category, customCategories);
    const entry = catBuckets.get(tx.category) || { amount: 0, count: 0, isInvestment: isInv };
    entry.amount += tx.amount;
    entry.count += 1;
    catBuckets.set(tx.category, entry);
  }

  const sortedRaw = Array.from(catBuckets.entries())
    .map(([category, data]) => ({
      category,
      amount: roundCurrency(data.amount),
      count: data.count,
      isInvestment: data.isInvestment,
    }))
    .sort((a, b) => b.amount - a.amount);

  const maxCategoryAmount = sortedRaw[0]?.amount || 0;
  const categories: CategorySpendingEntry[] = sortedRaw.map((entry) => ({
    category: entry.category,
    amount: entry.amount,
    count: entry.count,
    pctOfOutflows:
      current.totalOutflows > 0
        ? Math.round((entry.amount / current.totalOutflows) * 100)
        : 0,
    pctOfRoutineSpend:
      !entry.isInvestment && current.routineSpendTotal > 0
        ? Math.round((entry.amount / current.routineSpendTotal) * 100)
        : 0,
    barRatioPct:
      maxCategoryAmount > 0 ? Math.max(4, Math.round((entry.amount / maxCategoryAmount) * 100)) : 0,
    isInvestment: entry.isInvestment,
  }));

  // End-of-month forecast (only active current month in monthly view)
  let monthForecast: MonthlySpendForecast | null = null;
  if (bounds.isCurrentActiveMonth) {
    const remainingDays = Math.max(0, bounds.daysInPeriod - bounds.elapsedDays);
    let pendingPayablesTotal = 0;
    let variableRealized = 0;

    for (const tx of current.routineExpenses) {
      const effectiveStatus = getEffectiveTransactionStatus(tx);
      if (effectiveStatus === 'pending') {
        pendingPayablesTotal += tx.amount;
      }
      // Variable daily consumption excludes recurring fixed bills and multi-installment entries
      if (!tx.recurring && !(tx.installmentTotal && tx.installmentTotal > 1)) {
        variableRealized += tx.amount;
      }
    }

    const dailyVariableRate = roundCurrency(
      variableRealized / Math.max(1, bounds.elapsedDays)
    );
    const projectedVariableAddition = roundCurrency(dailyVariableRate * remainingDays);
    const safePendingRecurring = Math.max(0, roundCurrency(pendingRecurringTotal));
    const projectedRoutineTotal = roundCurrency(
      current.routineSpendTotal + safePendingRecurring + projectedVariableAddition
    );
    const projectedTotalOutflows = roundCurrency(
      projectedRoutineTotal + current.investedTotal
    );

    monthForecast = {
      realizedRoutineSpend: current.routineSpendTotal,
      realizedInvested: current.investedTotal,
      pendingPayablesTotal: roundCurrency(pendingPayablesTotal),
      pendingRecurringTotal: safePendingRecurring,
      projectedVariableAddition,
      projectedRoutineTotal,
      projectedTotalOutflows,
      dailyVariableRate,
      remainingDays,
    };
  }

  return {
    bounds,
    incomeTotal: current.incomeTotal,
    incomeCount: current.incomeCount,
    routineSpendTotal: current.routineSpendTotal,
    routineSpendCount: current.routineSpendCount,
    investedTotal: current.investedTotal,
    investedCount: current.investedCount,
    totalOutflows: current.totalOutflows,
    totalOutflowsCount: current.totalOutflowsCount,
    routineSpendIncomePct,
    investedIncomePct,
    totalOutflowsIncomePct,
    previousRoutineSpendTotal: previous.routineSpendTotal,
    previousInvestedTotal: previous.investedTotal,
    previousTotalOutflows: previous.totalOutflows,
    routineDeltaAmount,
    routineDeltaPct,
    totalOutflowsDeltaPct,
    dailyAverageRoutineSpend,
    highestRoutineExpense,
    highestOutflowOverall,
    categories,
    monthForecast,
  };
}
