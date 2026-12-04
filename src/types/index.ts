export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  priority: 'high' | 'medium' | 'low';
  category: 'trabalho' | 'pessoal' | 'saude' | 'estudos' | 'financas' | 'outros';
  completed: boolean;
  completedAt?: string;
  subtasks: { id: string; title: string; completed: boolean }[];
  linkedEventId?: string;
  images?: DraftImageAttachment[];
}

export type TransactionType = 'receita' | 'despesa';

export type BuiltinFinanceCategory =
  | 'salario'
  | 'investimentos'
  | 'freelance'
  | 'moradia'
  | 'alimentacao'
  | 'transporte'
  | 'saude'
  | 'educacao'
  | 'lazer'
  | 'outros';

export type FinanceCategory = BuiltinFinanceCategory | (string & {});

export type TransactionStatus = 'paid' | 'pending';

export interface CreditCardAccount {
  id: string;
  name: string;
  closingDay: number; // 1..31
  dueDay: number; // 1..31
  limit?: number;
  color?: string;
  createdAt?: string;
}

export interface CustomFinanceCategory {
  id: string;
  name: string;
  type: 'despesa' | 'receita' | 'ambos';
  color: string;
  createdAt?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: FinanceCategory;
  date: string; // YYYY-MM-DD
  paymentMethod?: 'pix' | 'cartao_credito' | 'cartao_debito' | 'dinheiro' | 'transferencia';
  notes?: string;
  recurring?: boolean;
  ignoreInBalance?: boolean;
  status?: TransactionStatus;
  dueDate?: string; // YYYY-MM-DD
  paidAt?: string; // YYYY-MM-DD
  cardId?: string;
  installmentGroupId?: string;
  installmentNumber?: number;
  installmentTotal?: number;
  totalPurchaseAmount?: number;
  images?: DraftImageAttachment[];
}

export interface FinancialGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  category: string;
  color?: string;
}

export interface BudgetLimit {
  category: FinanceCategory;
  monthlyLimit: number;
}

export interface DraftChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface DraftImageAttachment {
  id: string;
  dataUrl: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface DraftAudioAttachment {
  id: string;
  dataUrl: string;
  mimeType: string;
  durationSec: number;
  createdAt: string;
}

export type DraftKind = 'text' | 'list' | 'media' | 'mixed';
export type DraftColorId = 'default' | 'amber' | 'sage' | 'rose' | 'slate';

export interface DraftNote {
  id: string;
  title: string;
  content: string;
  kind?: DraftKind;
  checklistItems?: DraftChecklistItem[];
  images?: DraftImageAttachment[];
  audios?: DraftAudioAttachment[];
  color?: string;
  scheduledDate?: string; // YYYY-MM-DD optional Agenda link
  updatedAt: string;
  isPinned?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  type: 'task_deadline' | 'calendar_event' | 'reminder';
  read: boolean;
}

export type CalendarEventCategory = 'event' | 'holiday' | 'commemorative' | 'birthday';

export interface LocalCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: {
    dateTime?: string;
    date?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
  };
  status?: string;
  calendarId?: string;
  calendarSummary?: string;
  eventCategory?: CalendarEventCategory;
  source?: 'local' | 'ics_import' | 'brazil_holiday' | 'local_special' | 'google';
  editable?: boolean;
  recurringYearly?: boolean;
  specialDateId?: string;
  externalUid?: string;
  googleCalendarId?: string;
  googleEventId?: string;
  googleRecurringEventId?: string;
  htmlLink?: string;
  images?: DraftImageAttachment[];
}

export interface GoogleCalendarMeta {
  id: string;
  summary: string;
  backgroundColor?: string;
  primary?: boolean;
  accessRole?: 'freeBusyReader' | 'reader' | 'writer' | 'owner';
}

export interface GoogleCalendarCacheSnapshot {
  calendars: GoogleCalendarMeta[];
  selectedCalendarIds: string[];
  defaultTargetCalendarId: string;
  events: LocalCalendarEvent[];
  lastSyncedAt: string | null;
}

