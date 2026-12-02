import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import {
  acknowledgeNativeBankDecisions,
  acknowledgeNativeBankNotifications,
  cancelNativeBankNotification,
  checkBankNotificationPermission,
  consumePendingBankReview,
  fetchInstalledAndroidApps,
  fetchNativePendingBankDecisions,
  fetchNativePendingBankNotifications,
  InstalledAppInfo,
  isAndroidNotificationCaptureSupported,
  NativeBankDecision,
  NativePendingBankEvent,
  openBankNotificationSettings,
  showNativeInteractiveBankNotification,
  subscribeNativeBankDecisions,
  subscribeNativeBankNotifications,
  subscribeNativeBankReviewRequests,
  syncNativeBankCaptureConfig,
} from '../../services/bankNotificationBridge';
import { parseBankNotificationText } from '../../services/bankNotificationParser';
import { hapticImpactLight, hapticSuccess, hapticWarning } from '../../services/hapticsService';
import { NOTIFICATION_CHANNELS, sendWebNotification } from '../../services/notificationService';
import {
  buildPendingNotificationFromScheduledRule,
  evaluateDueScheduledValueMessages,
  formatLocalDateYmd,
} from '../../services/scheduledValueMessageEngine';
import {
  BankCaptureSettings,
  BankNotificationDecision,
  BankNotificationHistoryEntry,
  ManualCaptureAppRule,
  PendingBankNotification,
  ScheduledValueMessage,
  Transaction,
} from '../../types';
import {
  DEFAULT_BANK_CAPTURE_SETTINGS,
  normalizeBankCaptureSettings,
  normalizeScheduledValueMessages,
} from '../../utils/storageSanitizer';
import {
  buildBankNotificationHistoryEntry,
  partitionImmediateBankNotifications,
  resolveNativeBankDecisionsBatch,
} from '../../utils/bankQueueUtils';

const STORAGE_KEY_PENDING_BANK = 'vidaorganizada_pending_bank_v1';
const STORAGE_KEY_BANK_HISTORY = 'vidaorganizada_bank_history_v1';
const STORAGE_KEY_BANK_SIGS = 'vidaorganizada_ingested_bank_sigs_v1';
const STORAGE_KEY_APPLIED_DECISIONS = 'vidaorganizada_applied_bank_decisions_v1';
const STORAGE_KEY_CAPTURE_SETTINGS = 'vidaorganizada_bank_capture_settings_v1';
const STORAGE_KEY_SCHEDULED_VALUE_MSGS = 'vidaorganizada_scheduled_value_msgs_v1';
const BANK_DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const MAX_APPLIED_DECISION_IDS = 200;
const MAX_BANK_HISTORY_ITEMS = 200;

function loadAppliedDecisionIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_APPLIED_DECISIONS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item): item is string => typeof item === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveAppliedDecisionIds(ids: Set<string>): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_APPLIED_DECISIONS,
      JSON.stringify([...ids].slice(-MAX_APPLIED_DECISION_IDS))
    );
  } catch {
    // ignore storage errors
  }
}

interface UseBankNotificationQueueOptions {
  initialItems?: PendingBankNotification[];
  initialHistory?: BankNotificationHistoryEntry[];
  initialSettings?: BankCaptureSettings;
  initialScheduledMessages?: ScheduledValueMessage[];
  onApproveTransactions: (newTransactions: Transaction[]) => void;
}

/**
 * Gerencia a fila de notificações bancárias, Google Wallet, SMS e apps manuais no Android,
 * além de mensagens programadas com valores e revisão antes de lançar nas finanças.
 */
