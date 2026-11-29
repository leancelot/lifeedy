/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Fingerprint, Lock } from 'lucide-react';
import { notifyNativeAppReady, syncNativeSystemBars } from './services/systemAppearanceBridge';
import { initKeyboardViewportAdapter } from './services/keyboardAdapter';
import { authenticateFinanceAccess, isBiometricSupportedOnPlatform } from './services/biometricLockBridge';
import { hapticImpactLight, hapticSuccess } from './services/hapticsService';
import {
  addIncomingFileListener,
  consumePendingIncomingFile,
  IncomingFilePayload,
} from './services/appHealthBridge';
import { AppProvider, useFinance, usePlanner, useWorkspace } from './context/AppContext';
import { BackNavigationProvider, useBackNavigation } from './context/BackNavigationContext';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { DashboardView } from './components/Dashboard/DashboardView';
import { QuickActionFab } from './components/Common/QuickActionFab';
import { ToastUndo } from './components/Common/ToastUndo';
import { InAppUpdateBanner } from './components/Common/InAppUpdateBanner';
import { NetworkStatusBanner } from './components/Common/NetworkStatusBanner';
import { lazyWithRetry } from './utils/lazyWithRetry';
import {
  QuickTourTarget,
  hasCompletedQuickTour,
  markQuickTourCompleted,
} from './constants/quickTourSteps';
import type { SettingsCategoryTab } from './components/Account/AccountSettingsModal';
import type { QuickCreateTab } from './components/Common/QuickCreateModal';

