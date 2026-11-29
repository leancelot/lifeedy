import { Capacitor, registerPlugin } from '@capacitor/core';
import { BankCaptureSourceKind, ManualCaptureAppRule, TransactionType } from '../types';

export interface NativePendingBankEvent {
  id: string;
  packageName: string;
  bankName: string;
  sourceKind?: BankCaptureSourceKind;
  title: string;
  text: string;
  timestamp: number;
}

export interface NativeBankDecision {
  id: string;
  action: 'approve' | 'dismiss';
  resolvedAt: number;
  event?: NativePendingBankEvent;
}

export interface NativeBankReviewRequest {
  pendingId: string;
  event?: NativePendingBankEvent;
}

export interface InstalledAppInfo {
  packageName: string;
  label: string;
  isBuiltInBank: boolean;
  isWallet: boolean;
  isSms: boolean;
}

export interface NativeCaptureConfig {
  captureBanksEnabled: boolean;
  captureWalletEnabled: boolean;
  captureSmsEnabled: boolean;
  captureScheduledMessagesEnabled: boolean;
  manualApps: Array<{
    packageName: string;
    label: string;
    enabled: boolean;
  }>;
}

interface BankNotificationListenerPlugin {
  isPermissionGranted(): Promise<{ granted: boolean }>;
  openNotificationAccessSettings(): Promise<void>;
  getPendingNotifications(): Promise<{ notifications: NativePendingBankEvent[] }>;
  clearPendingNotifications(options?: { ids?: string[] }): Promise<void>;
  getPendingDecisions(): Promise<{ decisions: NativeBankDecision[] }>;
  clearPendingDecisions(options?: { ids?: string[] }): Promise<void>;
  consumePendingReview(): Promise<{ pendingId?: string; event?: NativePendingBankEvent }>;
  showInteractiveNotification(options: {
    id: string;
    bankName: string;
    summaryTitle: string;
    rawText: string;
    type: TransactionType;
    amount: number;
    isCashback?: boolean;
    sourceKind?: BankCaptureSourceKind;
  }): Promise<void>;
  cancelBankNotification(options: { id: string }): Promise<void>;
  getCaptureConfig(): Promise<NativeCaptureConfig>;
  setCaptureConfig(config: NativeCaptureConfig): Promise<{ saved: boolean }>;
  getInstalledApps(): Promise<{ apps: InstalledAppInfo[] }>;
  addListener(
    eventName: 'bankNotificationReceived',
    listenerFunc: (event: NativePendingBankEvent) => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'bankNotificationDecision',
    listenerFunc: (decision: NativeBankDecision) => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'bankNotificationReviewRequested',
    listenerFunc: (request: NativeBankReviewRequest) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const BankNotificationListener = registerPlugin<BankNotificationListenerPlugin>(
  'BankNotificationListener'
);

export function isAndroidNotificationCaptureSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function checkBankNotificationPermission(): Promise<boolean> {
  if (!isAndroidNotificationCaptureSupported()) return false;
  try {
    const res = await BankNotificationListener.isPermissionGranted();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function openBankNotificationSettings(): Promise<void> {
  if (!isAndroidNotificationCaptureSupported()) return;
  try {
    await BankNotificationListener.openNotificationAccessSettings();
  } catch {
    // ignore
  }
}

export async function fetchNativePendingBankNotifications(): Promise<NativePendingBankEvent[]> {
  if (!isAndroidNotificationCaptureSupported()) return [];
  try {
    const res = await BankNotificationListener.getPendingNotifications();
    return Array.isArray(res?.notifications) ? res.notifications : [];
  } catch {
    return [];
  }
}

export async function acknowledgeNativeBankNotifications(ids?: string[]): Promise<void> {
  if (!isAndroidNotificationCaptureSupported()) return;
  try {
    await BankNotificationListener.clearPendingNotifications(ids ? { ids } : undefined);
  } catch {
    // ignore
  }
}

export async function subscribeNativeBankNotifications(
  onEvent: (event: NativePendingBankEvent) => void
): Promise<(() => void) | null> {
  if (!isAndroidNotificationCaptureSupported()) return null;
  try {
    const handle = await BankNotificationListener.addListener('bankNotificationReceived', onEvent);
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}

export async function fetchNativePendingBankDecisions(): Promise<NativeBankDecision[]> {
  if (!isAndroidNotificationCaptureSupported()) return [];
  try {
    const res = await BankNotificationListener.getPendingDecisions();
    return Array.isArray(res?.decisions) ? res.decisions : [];
  } catch {
    return [];
  }
}

export async function acknowledgeNativeBankDecisions(ids?: string[]): Promise<void> {
  if (!isAndroidNotificationCaptureSupported()) return;
  try {
    await BankNotificationListener.clearPendingDecisions(ids ? { ids } : undefined);
  } catch {
    // ignore
  }
}

export async function subscribeNativeBankDecisions(
  onDecision: (decision: NativeBankDecision) => void
): Promise<(() => void) | null> {
  if (!isAndroidNotificationCaptureSupported()) return null;
  try {
    const handle = await BankNotificationListener.addListener(
      'bankNotificationDecision',
      onDecision
    );
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}

export async function consumePendingBankReview(): Promise<NativeBankReviewRequest | null> {
  if (!isAndroidNotificationCaptureSupported()) return null;
  try {
    const res = await BankNotificationListener.consumePendingReview();
    if (res?.pendingId) {
      return { pendingId: res.pendingId, event: res.event };
    }
    return null;
  } catch {
    return null;
  }
}

export async function subscribeNativeBankReviewRequests(
  onReview: (request: NativeBankReviewRequest) => void
): Promise<(() => void) | null> {
  if (!isAndroidNotificationCaptureSupported()) return null;
  try {
    const handle = await BankNotificationListener.addListener(
      'bankNotificationReviewRequested',
      onReview
    );
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}

export async function showNativeInteractiveBankNotification(options: {
  id: string;
  bankName: string;
  summaryTitle: string;
  rawText: string;
  type: TransactionType;
  amount: number;
  isCashback?: boolean;
  sourceKind?: BankCaptureSourceKind;
}): Promise<boolean> {
  if (!isAndroidNotificationCaptureSupported()) return false;
  try {
    await BankNotificationListener.showInteractiveNotification(options);
    return true;
  } catch {
    return false;
  }
}

export async function cancelNativeBankNotification(id: string): Promise<void> {
  if (!isAndroidNotificationCaptureSupported() || !id) return;
  try {
    await BankNotificationListener.cancelBankNotification({ id });
  } catch {
    // ignore
  }
}

export async function syncNativeBankCaptureConfig(config: {
  captureBanksEnabled: boolean;
  captureWalletEnabled: boolean;
  captureSmsEnabled: boolean;
  captureScheduledMessagesEnabled: boolean;
  manualApps: ManualCaptureAppRule[];
}): Promise<boolean> {
  if (!isAndroidNotificationCaptureSupported()) return false;
  try {
    const res = await BankNotificationListener.setCaptureConfig({
      captureBanksEnabled: config.captureBanksEnabled,
      captureWalletEnabled: config.captureWalletEnabled,
      captureSmsEnabled: config.captureSmsEnabled,
      captureScheduledMessagesEnabled: config.captureScheduledMessagesEnabled,
      manualApps: config.manualApps.map((app) => ({
        packageName: app.packageName,
        label: app.label,
        enabled: app.enabled,
      })),
    });
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function fetchInstalledAndroidApps(): Promise<InstalledAppInfo[]> {
  if (!isAndroidNotificationCaptureSupported()) return [];
  try {
    const res = await BankNotificationListener.getInstalledApps();
    return Array.isArray(res?.apps) ? res.apps : [];
  } catch {
    return [];
  }
}
