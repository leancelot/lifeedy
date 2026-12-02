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
import type { QuickCreateRequest, QuickCreateTab } from './components/Common/QuickCreateModal';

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

export type FinanceQuickOpenAction =
  | 'scan-receipt'
  | 'scan-qr'
  | 'bank-sources'
  | 'payables'
  | 'invoices'
  | 'credit-cards'
  | 'custom-categories'
  | null;

const TabLoadingFallback: React.FC = () => (
  <div className="max-w-6xl mx-auto space-y-5 pb-16 animate-pulse" aria-busy="true">
    <div className="space-y-2 pt-1">
      <div className="h-7 w-52 rounded-xl bg-[#EFE9DF] dark:bg-[#241E1B]" />
      <div className="h-4 w-72 rounded-lg bg-[#EFE9DF]/70 dark:bg-[#241E1B]/70" />
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="h-24 rounded-2xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522]" />
      <div className="h-24 rounded-2xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522]" />
      <div className="h-24 rounded-2xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] hidden lg:block" />
      <div className="h-24 rounded-2xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] hidden lg:block" />
    </div>
    <div className="h-56 rounded-2xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522]" />
  </div>
);

const MainApp: React.FC = () => {
  const { onboardingCompleted, theme, enabledModules } = useWorkspace();
  const {
    financeLockEnabled,
    reviewPendingBankId,
    requestReviewPendingBank,
    consumeReviewPendingBankId,
  } = useFinance();
  const { pendingNotificationTarget, consumeNotificationTarget } = usePlanner();
  const backNavigation = useBackNavigation();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [financeQuickOpen, setFinanceQuickOpen] = useState<FinanceQuickOpenAction>(null);
  const [agendaFocusDate, setAgendaFocusDate] = useState<string | null>(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountInitialTab, setAccountInitialTab] = useState<SettingsCategoryTab>('preferences');
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [isAssistantModalOpen, setIsAssistantModalOpen] = useState(false);
  const [sharedReceiptFile, setSharedReceiptFile] = useState<File | null>(null);
  const [quickCreateRequest, setQuickCreateRequest] = useState<QuickCreateRequest | null>(null);
  const [quickCreateFeedback, setQuickCreateFeedback] = useState<{
    text: string;
    targetTab?: 'dashboard' | 'agenda' | 'financas';
  } | null>(null);
  const quickFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [quickTourDone, setQuickTourDone] = useState<boolean>(() => hasCompletedQuickTour());
  const [isQuickTourOpen, setIsQuickTourOpen] = useState(false);
  const prevOnboardingRef = useRef<boolean>(onboardingCompleted);

  const openQuickCreate = useCallback(
    (req?: QuickCreateRequest) => {
      if (req) {
        setQuickCreateRequest(req);
        return;
      }
      const defaultTab: QuickCreateTab =
        currentTab === 'financas' ? 'transaction' : 'task';
      setQuickCreateRequest({ tab: defaultTab });
    },
    [currentTab]
  );

  const closeQuickCreate = useCallback(() => {
    setQuickCreateRequest(null);
  }, []);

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
  const [isFinanceUnlocked, setIsFinanceUnlocked] = useState<boolean>(
    () => !financeLockEnabled || !biometricNative
  );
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
      setAccountInitialTab('preferences');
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
    const isLockedFinance =
      currentTab === 'financas' && financeLockEnabled && biometricNative && !isFinanceUnlocked;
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
  const applyShortcutUrl = useCallback(
    (url?: string | null) => {
      if (!url || !url.includes('shortcut')) return;
      try {
        const parsed = new URL(url);
        const action = parsed.searchParams.get('action');
        if (!action) return;

        setQuickCreateRequest(null);
        setIsAccountModalOpen(false);
        setIsNotificationCenterOpen(false);
        setIsGlobalSearchOpen(false);

        if (action === 'new-task') {
          openQuickCreate({ tab: 'task' });
        } else if (action === 'agenda') {
          setCurrentTab('agenda');
        } else if (action === 'new-transaction') {
          openQuickCreate({ tab: 'transaction', initialTxType: 'despesa' });
        } else if (action === 'scan-receipt') {
          setCurrentTab('financas');
          if (enabledModules.receiptAndStatementImport) {
            setFinanceQuickOpen('scan-receipt');
          }
        } else if (action === 'scan-qr') {
          setCurrentTab('financas');
          if (enabledModules.receiptAndStatementImport) {
            setFinanceQuickOpen('scan-qr');
          }
        } else if (action === 'quick-draft') {
          openQuickCreate({ tab: enabledModules.dashboardDrafts ? 'draft' : 'task' });
        } else if (action === 'dashboard') {
          setCurrentTab('dashboard');
        }
      } catch {
        // ignore malformed URL
      }
    },
    [enabledModules.dashboardDrafts, enabledModules.receiptAndStatementImport, openQuickCreate]
  );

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
    setQuickCreateRequest(null);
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
      setAccountInitialTab('vault');
      setIsAccountModalOpen(true);
    }

    consumeNotificationTarget();
  }, [pendingNotificationTarget, consumeNotificationTarget, requestReviewPendingBank]);

  // Open Finance tab automatically when user taps "Revisar" on a bank movement notification
  useEffect(() => {
    if (!reviewPendingBankId) return;
    setQuickCreateRequest(null);
    setIsNotificationCenterOpen(false);
    setIsAccountModalOpen(false);
    setCurrentTab('financas');
  }, [reviewPendingBankId]);

  if (!onboardingCompleted) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#FAF7F2] dark:bg-[#13100E]" />}>
        <OnboardingView />
      </Suspense>
    );
  }

  const isFinanceLocked = financeLockEnabled && biometricNative && !isFinanceUnlocked;
  const isQuickCreateOpen = Boolean(quickCreateRequest);

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#13100E] text-[#1D1816] dark:text-[#F5EFE6] flex flex-col font-sans transition-colors selection:bg-[#A9442E] selection:text-white">
      <Header
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          closeQuickCreate();
          setCurrentTab(tab);
        }}
        openAccountModal={() => {
          setAccountInitialTab('preferences');
          setIsAccountModalOpen(true);
        }}
        openNotificationCenter={() => setIsNotificationCenterOpen(true)}
        openGlobalSearch={() => setIsGlobalSearchOpen(true)}
        openAssistantModal={
          enabledModules.aiAssistant ? () => setIsAssistantModalOpen(true) : undefined
        }
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 keyboard-safe-main">
        <NetworkStatusBanner />
        <InAppUpdateBanner
          onOpenBackup={() => {
            setAccountInitialTab('vault');
            setIsAccountModalOpen(true);
          }}
        />
        <div key={currentTab} className="animate-tab-enter">
          {currentTab === 'dashboard' && (
            <DashboardView
              setCurrentTab={setCurrentTab}
              showTourPrompt={!quickTourDone}
              onOpenQuickTour={() => {
                closeQuickCreate();
                setIsNotificationCenterOpen(false);
                setIsAccountModalOpen(false);
                setIsQuickTourOpen(true);
              }}
              onDismissTourPrompt={() => finishQuickTour()}
              isFinanceLocked={isFinanceLocked}
              onOpenQuickCreate={openQuickCreate}
              onOpenFinanceSection={(section) => {
                setCurrentTab('financas');
                setFinanceQuickOpen(section);
              }}
              onOpenAgendaDate={(dateStr) => {
                setAgendaFocusDate(dateStr);
                setCurrentTab('agenda');
              }}
            />
          )}
          {currentTab === 'agenda' && (
            <Suspense fallback={<TabLoadingFallback />}>
              <AgendaTasksView
                onOpenQuickCreate={openQuickCreate}
                initialFocusDate={agendaFocusDate}
                onConsumeInitialFocusDate={() => setAgendaFocusDate(null)}
              />
            </Suspense>
          )}
          {currentTab === 'financas' &&
            (isFinanceLocked ? (
              <div className="max-w-md mx-auto mt-8 sm:mt-16 bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-3xl p-6 sm:p-8 text-center space-y-5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] border border-[#E5CBBF] dark:border-[#4A3229] flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6] text-balance">
                    Finanças Protegidas
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5C534E] dark:text-[#AFA69F] leading-relaxed max-w-xs mx-auto">
                    Confirme sua identidade com biometria ou PIN do aparelho para visualizar saldos e lançamentos.
                  </p>
                </div>

                {financeUnlockError && (
                  <p className="text-xs font-medium text-[#B93842] dark:text-[#E06A72] bg-[#F7E5E7] dark:bg-[#2B1719] border border-[#E7BFC3] dark:border-[#55262A] rounded-xl px-3.5 py-2.5">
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
                    className="pressable w-full min-h-[48px] px-5 rounded-2xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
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
                    className="pressable w-full min-h-[44px] rounded-xl text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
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
                  onOpenQuickCreate={openQuickCreate}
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
            closeQuickCreate();
          } else {
            openQuickCreate();
          }
        }}
      />

      {quickCreateFeedback && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-[#1D1816] dark:bg-[#F5EFE6] text-[#FAF7F2] dark:text-[#13100E] shadow-xl flex items-center gap-3 text-xs font-semibold animate-sheet-up max-w-[calc(100vw-2rem)]">
          <span className="truncate">{quickCreateFeedback.text}</span>
          {quickCreateFeedback.targetTab && quickCreateFeedback.targetTab !== currentTab && (
            <button
              type="button"
              onClick={() => {
                const target = quickCreateFeedback.targetTab;
                setQuickCreateFeedback(null);
                if (target) setCurrentTab(target);
              }}
              className="text-[#E07A5F] dark:text-[#A9442E] underline shrink-0 cursor-pointer"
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
          closeQuickCreate();
          setCurrentTab(tab);
        }}
        isQuickMenuOpen={isQuickCreateOpen}
        onToggleQuickMenu={() => {
          if (isQuickCreateOpen) {
            closeQuickCreate();
          } else {
            openQuickCreate();
          }
        }}
      />

      {isQuickCreateOpen && (
        <Suspense fallback={null}>
          <QuickCreateModal
            isOpen={isQuickCreateOpen}
            request={quickCreateRequest}
            isFinanceLocked={isFinanceLocked}
            onClose={closeQuickCreate}
            onUnlockFinance={() => setCurrentTab('financas')}
            onOpenQrScanner={() => {
              setCurrentTab('financas');
              setFinanceQuickOpen('scan-qr');
            }}
            onOpenCreditCards={() => {
              setCurrentTab('financas');
              setFinanceQuickOpen('credit-cards');
            }}
            onOpenCustomCategories={() => {
              setCurrentTab('financas');
              setFinanceQuickOpen('custom-categories');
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
            onReviewPendingBank={(id) => requestReviewPendingBank(id)}
            onOpenBackupSettings={() => {
              setAccountInitialTab('vault');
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

      {isAssistantModalOpen && enabledModules.aiAssistant && (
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