const AgendaTasksView = lazyWithRetry(
  () => import('./components/Agenda/AgendaTasksView').then((m) => ({ default: m.AgendaTasksView })),
  'agenda-view'
);
const FinanceView = lazyWithRetry(
  () => import('./components/Finance/FinanceView').then((m) => ({ default: m.FinanceView })),
  'finance-view'
);
const AccountSettingsModal = lazyWithRetry(
  () => import('./components/Account/AccountSettingsModal').then((m) => ({ default: m.AccountSettingsModal })),
  'account-modal'
);
const NotificationCenterModal = lazyWithRetry(
  () => import('./components/Notifications/NotificationCenterModal').then((m) => ({ default: m.NotificationCenterModal })),
  'notifications-modal'
);
const QuickTourModal = lazyWithRetry(
  () => import('./components/Common/QuickTourModal').then((m) => ({ default: m.QuickTourModal })),
  'quick-tour-modal'
);
const OnboardingView = lazyWithRetry(
  () => import('./components/Onboarding/OnboardingView').then((m) => ({ default: m.OnboardingView })),
  'onboarding-view'
);
const StartFromScratchModal = lazyWithRetry(
  () => import('./components/Backup/BackupModals').then((m) => ({ default: m.StartFromScratchModal })),
  'start-from-scratch-modal'
);
const IncomingFileCoordinator = lazyWithRetry(
  () => import('./components/Backup/BackupModals').then((m) => ({ default: m.IncomingFileCoordinator })),
  'incoming-file-coordinator'
);
const GlobalSearchModal = lazyWithRetry(
  () => import('./components/Common/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })),
  'global-search-modal'
);
const QuickCreateModal = lazyWithRetry(
  () => import('./components/Common/QuickCreateModal').then((m) => ({ default: m.QuickCreateModal })),
  'quick-create-modal'
);
const MobileGoogleAuthBridge = lazyWithRetry(
  () => import('./components/Auth/MobileGoogleAuthBridge').then((m) => ({ default: m.MobileGoogleAuthBridge })),
  'mobile-google-auth-bridge'
);
const AIAssistantModal = lazyWithRetry(
  () => import('./components/AIAssistant/AIAssistantModal').then((m) => ({ default: m.AIAssistantModal })),
  'ai-assistant-modal'
);

const TabLoadingFallback: React.FC = () => (
  <div className="max-w-6xl mx-auto space-y-5 pb-16 animate-pulse" aria-busy="true">
    <div className="space-y-2 pt-1">
      <div className="h-7 w-52 rounded-xl bg-zinc-200/70 dark:bg-zinc-800" />
      <div className="h-4 w-72 rounded-lg bg-zinc-200/50 dark:bg-zinc-800/70" />
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="h-24 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800" />
      <div className="h-24 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800" />
      <div className="h-24 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hidden lg:block" />
      <div className="h-24 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hidden lg:block" />
    </div>
    <div className="h-56 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800" />
  </div>
);

const MainApp: React.FC = () => {
  const { onboardingCompleted, theme } = useWorkspace();
  const {
    financeLockEnabled,
    reviewPendingBankId,
    requestReviewPendingBank,
    consumeReviewPendingBankId,
  } = useFinance();
  const { pendingNotificationTarget, consumeNotificationTarget } = usePlanner();
  const backNavigation = useBackNavigation();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [agendaQuickOpen, setAgendaQuickOpen] = useState<'task' | 'event' | null>(null);
  const [financeQuickOpen, setFinanceQuickOpen] = useState<
    'new-transaction' | 'scan-receipt' | 'scan-qr' | 'bank-sources' | null
  >(null);
  const [quickDraftFocusToken, setQuickDraftFocusToken] = useState(0);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountInitialTab, setAccountInitialTab] = useState<SettingsCategoryTab>('general');
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [isAssistantModalOpen, setIsAssistantModalOpen] = useState(false);
  const [sharedReceiptFile, setSharedReceiptFile] = useState<File | null>(null);
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickCreateInitialTab, setQuickCreateInitialTab] = useState<QuickCreateTab>('task');
  const [quickCreateFeedback, setQuickCreateFeedback] = useState<{
    text: string;
    targetTab?: 'dashboard' | 'agenda' | 'financas';
  } | null>(null);
  const quickFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [quickTourDone, setQuickTourDone] = useState<boolean>(() => hasCompletedQuickTour());
  const [isQuickTourOpen, setIsQuickTourOpen] = useState(false);
  const prevOnboardingRef = useRef<boolean>(onboardingCompleted);

  const openQuickCreateForTab = useCallback(
    (tabOverride?: QuickCreateTab) => {
      const resolvedTab: QuickCreateTab =
        tabOverride ||
        (currentTab === 'financas'
          ? 'transaction'
          : currentTab === 'agenda'
            ? 'task'
            : 'task');
      setQuickCreateInitialTab(resolvedTab);
      setIsQuickCreateOpen(true);
    },
    [currentTab]
  );

  const showQuickCreateFeedback = useCallback(
    (text: string, targetTab?: 'dashboard' | 'agenda' | 'financas') => {
      setQuickCreateFeedback({ text, targetTab });
      if (quickFeedbackTimerRef.current) {
        clearTimeout(quickFeedbackTimerRef.current);
      }
      quickFeedbackTimerRef.current = setTimeout(() => {
        quickFeedbackTimerRef.current = null;
        setQuickCreateFeedback(null);
      }, 3600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (quickFeedbackTimerRef.current) {
        clearTimeout(quickFeedbackTimerRef.current);
      }
    };
  }, []);

  // Finance biometric gate state (locked when enabled until verified in active foreground session)
  const biometricNative = isBiometricSupportedOnPlatform();
  const [isFinanceUnlocked, setIsFinanceUnlocked] = useState<boolean>(() => !financeLockEnabled || !biometricNative);
  const [isUnlockingFinance, setIsUnlockingFinance] = useState<boolean>(false);
  const [financeUnlockError, setFinanceUnlockError] = useState<string | null>(null);
  const autoPromptedTabRef = useRef<boolean>(false);

  // Inicia automaticamente o tour de 4 etapas logo após concluir o onboarding inicial
  useEffect(() => {
    const wasIncomplete = !prevOnboardingRef.current;
    prevOnboardingRef.current = onboardingCompleted;
    if (wasIncomplete && onboardingCompleted && !hasCompletedQuickTour()) {
      setIsQuickTourOpen(true);
    }
  }, [onboardingCompleted]);

  const finishQuickTour = useCallback((navigateTo?: QuickTourTarget) => {
    markQuickTourCompleted();
    setQuickTourDone(true);
    setIsQuickTourOpen(false);
    if (navigateTo === 'settings') {
      setAccountInitialTab('general');
      setIsAccountModalOpen(true);
    } else if (navigateTo) {
      setCurrentTab(navigateTo);
    }
  }, []);

  // Sync unlock state if user toggles setting
  useEffect(() => {
    if (!financeLockEnabled || !biometricNative) {
      setIsFinanceUnlocked(true);
      setFinanceUnlockError(null);
    } else {
      // Keep current unlock if toggled inside Settings; lock again on next background or if currently closed
      setIsFinanceUnlocked(false);
    }
  }, [financeLockEnabled, biometricNative]);

  const requestFinanceUnlock = useCallback(async () => {
    if (!financeLockEnabled || !biometricNative) {
      setIsFinanceUnlocked(true);
      return;
    }
    setIsUnlockingFinance(true);
    setFinanceUnlockError(null);
    try {
      const result = await authenticateFinanceAccess();
      if (result.authenticated) {
        hapticSuccess();
        setIsFinanceUnlocked(true);
        setFinanceUnlockError(null);
      } else {
        setFinanceUnlockError(result.message || 'Autenticação necessária para abrir Finanças.');
      }
    } finally {
      setIsUnlockingFinance(false);
    }
  }, [financeLockEnabled, biometricNative]);

  // Auto-prompt once whenever user enters locked Finance tab
  useEffect(() => {
    const isLockedFinance = currentTab === 'financas' && financeLockEnabled && biometricNative && !isFinanceUnlocked;
    if (isLockedFinance && !autoPromptedTabRef.current) {
      autoPromptedTabRef.current = true;
      void requestFinanceUnlock();
    } else if (!isLockedFinance) {
      autoPromptedTabRef.current = false;
    }
  }, [currentTab, financeLockEnabled, biometricNative, isFinanceUnlocked, requestFinanceUnlock]);

  // Re-arm Finance lock when Android app or WebView tab moves to background
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && financeLockEnabled && biometricNative) {
        setIsFinanceUnlocked(false);
        autoPromptedTabRef.current = false;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!Capacitor.isNativePlatform()) {
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }

    let sub: any = null;
    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && financeLockEnabled && biometricNative) {
        setIsFinanceUnlocked(false);
        autoPromptedTabRef.current = false;
      }
    })
      .then((s) => {
        sub = s;
      })
      .catch(() => {});
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (sub && sub.remove) sub.remove();
    };
  }, [financeLockEnabled, biometricNative]);

  // Global Search keyboard shortcut (Ctrl/Cmd+K)
  useEffect(() => {
    if (!onboardingCompleted) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onboardingCompleted]);

  // Handle Android App Shortcuts & Home Widget deep links (com.vidaorganizada.app://shortcut?action=...)
  const applyShortcutUrl = useCallback((url?: string | null) => {
    if (!url || !url.includes('shortcut')) return;
    try {
      const parsed = new URL(url);
      const action = parsed.searchParams.get('action');
      if (!action) return;

      setIsQuickCreateOpen(false);
      setIsAccountModalOpen(false);
      setIsNotificationCenterOpen(false);
      setIsGlobalSearchOpen(false);

      if (action === 'new-task') {
        openQuickCreateForTab('task');
      } else if (action === 'agenda') {
        setCurrentTab('agenda');
      } else if (action === 'new-transaction') {
        openQuickCreateForTab('transaction');
      } else if (action === 'scan-receipt') {
        setCurrentTab('financas');
        setFinanceQuickOpen('scan-receipt');
      } else if (action === 'scan-qr') {
        setCurrentTab('financas');
        setFinanceQuickOpen('scan-qr');
      } else if (action === 'quick-draft') {
        openQuickCreateForTab('draft');
      } else if (action === 'dashboard') {
        setCurrentTab('dashboard');
      }
    } catch {
      // ignore malformed URL
    }
  }, [openQuickCreateForTab]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    CapApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) applyShortcutUrl(launch.url);
      })
      .catch(() => {});

    let sub: any = null;
    CapApp.addListener('appUrlOpen', (event) => {
      applyShortcutUrl(event?.url);
    })
      .then((s) => {
        sub = s;
      })
      .catch(() => {});

    return () => {
      if (sub && sub.remove) sub.remove();
    };
  }, [applyShortcutUrl]);

  // Sincronizar Status Bar, Navigation Bar e DecorView no Android nativo com o tema atual
  useEffect(() => {
    void syncNativeSystemBars(theme, !onboardingCompleted);
  }, [theme, onboardingCompleted]);

  // Sinaliza para o Splash Screen nativo que o primeiro quadro da interface já foi pintado
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (!cancelled) {
        void notifyNativeAppReady();
      }
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Hardware Back Button no Android nativo (LIFO: fecha modal/sheet mais recente -> volta para Início -> sai)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let sub: any = null;
    CapApp.addListener('backButton', () => {
      if (backNavigation?.handleTopBackPress()) {
        return;
      }
      if (currentTab !== 'dashboard') {
        setCurrentTab('dashboard');
      } else {
        CapApp.exitApp();
      }
    })
      .then((s) => {
        sub = s;
      })
      .catch(() => {});

    return () => {
      if (sub && sub.remove) sub.remove();
    };
  }, [backNavigation, currentTab]);

  // Route user directly when tapping an Android LocalNotification
  useEffect(() => {
    if (!pendingNotificationTarget) return;
    setIsQuickCreateOpen(false);
    setIsNotificationCenterOpen(false);

    if (pendingNotificationTarget.target === 'agenda') {
      setIsAccountModalOpen(false);
      setCurrentTab('agenda');
    } else if (pendingNotificationTarget.target === 'financas') {
      setIsAccountModalOpen(false);
      setCurrentTab('financas');
      if (pendingNotificationTarget.pendingBankId) {
        requestReviewPendingBank(pendingNotificationTarget.pendingBankId);
      }
    } else if (pendingNotificationTarget.target === 'updates') {
      setAccountInitialTab('system');
      setIsAccountModalOpen(true);
    }

    consumeNotificationTarget();
  }, [pendingNotificationTarget, consumeNotificationTarget, requestReviewPendingBank]);

  // Open Finance tab automatically when user taps "Revisar" on a bank movement notification
  useEffect(() => {
    if (!reviewPendingBankId) return;
    setIsQuickCreateOpen(false);
    setIsNotificationCenterOpen(false);
    setIsAccountModalOpen(false);
    setCurrentTab('financas');
  }, [reviewPendingBankId]);

  if (!onboardingCompleted) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-zinc-50 dark:bg-zinc-950" />}>
        <OnboardingView />
      </Suspense>
    );
  }

  const isFinanceLocked = financeLockEnabled && biometricNative && !isFinanceUnlocked;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col font-sans transition-colors selection:bg-indigo-500 selection:text-white">
      <Header
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          setIsQuickCreateOpen(false);
          setCurrentTab(tab);
        }}
        openAccountModal={() => {
          setAccountInitialTab('general');
          setIsAccountModalOpen(true);
        }}
        openNotificationCenter={() => setIsNotificationCenterOpen(true)}
        openGlobalSearch={() => setIsGlobalSearchOpen(true)}
        openAssistantModal={() => setIsAssistantModalOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 keyboard-safe-main">
        <NetworkStatusBanner />
        <InAppUpdateBanner
          onOpenBackup={() => {
            setAccountInitialTab('account');
            setIsAccountModalOpen(true);
          }}
        />
        <div key={currentTab} className="animate-tab-enter">
          {currentTab === 'dashboard' && (
            <DashboardView
              setCurrentTab={setCurrentTab}
              showTourPrompt={!quickTourDone}
              onOpenQuickTour={() => {
                setIsQuickCreateOpen(false);
                setIsNotificationCenterOpen(false);
                setIsAccountModalOpen(false);
                setIsQuickTourOpen(true);
              }}
              onDismissTourPrompt={() => finishQuickTour()}
              isFinanceLocked={isFinanceLocked}
              quickDraftFocusToken={quickDraftFocusToken}
            />
          )}
          {currentTab === 'agenda' && (
            <Suspense fallback={<TabLoadingFallback />}>
              <AgendaTasksView
                quickOpenModal={agendaQuickOpen}
                onConsumeQuickOpen={() => setAgendaQuickOpen(null)}
              />
            </Suspense>
          )}
          {currentTab === 'financas' &&
            (isFinanceLocked ? (
              <div className="max-w-md mx-auto mt-8 sm:mt-16 bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm text-center space-y-5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-800/70 flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
                    Finanças Protegidas
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-xs mx-auto">
                    Confirme sua identidade com biometria ou PIN do aparelho para visualizar saldos e lançamentos.
                  </p>
                </div>

                {financeUnlockError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3.5 py-2.5">
                    {financeUnlockError}
                  </p>
                )}

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      hapticImpactLight();
                      void requestFinanceUnlock();
                    }}
                    disabled={isUnlockingFinance}
                    className="pressable w-full min-h-[48px] px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <Fingerprint className="w-4 h-4" />
                    <span>{isUnlockingFinance ? 'Verificando...' : 'Desbloquear com Biometria'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticImpactLight();
                      setCurrentTab('dashboard');
                    }}
                    className="pressable w-full min-h-[44px] rounded-xl text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Voltar para Início
                  </button>
                </div>
              </div>
            ) : (
              <Suspense fallback={<TabLoadingFallback />}>
                <FinanceView
                  quickOpenAction={financeQuickOpen}
                  onConsumeQuickOpen={() => setFinanceQuickOpen(null)}
                  initialReceiptFile={sharedReceiptFile}
                  onConsumeInitialReceiptFile={() => setSharedReceiptFile(null)}
                  reviewPendingBankId={reviewPendingBankId}
                  onConsumeReviewPendingBankId={consumeReviewPendingBankId}
                  onRelockFinance={() => {
                    autoPromptedTabRef.current = false;
                    setIsFinanceUnlocked(false);
                  }}
                />
              </Suspense>
            ))}
        </div>
      </main>

      <QuickActionFab
        isOpen={isQuickCreateOpen}
        onToggle={() => {
          if (isQuickCreateOpen) {
            setIsQuickCreateOpen(false);
          } else {
            openQuickCreateForTab();
          }
        }}
      />

      {quickCreateFeedback && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xl flex items-center gap-3 text-xs font-semibold animate-sheet-up max-w-[calc(100vw-2rem)]">
          <span className="truncate">{quickCreateFeedback.text}</span>
          {quickCreateFeedback.targetTab && quickCreateFeedback.targetTab !== currentTab && (
            <button
              type="button"
              onClick={() => {
                const target = quickCreateFeedback.targetTab;
                setQuickCreateFeedback(null);
                if (target) setCurrentTab(target);
              }}
              className="text-indigo-300 dark:text-indigo-700 underline shrink-0 cursor-pointer"
            >
              Ver
            </button>
          )}
        </div>
      )}

      <ToastUndo />

      <MobileNav
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          setIsQuickCreateOpen(false);
          setCurrentTab(tab);
        }}
        isQuickMenuOpen={isQuickCreateOpen}
        onToggleQuickMenu={() => {
          if (isQuickCreateOpen) {
            setIsQuickCreateOpen(false);
          } else {
            openQuickCreateForTab();
          }
        }}
      />

      {isQuickCreateOpen && (
        <Suspense fallback={null}>
          <QuickCreateModal
            isOpen={isQuickCreateOpen}
            initialTab={quickCreateInitialTab}
            isFinanceLocked={isFinanceLocked}
            onClose={() => setIsQuickCreateOpen(false)}
            onUnlockFinance={() => setCurrentTab('financas')}
            onOpenQrScanner={() => {
              setCurrentTab('financas');
              setFinanceQuickOpen('scan-qr');
            }}
            onCreated={showQuickCreateFeedback}
          />
        </Suspense>
      )}

      {isAccountModalOpen && (
        <Suspense fallback={null}>
          <AccountSettingsModal
            isOpen={isAccountModalOpen}
            onClose={() => setIsAccountModalOpen(false)}
            initialTab={accountInitialTab}
            onOpenQuickTour={() => setIsQuickTourOpen(true)}
            onOpenBankCaptureInFinance={() => {
              setCurrentTab('financas');
              setFinanceQuickOpen('bank-sources');
            }}
          />
        </Suspense>
      )}

      {isQuickTourOpen && (
        <Suspense fallback={null}>
          <QuickTourModal
            isOpen={isQuickTourOpen}
            onClose={() => finishQuickTour()}
            onComplete={(target) => finishQuickTour(target)}
          />
        </Suspense>
      )}

      {isNotificationCenterOpen && (
        <Suspense fallback={null}>
          <NotificationCenterModal
            isOpen={isNotificationCenterOpen}
            onClose={() => setIsNotificationCenterOpen(false)}
            onOpenAgenda={() => setCurrentTab('agenda')}
            onOpenFinance={() => setCurrentTab('financas')}
            onOpenBackupSettings={() => {
              setAccountInitialTab('account');
              setIsAccountModalOpen(true);
            }}
            isFinanceLocked={isFinanceLocked}
          />
        </Suspense>
      )}

      {isGlobalSearchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            isOpen={isGlobalSearchOpen}
            onClose={() => setIsGlobalSearchOpen(false)}
            onNavigateTab={(tab) => setCurrentTab(tab)}
            isFinanceLocked={isFinanceLocked}
          />
        </Suspense>
      )}

      {isAssistantModalOpen && (
        <Suspense fallback={null}>
          <AIAssistantModal
            isOpen={isAssistantModalOpen}
            onClose={() => setIsAssistantModalOpen(false)}
          />
        </Suspense>
      )}

      <NativeIncomingFileGate
        onOpenReceiptImage={(file) => {
          setSharedReceiptFile(file);
          setCurrentTab('financas');
        }}
        onNavigateTab={(tab) => setCurrentTab(tab)}
      />
    </div>
  );
};