export function useBankNotificationQueue({
  initialItems,
  initialHistory,
  initialSettings,
  initialScheduledMessages,
  onApproveTransactions,
}: UseBankNotificationQueueOptions) {
  const bankListenerSupported = isAndroidNotificationCaptureSupported();
  const [bankListenerPermission, setBankListenerPermission] = useState<boolean>(false);
  const [installedAndroidApps, setInstalledAndroidApps] = useState<InstalledAppInfo[]>([]);
  const [reviewPendingBankId, setReviewPendingBankId] = useState<string | null>(null);

  const [pendingBankNotifications, setPendingBankNotifications] = useState<PendingBankNotification[]>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_PENDING_BANK);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignora erro de leitura
      }
      return Array.isArray(initialItems) ? initialItems : [];
    }
  );

  const [bankNotificationHistory, setBankNotificationHistory] = useState<
    BankNotificationHistoryEntry[]
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BANK_HISTORY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(0, MAX_BANK_HISTORY_ITEMS);
      }
    } catch {
      // ignora erro de leitura
    }
    return Array.isArray(initialHistory) ? initialHistory.slice(0, MAX_BANK_HISTORY_ITEMS) : [];
  });

  const [bankCaptureSettings, setBankCaptureSettingsState] = useState<BankCaptureSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CAPTURE_SETTINGS);
      if (saved) {
        return normalizeBankCaptureSettings(JSON.parse(saved));
      }
    } catch {
      // ignora erro de leitura
    }
    return normalizeBankCaptureSettings(initialSettings || DEFAULT_BANK_CAPTURE_SETTINGS);
  });

  const [scheduledValueMessages, setScheduledValueMessagesState] = useState<
    ScheduledValueMessage[]
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SCHEDULED_VALUE_MSGS);
      if (saved) {
        return normalizeScheduledValueMessages(JSON.parse(saved));
      }
    } catch {
      // ignora erro de leitura
    }
    return normalizeScheduledValueMessages(initialScheduledMessages || []);
  });

  const pendingNotificationsRef = useRef(pendingBankNotifications);
  pendingNotificationsRef.current = pendingBankNotifications;

  const captureSettingsRef = useRef(bankCaptureSettings);
  captureSettingsRef.current = bankCaptureSettings;

  const scheduledMessagesRef = useRef(scheduledValueMessages);
  scheduledMessagesRef.current = scheduledValueMessages;

  const appliedDecisionIdsRef = useRef<Set<string>>(loadAppliedDecisionIds());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PENDING_BANK, JSON.stringify(pendingBankNotifications));
    } catch {
      // ignora erro de gravação
    }
  }, [pendingBankNotifications]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_BANK_HISTORY,
        JSON.stringify(bankNotificationHistory.slice(0, MAX_BANK_HISTORY_ITEMS))
      );
    } catch {
      // ignora erro de gravação
    }
  }, [bankNotificationHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CAPTURE_SETTINGS, JSON.stringify(bankCaptureSettings));
    } catch {
      // ignora erro de gravação
    }
    if (bankListenerSupported) {
      void syncNativeBankCaptureConfig(bankCaptureSettings);
    }
  }, [bankCaptureSettings, bankListenerSupported]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_SCHEDULED_VALUE_MSGS,
        JSON.stringify(scheduledValueMessages)
      );
    } catch {
      // ignora erro de gravação
    }
  }, [scheduledValueMessages]);

  const requestReviewPendingBank = useCallback((id: string) => {
    if (id) setReviewPendingBankId(id);
  }, []);

  const consumeReviewPendingBankId = useCallback(() => {
    setReviewPendingBankId(null);
  }, []);

  const notifyInteractiveMovement = useCallback(
    (item: PendingBankNotification) => {
      const isCashback = /cashback|volta\s*pra\s*voc[eê]|retorno/i.test(
        `${item.title} ${item.rawText}`
      );

      if (bankListenerSupported) {
        void showNativeInteractiveBankNotification({
          id: item.id,
          bankName: item.bankName,
          summaryTitle: item.title,
          rawText: item.rawText,
          type: item.type,
          amount: item.amount,
          isCashback,
          sourceKind: item.sourceKind,
        });
        return;
      }

      const formatted = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      }).format(item.amount);
      const prefix = item.type === 'receita' ? '+' : '-';
      const notifTitle = isCashback
        ? `${item.bankName} • Cashback ${prefix} ${formatted}`
        : `${item.bankName} • ${item.type === 'receita' ? 'Receita' : 'Despesa'} ${prefix} ${formatted}`;

      void sendWebNotification(notifTitle, {
        body: `${item.title} — toque para revisar em Finanças.`,
        tag: `bank-pending-${item.id}`,
        channelId: NOTIFICATION_CHANNELS.FINANCE,
        targetTab: 'financas',
        extra: { pendingBankId: item.id, itemId: item.id },
        onClick: () => setReviewPendingBankId(item.id),
      });
    },
    [bankListenerSupported]
  );

  const setBankCaptureSettings = useCallback(
    (
      updater:
        | BankCaptureSettings
        | ((prev: BankCaptureSettings) => BankCaptureSettings)
    ) => {
      setBankCaptureSettingsState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        return normalizeBankCaptureSettings(next);
      });
    },
    []
  );

  const setScheduledValueMessages = useCallback(
    (
      updater:
        | ScheduledValueMessage[]
        | ((prev: ScheduledValueMessage[]) => ScheduledValueMessage[])
    ) => {
      setScheduledValueMessagesState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        return normalizeScheduledValueMessages(next);
      });
    },
    []
  );

  const recordAndCheckSignatureDuplicate = useCallback((signature: string): boolean => {
    const now = Date.now();
    try {
      const raw = localStorage.getItem(STORAGE_KEY_BANK_SIGS);
      const parsed: Record<string, number> = raw ? JSON.parse(raw) : {};
      const cleaned: Record<string, number> = {};
      for (const [k, ts] of Object.entries(parsed)) {
        if (typeof ts === 'number' && now - ts < BANK_DEDUPE_WINDOW_MS) {
          cleaned[k] = ts;
        }
      }
      if (cleaned[signature]) {
        localStorage.setItem(STORAGE_KEY_BANK_SIGS, JSON.stringify(cleaned));
        return true;
      }
      cleaned[signature] = now;
      localStorage.setItem(STORAGE_KEY_BANK_SIGS, JSON.stringify(cleaned));
      return false;
    } catch {
      return false;
    }
  }, []);

  const ingestNativeEvents = useCallback(
    (events: NativePendingBankEvent[]) => {
      if (!events.length) return;
      const cfg = captureSettingsRef.current;
      const newItems: PendingBankNotification[] = [];

      events.forEach((evt) => {
        if (evt.id && appliedDecisionIdsRef.current.has(evt.id)) return;
        const isManualOrSms = evt.sourceKind === 'manual_app' || evt.sourceKind === 'sms';
        const parsed = parseBankNotificationText({
          rawText: evt.text || '',
          title: evt.title,
          bankName: evt.bankName,
          packageName: evt.packageName,
          sourceKind: evt.sourceKind,
          timestamp: evt.timestamp,
          source: 'android',
          allowAmbiguous: isManualOrSms,
          includeScheduledMessages: cfg.captureScheduledMessagesEnabled,
        });
        if (!parsed) return;
        if (recordAndCheckSignatureDuplicate(parsed.signature)) return;
        newItems.push({
          ...parsed,
          id: evt.id || `bn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        });
      });

      if (newItems.length > 0) {
        setPendingBankNotifications((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const existingSigs = new Set(prev.map((item) => item.signature));
          const uniqueIncoming = newItems.filter(
            (item) =>
              !existingIds.has(item.id) &&
              !existingSigs.has(item.signature) &&
              !appliedDecisionIdsRef.current.has(item.id)
          );
          return uniqueIncoming.length > 0 ? [...uniqueIncoming, ...prev] : prev;
        });
      }
    },
    [recordAndCheckSignatureDuplicate]
  );

  const applyNativeDecisions = useCallback(
    (decisions: NativeBankDecision[]) => {
      if (!decisions.length) return;

      const result = resolveNativeBankDecisionsBatch({
        decisions,
        pendingItems: pendingNotificationsRef.current,
        processedDecisionIds: appliedDecisionIdsRef.current,
        includeScheduledMessages: captureSettingsRef.current.captureScheduledMessagesEnabled,
      });

      appliedDecisionIdsRef.current = result.updatedProcessedIds;
      saveAppliedDecisionIds(result.updatedProcessedIds);

      if (result.approvedTransactions.length > 0) {
        hapticSuccess();
        onApproveTransactions(result.approvedTransactions);
      }

      if (result.historyEntries.length > 0) {
        setBankNotificationHistory((prev) =>
          [...result.historyEntries, ...prev].slice(0, MAX_BANK_HISTORY_ITEMS)
        );
      }

      if (result.removedPendingIds.size > 0) {
        setPendingBankNotifications((prev) =>
          prev.filter((item) => !result.removedPendingIds.has(item.id))
        );
      }

      if (result.acknowledgedDecisionIds.length > 0) {
        void acknowledgeNativeBankDecisions(result.acknowledgedDecisionIds);
      }
    },
    [onApproveTransactions]
  );

  const checkDueScheduledMessages = useCallback(() => {
    const current = scheduledMessagesRef.current;
    if (!current.length) return;
    const now = new Date();
    const { dueMatches, updatedRules, changed } = evaluateDueScheduledValueMessages(current, now);
    if (!changed || dueMatches.length === 0) return;

    setScheduledValueMessagesState(updatedRules);
    const items = dueMatches.map((m) =>
      buildPendingNotificationFromScheduledRule(m.rule, m.occurrenceDate, now.getTime())
    );

    const existingSigs = new Set(pendingNotificationsRef.current.map((item) => item.signature));
    const uniqueItems = items.filter((item) => !existingSigs.has(item.signature));

    if (uniqueItems.length > 0) {
      setPendingBankNotifications((prev) => {
        const sigs = new Set(prev.map((item) => item.signature));
        const filtered = uniqueItems.filter((item) => !sigs.has(item.signature));
        return filtered.length > 0 ? [...filtered, ...prev] : prev;
      });
      uniqueItems.forEach((item) => notifyInteractiveMovement(item));
    }
  }, [notifyInteractiveMovement]);

  useEffect(() => {
    checkDueScheduledMessages();
    const timer = window.setInterval(checkDueScheduledMessages, 60_000);
    return () => window.clearInterval(timer);
  }, [checkDueScheduledMessages]);

  const refreshBankListenerPermission = useCallback(async (): Promise<boolean> => {
    if (!bankListenerSupported) {
      setBankListenerPermission(false);
      return false;
    }
    const granted = await checkBankNotificationPermission();
    setBankListenerPermission(granted);
    return granted;
  }, [bankListenerSupported]);

  const openBankListenerSettings = useCallback(async () => {
    await openBankNotificationSettings();
  }, []);

  const loadInstalledAndroidApps = useCallback(async (): Promise<InstalledAppInfo[]> => {
    if (!bankListenerSupported) return [];
    const apps = await fetchInstalledAndroidApps();
    setInstalledAndroidApps(apps);
    return apps;
  }, [bankListenerSupported]);

  const syncNativeBankNotifications = useCallback(async () => {
    if (!bankListenerSupported) return;

    const pending = await fetchNativePendingBankNotifications();
    if (pending.length > 0) {
      ingestNativeEvents(pending);
      const ids = pending.map((p) => p.id).filter(Boolean);
      await acknowledgeNativeBankNotifications(ids);
    }

    const decisions = await fetchNativePendingBankDecisions();
    if (decisions.length > 0) {
      applyNativeDecisions(decisions);
    }

    const reviewReq = await consumePendingBankReview();
    if (reviewReq?.pendingId) {
      if (reviewReq.event) {
        ingestNativeEvents([reviewReq.event]);
      }
      setReviewPendingBankId(reviewReq.pendingId);
    }
  }, [applyNativeDecisions, bankListenerSupported, ingestNativeEvents]);

  useEffect(() => {
    if (!bankListenerSupported) return;

    let active = true;
    let removeNativeListener: (() => void) | null = null;
    let removeDecisionListener: (() => void) | null = null;
    let removeReviewListener: (() => void) | null = null;
    let appStateHandle: { remove: () => Promise<void> } | null = null;

    void refreshBankListenerPermission();
    void syncNativeBankCaptureConfig(captureSettingsRef.current);
    void syncNativeBankNotifications();

    subscribeNativeBankNotifications((event) => {
      if (!active) return;
      ingestNativeEvents([event]);
      if (event.id) {
        void acknowledgeNativeBankNotifications([event.id]);
      }
    }).then((unsub) => {
      if (active) {
        removeNativeListener = unsub;
      } else if (unsub) {
        unsub();
      }
    });

    subscribeNativeBankDecisions((decision) => {
      if (!active) return;
      applyNativeDecisions([decision]);
    }).then((unsub) => {
      if (active) {
        removeDecisionListener = unsub;
      } else if (unsub) {
        unsub();
      }
    });

    subscribeNativeBankReviewRequests((request) => {
      if (!active) return;
      if (request.event) {
        ingestNativeEvents([request.event]);
      }
      if (request.pendingId) {
        setReviewPendingBankId(request.pendingId);
      }
    }).then((unsub) => {
      if (active) {
        removeReviewListener = unsub;
      } else if (unsub) {
        unsub();
      }
    });

    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive && active) {
        void refreshBankListenerPermission();
        void syncNativeBankNotifications();
        checkDueScheduledMessages();
      }
    }).then((handle) => {
      appStateHandle = handle;
    });

    return () => {
      active = false;
      if (removeNativeListener) removeNativeListener();
      if (removeDecisionListener) removeDecisionListener();
      if (removeReviewListener) removeReviewListener();
      if (appStateHandle) appStateHandle.remove().catch(() => {});
    };
  }, [
    applyNativeDecisions,
    bankListenerSupported,
    checkDueScheduledMessages,
    ingestNativeEvents,
    refreshBankListenerPermission,
    syncNativeBankNotifications,
  ]);

  const enqueueParsedBankText = useCallback(
    (
      rawText: string,
      bankName?: string,
      options?: { includeScheduledMessages?: boolean; sourceKind?: PendingBankNotification['sourceKind'] }
    ): PendingBankNotification | null => {
      const includeScheduled =
        options?.includeScheduledMessages ??
        captureSettingsRef.current.captureScheduledMessagesEnabled;

      const parsed = parseBankNotificationText({
        rawText,
        bankName,
        source: 'manual',
        sourceKind: options?.sourceKind || 'manual_paste',
        allowAmbiguous: true,
        includeScheduledMessages: includeScheduled,
      });
      if (!parsed) return null;

      const item: PendingBankNotification = {
        ...parsed,
        id: `bn-manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      hapticImpactLight();
      setPendingBankNotifications((prev) => [item, ...prev]);
      notifyInteractiveMovement(item);
      return item;
    },
    [notifyInteractiveMovement]
  );

  const updateBankCaptureSettings = useCallback(
    (patch: Partial<Omit<BankCaptureSettings, 'manualApps'>>) => {
      hapticImpactLight();
      setBankCaptureSettings((prev) => ({ ...prev, ...patch }));
    },
    [setBankCaptureSettings]
  );

  const addManualCaptureApp = useCallback(
    (packageName: string, label: string) => {
      const cleanPkg = packageName.trim();
      const cleanLabel = label.trim() || cleanPkg;
      if (!cleanPkg) return;
      hapticImpactLight();
      setBankCaptureSettings((prev) => {
        const exists = prev.manualApps.some((a) => a.packageName === cleanPkg);
        if (exists) {
          return {
            ...prev,
            manualApps: prev.manualApps.map((a) =>
              a.packageName === cleanPkg ? { ...a, label: cleanLabel, enabled: true } : a
            ),
          };
        }
        const nextRule: ManualCaptureAppRule = {
          packageName: cleanPkg,
          label: cleanLabel,
          enabled: true,
          addedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          manualApps: [nextRule, ...prev.manualApps],
        };
      });
    },
    [setBankCaptureSettings]
  );

  const toggleManualCaptureApp = useCallback(
    (packageName: string) => {
      hapticImpactLight();
      setBankCaptureSettings((prev) => ({
        ...prev,
        manualApps: prev.manualApps.map((a) =>
          a.packageName === packageName ? { ...a, enabled: !a.enabled } : a
        ),
      }));
    },
    [setBankCaptureSettings]
  );

  const removeManualCaptureApp = useCallback(
    (packageName: string) => {
      hapticWarning();
      setBankCaptureSettings((prev) => ({
        ...prev,
        manualApps: prev.manualApps.filter((a) => a.packageName !== packageName),
      }));
    },
    [setBankCaptureSettings]
  );

  const addScheduledValueMessage = useCallback(
    (
      input: Omit<ScheduledValueMessage, 'id' | 'createdAt' | 'lastTriggeredKey'>
    ): ScheduledValueMessage => {
      const item: ScheduledValueMessage = {
        ...input,
        id: `svm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      hapticSuccess();
      setScheduledValueMessages((prev) => [item, ...prev]);
      return item;
    },
    [setScheduledValueMessages]
  );

  const toggleScheduledValueMessage = useCallback(
    (id: string) => {
      hapticImpactLight();
      setScheduledValueMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
      );
    },
    [setScheduledValueMessages]
  );

  const deleteScheduledValueMessage = useCallback(
    (id: string) => {
      hapticWarning();
      setScheduledValueMessages((prev) => prev.filter((m) => m.id !== id));
    },
    [setScheduledValueMessages]
  );

  const triggerScheduledValueMessageNow = useCallback(
    (id: string): PendingBankNotification | null => {
      const target = scheduledMessagesRef.current.find((m) => m.id === id);
      if (!target) return null;
      const now = new Date();
      const pendingItem = buildPendingNotificationFromScheduledRule(
        target,
        formatLocalDateYmd(now),
        now.getTime()
      );
      hapticImpactLight();
      setPendingBankNotifications((prev) => [pendingItem, ...prev]);
      notifyInteractiveMovement(pendingItem);
      return pendingItem;
    },
    [notifyInteractiveMovement]
  );

  const approvePendingBankNotification = useCallback(
    (
      id: string,
      overrides?: Partial<Omit<Transaction, 'id'>>,
      explicitDecision?: BankNotificationDecision
    ) => {
      const target = pendingNotificationsRef.current.find((item) => item.id === id);
      if (!target) return;

      const newTx: Transaction = {
        id: 'tx-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        type: overrides?.type ?? target.type,
        title: overrides?.title ?? target.title,
        amount: overrides?.amount ?? target.amount,
        category: overrides?.category ?? target.category,
        date: overrides?.date ?? target.date,
        paymentMethod: overrides?.paymentMethod ?? target.paymentMethod,
        notes: overrides?.notes ?? `Origem: ${target.bankName}`,
        recurring: overrides?.recurring ?? false,
      };

      appliedDecisionIdsRef.current.add(id);
      saveAppliedDecisionIds(appliedDecisionIdsRef.current);

      const historyEntry = buildBankNotificationHistoryEntry(
        target,
        explicitDecision || (overrides ? 'edited' : 'approved'),
        overrides
      );
      setBankNotificationHistory((prev) => [historyEntry, ...prev].slice(0, MAX_BANK_HISTORY_ITEMS));

      hapticSuccess();
      onApproveTransactions([newTx]);
      setPendingBankNotifications((prev) => prev.filter((item) => item.id !== id));
      if (bankListenerSupported) {
        void cancelNativeBankNotification(id);
      }
    },
    [bankListenerSupported, onApproveTransactions]
  );

  const approveAllPendingBankNotifications = useCallback(() => {
    const { immediateItems, remainingItems, transactions } = partitionImmediateBankNotifications(
      pendingNotificationsRef.current
    );
    if (transactions.length === 0) return;

    const historyEntries = immediateItems.map((item) =>
      buildBankNotificationHistoryEntry(item, 'approved')
    );
    setBankNotificationHistory((prev) => [...historyEntries, ...prev].slice(0, MAX_BANK_HISTORY_ITEMS));

    immediateItems.forEach((item) => {
      appliedDecisionIdsRef.current.add(item.id);
      if (bankListenerSupported) {
        void cancelNativeBankNotification(item.id);
      }
    });
    saveAppliedDecisionIds(appliedDecisionIdsRef.current);

    hapticSuccess();
    onApproveTransactions(transactions);
    setPendingBankNotifications(remainingItems);
  }, [bankListenerSupported, onApproveTransactions]);

  const dismissPendingBankNotification = useCallback(
    (id: string) => {
      const target = pendingNotificationsRef.current.find((item) => item.id === id);
      if (target) {
        const entry = buildBankNotificationHistoryEntry(target, 'dismissed');
        setBankNotificationHistory((prev) => [entry, ...prev].slice(0, MAX_BANK_HISTORY_ITEMS));
      }
      appliedDecisionIdsRef.current.add(id);
      saveAppliedDecisionIds(appliedDecisionIdsRef.current);
      hapticImpactLight();
      setPendingBankNotifications((prev) => prev.filter((item) => item.id !== id));
      if (bankListenerSupported) {
        void cancelNativeBankNotification(id);
      }
    },
    [bankListenerSupported]
  );

  const clearPendingBankNotifications = useCallback(() => {
    const current = pendingNotificationsRef.current;
    if (current.length > 0) {
      const entries = current.map((item) => buildBankNotificationHistoryEntry(item, 'dismissed'));
      setBankNotificationHistory((prev) => [...entries, ...prev].slice(0, MAX_BANK_HISTORY_ITEMS));
    }
    current.forEach((item) => {
      appliedDecisionIdsRef.current.add(item.id);
      if (bankListenerSupported) {
        void cancelNativeBankNotification(item.id);
      }
    });
    saveAppliedDecisionIds(appliedDecisionIdsRef.current);
    hapticWarning();
    setPendingBankNotifications([]);
  }, [bankListenerSupported]);

  const removeBankHistoryEntry = useCallback((id: string) => {
    setBankNotificationHistory((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const clearBankHistory = useCallback(() => {
    setBankNotificationHistory([]);
  }, []);

  return {
    pendingBankNotifications,
    setPendingBankNotifications,
    bankNotificationHistory,
    setBankNotificationHistory,
    removeBankHistoryEntry,
    clearBankHistory,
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
    setBankCaptureSettings,
    updateBankCaptureSettings,
    addManualCaptureApp,
    toggleManualCaptureApp,
    removeManualCaptureApp,
    installedAndroidApps,
    loadInstalledAndroidApps,
    scheduledValueMessages,
    setScheduledValueMessages,
    addScheduledValueMessage,
    toggleScheduledValueMessage,
    deleteScheduledValueMessage,
    triggerScheduledValueMessageNow,
    reviewPendingBankId,
    requestReviewPendingBank,
    consumeReviewPendingBankId,
  };
}
