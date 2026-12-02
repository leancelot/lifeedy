import {
  AppDataPayload,
  CreditCardAccount,
  CustomFinanceCategory,
  DraftNote,
  FinancialGoal,
  LocalCalendarEvent,
  LocalSpecialDate,
  PendingBankNotification,
  TaskItem,
  Transaction,
} from '../types';

export interface BackupCountsSummary {
  tasksCount: number;
  eventsCount: number;
  transactionsCount: number;
  goalsCount: number;
  notesCount: number;
  pendingBankCount: number;
  specialDatesCount: number;
  totalItems: number;
  lastUpdated: string | null;
  userName: string;
}

export function summarizePayloadCounts(payload: Partial<AppDataPayload>): BackupCountsSummary {
  const tasksCount = Array.isArray(payload.tasks) ? payload.tasks.length : 0;
  const eventsCount = Array.isArray(payload.events) ? payload.events.length : 0;
  const transactionsCount = Array.isArray(payload.transactions) ? payload.transactions.length : 0;
  const goalsCount = Array.isArray(payload.financialGoals) ? payload.financialGoals.length : 0;
  const notesCount = Array.isArray(payload.draftNotes) ? payload.draftNotes.length : 0;
  const pendingBankCount = Array.isArray(payload.pendingBankNotifications)
    ? payload.pendingBankNotifications.length
    : 0;
  const specialDatesCount = Array.isArray(payload.specialDates) ? payload.specialDates.length : 0;

  return {
    tasksCount,
    eventsCount,
    transactionsCount,
    goalsCount,
    notesCount,
    pendingBankCount,
    specialDatesCount,
    totalItems:
      tasksCount +
      eventsCount +
      transactionsCount +
      goalsCount +
      notesCount +
      pendingBankCount +
      specialDatesCount,
    lastUpdated: typeof payload.lastUpdated === 'string' ? payload.lastUpdated : null,
    userName: typeof payload.userName === 'string' ? payload.userName.trim() : '',
  };
}

export function hasMeaningfulLocalData(state: {
  tasks: TaskItem[];
  events?: LocalCalendarEvent[];
  transactions: Transaction[];
  financialGoals: FinancialGoal[];
  draftNotes: DraftNote[];
  pendingBankNotifications?: PendingBankNotification[];
  specialDates?: LocalSpecialDate[];
  creditCards?: CreditCardAccount[];
  customCategories?: CustomFinanceCategory[];
}): boolean {
  return (
    state.tasks.length > 0 ||
    (state.events?.length ?? 0) > 0 ||
    state.transactions.length > 0 ||
    state.financialGoals.length > 0 ||
    state.draftNotes.length > 0 ||
    (state.pendingBankNotifications?.length ?? 0) > 0 ||
    (state.specialDates?.length ?? 0) > 0 ||
    (state.creditCards?.length ?? 0) > 0 ||
    (state.customCategories?.length ?? 0) > 0
  );
}