export interface LocalSpecialDate {
  id: string;
  title: string;
  monthDay: string; // MM-DD (recurringYearly=true) or YYYY-MM-DD (recurringYearly=false)
  category: 'birthday' | 'commemorative' | 'holiday';
  notes?: string;
  recurringYearly: boolean;
  createdAt: string;
}

export type BankCaptureSourceKind =
  | 'bank'
  | 'wallet'
  | 'sms'
  | 'manual_app'
  | 'scheduled_rule'
  | 'manual_paste';

export interface ManualCaptureAppRule {
  packageName: string;
  label: string;
  enabled: boolean;
  addedAt: string;
}

export interface ScheduledValueMessage {
  id: string;
  title: string;
  messageText: string;
  amount: number;
  type: TransactionType;
  category: FinanceCategory;
  paymentMethod?: Transaction['paymentMethod'];
  frequency: 'monthly' | 'once';
  dayOfMonth?: number; // 1..31 when frequency === 'monthly'
  specificDate?: string; // YYYY-MM-DD when frequency === 'once'
  timeOfDay: string; // HH:mm
  enabled: boolean;
  lastTriggeredKey?: string; // YYYY-MM or YYYY-MM-DD
  createdAt: string;
}

export interface BankCaptureSettings {
  captureBanksEnabled: boolean;
  captureWalletEnabled: boolean;
  captureSmsEnabled: boolean;
  captureScheduledMessagesEnabled: boolean;
  manualApps: ManualCaptureAppRule[];
}

export interface PendingBankNotification {
  id: string;
  signature: string;
  bankName: string;
  rawText: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: FinanceCategory;
  paymentMethod?: Transaction['paymentMethod'];
  date: string; // YYYY-MM-DD
  receivedAt: string; // ISO string
  source: 'android' | 'manual';
  sourceKind?: BankCaptureSourceKind;
  packageName?: string;
  isScheduled?: boolean;
  scheduledLabel?: string;
}

export type BankNotificationDecision = 'approved' | 'edited' | 'dismissed';

export interface BankNotificationHistoryEntry {
  id: string;
  pendingId: string;
  bankName: string;
  packageName?: string;
  title: string;
  rawText: string;
  amount: number;
  type: TransactionType;
  category: FinanceCategory;
  paymentMethod?: Transaction['paymentMethod'];
  date: string; // YYYY-MM-DD
  receivedAt: string; // ISO string
  decidedAt: string; // ISO string
  decision: BankNotificationDecision;
  source: PendingBankNotification['source'];
  sourceKind?: BankCaptureSourceKind;
}

export type AppModuleKey =
  | 'creditCards'
  | 'payables'
  | 'budgetsAndGoals'
  | 'receiptAndStatementImport'
  | 'bankAutoCapture'
  | 'monthlyComparisonChart'
  | 'dashboardWeather'
  | 'dashboardDrafts'
  | 'aiAssistant';

export type AppModulesConfig = Record<AppModuleKey, boolean>;

export interface AppDataPayload {
  version: number;
  lastUpdated: string;
  userName?: string;
  onboardingCompleted?: boolean;
  tasks: TaskItem[];
  events?: LocalCalendarEvent[];
  transactions: Transaction[];
  financialGoals: FinancialGoal[];
  budgetLimits: BudgetLimit[];
  creditCards?: CreditCardAccount[];
  customCategories?: CustomFinanceCategory[];
  draftNotes: DraftNote[];
  eventPhotos?: Record<string, DraftImageAttachment[]>;
  specialDates?: LocalSpecialDate[];
  pendingBankNotifications?: PendingBankNotification[];
  bankNotificationHistory?: BankNotificationHistoryEntry[];
  bankCaptureSettings?: BankCaptureSettings;
  scheduledValueMessages?: ScheduledValueMessage[];
  enabledModules?: AppModulesConfig;
  habits?: any[]; // Kept for backwards compatibility with existing backups
}
