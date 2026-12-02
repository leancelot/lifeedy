import { NativeBankDecision } from '../services/bankNotificationBridge';
import { parseBankNotificationText } from '../services/bankNotificationParser';
import {
  BankNotificationDecision,
  BankNotificationHistoryEntry,
  PendingBankNotification,
  Transaction,
} from '../types';

export interface BatchApprovePartition {
  immediateItems: PendingBankNotification[];
  remainingItems: PendingBankNotification[];
  transactions: Transaction[];
}

export function buildBankNotificationHistoryEntry(
  item: PendingBankNotification,
  decision: BankNotificationDecision,
  overrides?: Partial<Omit<Transaction, 'id'>>,
  decidedAtIso = new Date().toISOString()
): BankNotificationHistoryEntry {
  return {
    id: `bnh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    pendingId: item.id,
    bankName: item.bankName,
    packageName: item.packageName,
    title: overrides?.title ?? item.title,
    rawText: item.rawText,
    amount: overrides?.amount ?? item.amount,
    type: overrides?.type ?? item.type,
    category: overrides?.category ?? item.category,
    paymentMethod: overrides?.paymentMethod ?? item.paymentMethod,
    date: overrides?.date ?? item.date,
    receivedAt: item.receivedAt,
    decidedAt: decidedAtIso,
    decision,
    source: item.source,
    sourceKind: item.sourceKind,
  };
}

export function partitionImmediateBankNotifications(
  items: PendingBankNotification[],
  nowBase = Date.now()
): BatchApprovePartition {
  const immediateItems = items.filter((item) => !item.isScheduled);
  const remainingItems = items.filter((item) => Boolean(item.isScheduled));

  const transactions: Transaction[] = immediateItems.map((item, idx) => ({
    id: `tx-${nowBase}-${idx}-${Math.random().toString(36).substring(2, 5)}`,
    type: item.type,
    title: item.title,
    amount: item.amount,
    category: item.category,
    date: item.date,
    paymentMethod: item.paymentMethod,
    notes: `Origem: ${item.bankName}`,
    recurring: false,
  }));

  return { immediateItems, remainingItems, transactions };
}

export interface BankDecisionBatchResult {
  approvedTransactions: Transaction[];
  historyEntries: BankNotificationHistoryEntry[];
  removedPendingIds: Set<string>;
  acknowledgedDecisionIds: string[];
  updatedProcessedIds: Set<string>;
}

export function resolveNativeBankDecisionsBatch(params: {
  decisions: NativeBankDecision[];
  pendingItems: PendingBankNotification[];
  processedDecisionIds: Set<string>;
  includeScheduledMessages: boolean;
  nowBase?: number;
}): BankDecisionBatchResult {
  const {
    decisions,
    pendingItems,
    processedDecisionIds,
    includeScheduledMessages,
    nowBase = Date.now(),
  } = params;

  const approvedTransactions: Transaction[] = [];
  const historyEntries: BankNotificationHistoryEntry[] = [];
  const removedPendingIds = new Set<string>();
  const acknowledgedDecisionIds: string[] = [];
  const updatedProcessedIds = new Set<string>(processedDecisionIds);
  const decidedAtIso = new Date(nowBase).toISOString();

  decisions.forEach((decision, idx) => {
    if (!decision?.id) return;
    acknowledgedDecisionIds.push(decision.id);
    removedPendingIds.add(decision.id);

    if (updatedProcessedIds.has(decision.id)) {
      return;
    }
    updatedProcessedIds.add(decision.id);

    let target: PendingBankNotification | null =
      pendingItems.find((item) => item.id === decision.id) || null;

    if (!target && decision.event) {
      const evt = decision.event;
      const isAmbiguousSource =
        evt.sourceKind === 'manual_app' ||
        evt.sourceKind === 'sms' ||
        evt.sourceKind === 'scheduled_rule';

      const parsed = parseBankNotificationText({
        rawText: evt.text || '',
        title: evt.title,
        bankName: evt.bankName,
        packageName: evt.packageName,
        sourceKind: evt.sourceKind,
        timestamp: evt.timestamp,
        source: 'android',
        allowAmbiguous: isAmbiguousSource,
        includeScheduledMessages,
      });

      if (parsed) {
        target = {
          ...parsed,
          id: decision.id,
        };
      }
    }

    if (decision.action !== 'approve') {
      if (target) {
        historyEntries.push(
          buildBankNotificationHistoryEntry(target, 'dismissed', undefined, decidedAtIso)
        );
      }
      return;
    }

    if (!target) return;

    historyEntries.push(
      buildBankNotificationHistoryEntry(target, 'approved', undefined, decidedAtIso)
    );

    approvedTransactions.push({
      id: `tx-notif-${nowBase}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      type: target.type,
      title: target.title,
      amount: target.amount,
      category: target.category,
      date: target.date,
      paymentMethod: target.paymentMethod,
      notes: `Origem: ${target.bankName}`,
      recurring: false,
    });
  });

  return {
    approvedTransactions,
    historyEntries,
    removedPendingIds,
    acknowledgedDecisionIds,
    updatedProcessedIds,
  };
}