const StartFromScratchGate: React.FC = () => {
  const { isStartFromScratchOpen } = useWorkspace();
  if (!isStartFromScratchOpen) return null;
  return (
    <Suspense fallback={null}>
      <StartFromScratchModal />
    </Suspense>
  );
};

const NativeIncomingFileGate: React.FC<{
  onOpenReceiptImage?: (file: File) => void;
  onNavigateTab?: (tab: 'dashboard' | 'agenda' | 'financas') => void;
}> = ({ onOpenReceiptImage, onNavigateTab }) => {
  const [queuedIncoming, setQueuedIncoming] = useState<{
    file: IncomingFilePayload;
    id: number;
  } | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let sub: { remove: () => Promise<void> } | null = null;

    const enqueue = (file: IncomingFilePayload) => {
      seqRef.current += 1;
      setQueuedIncoming({ file, id: seqRef.current });
    };

    consumePendingIncomingFile()
      .then((file) => {
        if (active && file) {
          enqueue(file);
        }
      })
      .catch(() => {});

    addIncomingFileListener((file) => {
      if (active) {
        enqueue(file);
      }
    })
      .then((s) => {
        sub = s;
      })
      .catch(() => {});

    return () => {
      active = false;
      if (sub) {
        void sub.remove();
      }
    };
  }, []);

  if (!queuedIncoming) return null;

  return (
    <Suspense fallback={null}>
      <IncomingFileCoordinator
        initialIncoming={queuedIncoming}
        onOpenReceiptImage={onOpenReceiptImage}
        onNavigateTab={onNavigateTab}
      />
    </Suspense>
  );
};

export default function App() {
  const isMobileGoogleAuthBridge =
    typeof window !== 'undefined' &&
    !Capacitor.isNativePlatform() &&
    new URLSearchParams(window.location.search).get('mobileGoogleAuth') === '1';

  useEffect(() => {
    return initKeyboardViewportAdapter();
  }, []);

  if (isMobileGoogleAuthBridge) {
    return (
      <Suspense fallback={null}>
        <MobileGoogleAuthBridge />
      </Suspense>
    );
  }

  return (
    <BackNavigationProvider>
      <AppProvider>
        <MainApp />
        <StartFromScratchGate />
      </AppProvider>
    </BackNavigationProvider>
  );
}
