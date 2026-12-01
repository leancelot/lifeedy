import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileKey2,
  Fingerprint,
  FolderOpen,
  FolderSync,
  GitBranch,
  GitCommit,
  Globe,
  HardDrive,
  Key,
  Lock,
  LogOut,
  Moon,
  Package,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Unlink,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import {
  authenticateFinanceAccess,
  checkBiometricAvailability,
  isBiometricSupportedOnPlatform,
} from '../../services/biometricLockBridge';
import { isNativeSelfUpdateSupported } from '../../services/appUpdaterBridge';
import {
  DEFAULT_GITHUB_REPO,
  getStoredGitHubConfig,
  refreshAppCache,
  resolveInstallableUpdateTarget,
  saveGitHubConfig,
} from '../../services/githubUpdateService';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { validateGitHubRepoSlug } from '../../utils/runtimeValidator';
import {
  clearCustomAppServerUrl,
  getBuiltInAppServerUrl,
  getConfiguredAppServerUrl,
  getCustomAppServerUrl,
  probeAppServerUrl,
  saveCustomAppServerUrl,
} from '../../utils/appServerUrl';
import { BackupImportModal, EncryptedBackupExportModal } from '../Backup/BackupModals';
import { GoogleSignInButton } from '../Common/GoogleSignInButton';
import { DiagnosticsAndPermissionsSection } from './DiagnosticsAndPermissionsSection';

export type SettingsCategoryTab = 'general' | 'account' | 'security' | 'system';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsCategoryTab;
  onOpenQuickTour?: () => void;
  onOpenBankCaptureInFinance?: () => void;
}

const CATEGORY_TABS: Array<{
  id: SettingsCategoryTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'general', label: 'Geral', Icon: SlidersHorizontal },
  { id: 'account', label: 'Backup', Icon: HardDrive },
  { id: 'security', label: 'Segurança', Icon: Shield },
  { id: 'system', label: 'Sistema', Icon: Cpu },
];

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  onClose,
  initialTab,
  onOpenQuickTour,
  onOpenBankCaptureInFinance,
}) => {
  const {
    theme,
    toggleTheme,
    userName,
    setUserName,
    exportBackupJson,
    backupHealth,
    autoBackupStatus,
    selectAutoBackupFolder,
    configureAutoBackupPassphrase,
    toggleAutoBackupEnabled,
    disconnectAutoBackupFolder,
    runAutoFolderBackupNow,
    confirmDestructiveAction,
    openStartFromScratchModal,
    installedAppVersion,
    installedBuildNumber,
    distributionChannel,
    appUpdateResult,
    isCheckingAppUpdate,
    updateDownloadState,
    checkForUpdatesNow,
    startInAppUpdate,
    openUnknownSourcesAndAwaitReturn,
    retryInstallPendingApk,
    googleDriveState,
    signInWithGoogleAccount,
    signOutGoogleAccount,
    refreshDriveBackupFile,
    setDriveSessionPassphrase,
    enableDriveAutoSync,
    saveBackupToDriveNow,
    downloadDriveBackupForRestore,
    deleteDriveBackupNow,
  } = useWorkspace();
  const {
    transactions,
    financialGoals,
    bankListenerSupported,
    bankListenerPermission,
    refreshBankListenerPermission,
    openBankListenerSettings,
    bankCaptureSettings,
    scheduledValueMessages,
    financeLockEnabled,
    setFinanceLockEnabled,
  } = useFinance();
  const { tasks, localEvents, draftNotes } = usePlanner();

  const [activeTab, setActiveTab] = useState<SettingsCategoryTab>('general');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isEncryptedExportOpen, setIsEncryptedExportOpen] = useState(false);
  const [autoPassDraft, setAutoPassDraft] = useState('');
  const [isSavingAutoPass, setIsSavingAutoPass] = useState(false);
  const [drivePassDraft, setDrivePassDraft] = useState('');
  const [showDrivePass, setShowDrivePass] = useState(false);
  const [isOperatingDrive, setIsOperatingDrive] = useState(false);
  const [googleAvatarError, setGoogleAvatarError] = useState(false);
  const [pendingImportFile, setPendingImportFile] = useState<{
    name: string;
    size: number;
    content: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile name editor
  const [nameDraft, setNameDraft] = useState(userName || '');
  const [nameSavedFeedback, setNameSavedFeedback] = useState(false);

  // Biometric lock state
  const biometricPlatformSupported = isBiometricSupportedOnPlatform();
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricMessage, setBiometricMessage] = useState<string | null>(null);
  const [isCheckingBiometric, setIsCheckingBiometric] = useState(false);

  // Updates & GitHub repo config
  const [showRepoConfig, setShowRepoConfig] = useState(false);
  const [isRefreshingCache, setIsRefreshingCache] = useState(false);
  const [githubRepo, setGithubRepo] = useState<string>(() => getStoredGitHubConfig().repo);
  const [githubToken, setGithubToken] = useState<string>(() => getStoredGitHubConfig().token);
  const [autoCheckUpdates, setAutoCheckUpdates] = useState<boolean>(
    () => getStoredGitHubConfig().autoCheck
  );
  const [serverUrlDraft, setServerUrlDraft] = useState<string>(() => getConfiguredAppServerUrl());
  const [hasCustomServerUrl, setHasCustomServerUrl] = useState<boolean>(() =>
    Boolean(getCustomAppServerUrl())
  );
  const [isTestingServerUrl, setIsTestingServerUrl] = useState<boolean>(false);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    setNameDraft(userName || '');
  }, [userName]);

  useEffect(() => {
    setGoogleAvatarError(false);
  }, [googleDriveState.googleUser?.photoURL]);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (initialTab) {
      setActiveTab(initialTab);
    }

    const config = getStoredGitHubConfig();
    setGithubRepo(config.repo);
    setGithubToken(config.token);
    setAutoCheckUpdates(config.autoCheck);
    setServerUrlDraft(getConfiguredAppServerUrl());
    setHasCustomServerUrl(Boolean(getCustomAppServerUrl()));

    if (biometricPlatformSupported) {
      checkBiometricAvailability()
        .then((res) => setBiometricAvailable(res.available))
        .catch(() => setBiometricAvailable(false));
    }
  }, [isOpen, initialTab, biometricPlatformSupported]);

  if (!isOpen) return null;

  const showTempFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleGoogleSignIn = async () => {
    hapticImpactLight();
    const res = await signInWithGoogleAccount();
    if (res.ok) {
      hapticSuccess();
      showTempFeedback(
        'success',
        res.profile?.email
          ? `Conta Google conectada: ${res.profile.email}`
          : 'Conta Google conectada ao Google Drive.'
      );
    } else if (res.error) {
      showTempFeedback('error', res.error);
    }
  };

  const handleGoogleSignOut = async () => {
    hapticSelection();
    await signOutGoogleAccount();
    setDrivePassDraft('');
    showTempFeedback('success', 'Conta Google desconectada deste aparelho.');
  };

  const handleSaveDriveSessionPassphrase = (e: React.FormEvent) => {
    e.preventDefault();
    hapticImpactLight();
    const ok = setDriveSessionPassphrase(drivePassDraft);
    if (ok) {
      setDrivePassDraft('');
      hapticSuccess();
      showTempFeedback('success', 'Senha da sessão definida para cifrar backups do Google Drive.');
    }
  };

  const handleToggleDriveAutoSync = (nextEnabled: boolean) => {
    hapticSelection();
    if (!nextEnabled) {
      enableDriveAutoSync(false);
      showTempFeedback('success', 'Sincronização automática no Google Drive desativada.');
      return;
    }

    const draftClean = drivePassDraft.trim();
    if (draftClean.length < 4 && !googleDriveState.hasSessionPassphrase) {
      showTempFeedback(
        'error',
        'Informe uma senha com pelo menos 4 caracteres antes de ativar a sincronização automática.'
      );
      return;
    }

    confirmDestructiveAction({
      title: 'Ativar sincronização automática no Google Drive?',
      message:
        'Sempre que você alterar tarefas, eventos ou finanças, o arquivo Lifeedy_Backup.lifeedy no seu Google Drive será atualizado e sobrescrito automaticamente.',
      confirmText: 'Ativar sincronização',
      isDestructive: false,
      onConfirm: () => {
        enableDriveAutoSync(true, draftClean.length >= 4 ? draftClean : undefined);
        if (draftClean.length >= 4) setDrivePassDraft('');
        hapticSuccess();
        showTempFeedback('success', 'Sincronização automática no Google Drive ativada.');
      },
    });
  };

  const handleManualSaveToDrive = () => {
    hapticImpactLight();
    if (!googleDriveState.hasActiveDriveSession) {
      showTempFeedback('error', 'Conecte ou reconecte sua conta Google para enviar ao Drive.');
      return;
    }

    const draftClean = drivePassDraft.trim();
    if (draftClean.length < 4 && !googleDriveState.hasSessionPassphrase) {
      showTempFeedback(
        'error',
        'Defina uma senha com pelo menos 4 caracteres para proteger o arquivo .lifeedy no Drive.'
      );
      return;
    }

    const executeUpload = async () => {
      setIsOperatingDrive(true);
      try {
        const res = await saveBackupToDriveNow(draftClean.length >= 4 ? draftClean : undefined);
        if (res.ok) {
          if (draftClean.length >= 4) setDrivePassDraft('');
          hapticSuccess();
          showTempFeedback('success', 'Backup cifrado (.lifeedy) salvo no Google Drive!');
        } else if (res.error) {
          showTempFeedback('error', res.error);
        }
      } finally {
        setIsOperatingDrive(false);
      }
    };

    if (googleDriveState.driveBackupFile) {
      confirmDestructiveAction({
        title: 'Atualizar backup no Google Drive?',
        message:
          'Já existe um arquivo Lifeedy_Backup.lifeedy no seu Google Drive. Deseja substituí-lo pelos dados atuais deste aparelho?',
        confirmText: 'Substituir no Drive',
        isDestructive: false,
        onConfirm: executeUpload,
      });
    } else {
      void executeUpload();
    }
  };

  const handleRestoreFromDrive = async () => {
    hapticImpactLight();
    setIsOperatingDrive(true);
    try {
      const res = await downloadDriveBackupForRestore(googleDriveState.driveBackupFile?.id);
      if (res.ok && res.content) {
        setPendingImportFile({
          name: res.name || 'Lifeedy_Backup.lifeedy',
          size: res.size || res.content.length,
          content: res.content,
        });
      } else if (res.error) {
        showTempFeedback('error', res.error);
      }
    } finally {
      setIsOperatingDrive(false);
    }
  };

  const handleDeleteFromDrive = () => {
    hapticSelection();
    confirmDestructiveAction({
      title: 'Remover backup do Google Drive?',
      message:
        'O arquivo Lifeedy_Backup.lifeedy será excluído do seu Google Drive. Seus dados offline neste aparelho não serão apagados.',
      confirmText: 'Remover do Drive',
      isDestructive: true,
      onConfirm: async () => {
        setIsOperatingDrive(true);
        try {
          const res = await deleteDriveBackupNow();
          if (res.ok) {
            hapticSuccess();
            showTempFeedback('success', 'Backup removido do Google Drive.');
          } else if (res.error) {
            showTempFeedback('error', res.error);
          }
        } finally {
          setIsOperatingDrive(false);
        }
      },
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setPendingImportFile({
          name: file.name,
          size: file.size,
          content,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setUserName(nameDraft.trim());
    hapticSuccess();
    setNameSavedFeedback(true);
    setTimeout(() => setNameSavedFeedback(false), 2200);
  };

  const handleToggleFinanceLock = async () => {
    setBiometricMessage(null);
    if (!biometricPlatformSupported) {
      setBiometricMessage('Disponível apenas no aplicativo Android instalado (APK).');
      return;
    }

    if (financeLockEnabled) {
      hapticImpactLight();
      setFinanceLockEnabled(false);
      setBiometricMessage('Proteção biométrica desativada.');
      return;
    }

    setIsCheckingBiometric(true);
    try {
      const avail = await checkBiometricAvailability();
      setBiometricAvailable(avail.available);
      if (!avail.available) {
        setBiometricMessage('Configure digital, rosto ou PIN nas configurações do Android primeiro.');
        return;
      }

      const authRes = await authenticateFinanceAccess(
        'Ativar Proteção em Finanças',
        'Confirme sua identidade para proteger seus dados financeiros'
      );
      if (authRes.authenticated) {
        hapticSuccess();
        setFinanceLockEnabled(true);
        setBiometricMessage('Proteção ativada para a aba Finanças.');
      } else {
        setBiometricMessage(authRes.message || 'Autenticação cancelada.');
      }
    } finally {
      setIsCheckingBiometric(false);
    }
  };

  const handleCheckUpdates = async (repoOverride?: string, tokenOverride?: string) => {
    const targetRepo = (repoOverride ?? githubRepo).trim() || DEFAULT_GITHUB_REPO;
    const targetToken = (tokenOverride ?? githubToken).trim();
    const result = await checkForUpdatesNow({
      repo: targetRepo,
      token: targetToken || undefined,
      force: true,
    });
    if (result?.error) setShowRepoConfig(true);
  };

  const handleSaveGitHubConfigAndCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    hapticImpactLight();
    const cleanCandidate = githubRepo.trim() || DEFAULT_GITHUB_REPO;
    const repoCheck = validateGitHubRepoSlug(cleanCandidate);
    if (!repoCheck.ok || !repoCheck.data) {
      showTempFeedback('error', repoCheck.error || 'Repositório GitHub inválido.');
      return;
    }
    saveGitHubConfig(repoCheck.data, githubToken, autoCheckUpdates);
    const updated = getStoredGitHubConfig();
    setGithubRepo(updated.repo);
    await handleCheckUpdates(updated.repo, updated.token);
  };

  const handleSaveServerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    hapticImpactLight();
    const res = saveCustomAppServerUrl(serverUrlDraft);
    if (!res.ok || !res.url) {
      showTempFeedback('error', res.error || 'URL do servidor inválida.');
      return;
    }
    setServerUrlDraft(res.url);
    setHasCustomServerUrl(true);

    setIsTestingServerUrl(true);
    try {
      const probe = await probeAppServerUrl(res.url);
      if (probe.ok) {
        hapticSuccess();
      }
      showTempFeedback(probe.ok ? 'success' : 'error', probe.message);
    } finally {
      setIsTestingServerUrl(false);
    }
  };

  const handleClearCustomServerUrl = () => {
    hapticImpactLight();
    clearCustomAppServerUrl();
    setHasCustomServerUrl(false);
    setServerUrlDraft(getBuiltInAppServerUrl());
    showTempFeedback('success', 'URL personalizada removida. Usando padrão do build.');
  };

  const handleHardRefresh = () => {
    confirmDestructiveAction({
      title: 'Recarregar aplicativo?',
      message: 'Deseja recarregar o aplicativo para buscar as últimas atualizações salvas?',
      confirmText: 'Recarregar',
      isDestructive: false,
      onConfirm: async () => {
        setIsRefreshingCache(true);
        await refreshAppCache();
      },
    });
  };

  const formatFileSize = (bytes: number) =>
    bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const nativeSelfUpdate = isNativeSelfUpdateSupported();
  const isNativeApk = Capacitor.isNativePlatform();
  const installTarget = resolveInstallableUpdateTarget(appUpdateResult, githubToken);
  const isDownloadingNow =
    updateDownloadState.status === 'downloading' ||
    updateDownloadState.status === 'extracting' ||
    updateDownloadState.status === 'verifying';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticSelection();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
    >
      <div className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden relative animate-bottom-sheet">
        {/* Pinned Header + Category Navigation */}
        <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-3.5 border-b border-zinc-100 dark:border-zinc-800 shrink-0 space-y-3.5 bg-white dark:bg-zinc-900">
          <div className="sm:hidden w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto" />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  Configurações
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {userName || 'Preferências, backup e sistema'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticSelection();
                onClose();
              }}
              className="pressable w-10 h-10 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 4-Category Segmented Control */}
          <div
            role="tablist"
            aria-label="Categorias de configurações"
            className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80"
          >
            {CATEGORY_TABS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              const hasUpdateDot =
                id === 'system' && isNativeApk && Boolean(appUpdateResult?.hasUpdate);
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setActiveTab(id);
                  }}
                  className={`relative min-h-[40px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-600 dark:text-indigo-400' : ''}`} />
                  <span>{label}</span>
                  {hasUpdateDot && (
                    <span
                      aria-label="Atualização disponível"
                      className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Category Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-5 keyboard-modal-sheet">
          {feedback && (
            <div
              className={`p-3 rounded-2xl border flex items-center gap-2 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* TAB 1: GERAL (Perfil, Aparência & Reinício) */}
          {activeTab === 'general' && (
            <div role="tabpanel" className="space-y-5">
              <section className="space-y-2.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                  Perfil de exibição
                </span>
                <form onSubmit={handleSaveName} className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Seu nome"
                    className="lifeedy-field flex-1 min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={!nameDraft.trim()}
                    className="pressable h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {nameSavedFeedback ? 'Salvo!' : 'Salvar nome'}
                  </button>
                </form>
              </section>

              <section className="space-y-2.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                  Conta Google conectada
                </span>

                {!googleDriveState.googleUser ? (
                  <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Conecte sua conta Google para vincular seu perfil e habilitar o backup cifrado (.lifeedy) no Google Drive.
                    </p>
                    <GoogleSignInButton
                      onClick={() => void handleGoogleSignIn()}
                      loading={googleDriveState.isAuthBusy}
                      label="Entrar com o Google"
                      className="w-full sm:w-auto"
                    />
                    {googleDriveState.authError && (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {googleDriveState.authError}
                      </p>
                    )}
                    {isNativeApk && (!getConfiguredAppServerUrl() || Boolean(googleDriveState.authError)) && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setActiveTab('system');
                        }}
                        className="pressable text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Configurar / alterar URL Web em Sistema</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {googleDriveState.googleUser.photoURL && !googleAvatarError ? (
                          <img
                            src={googleDriveState.googleUser.photoURL}
                            alt={googleDriveState.googleUser.displayName || 'Foto da conta Google'}
                            referrerPolicy="no-referrer"
                            onError={() => setGoogleAvatarError(true)}
                            className="w-10 h-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-sm font-bold shrink-0">
                            {(
                              googleDriveState.googleUser.displayName ||
                              googleDriveState.googleUser.email ||
                              'G'
                            )
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                            {googleDriveState.googleUser.displayName || 'Conta Google conectada'}
                          </span>
                          {googleDriveState.googleUser.email && (
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                              {googleDriveState.googleUser.email}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={googleDriveState.isAuthBusy}
                        onClick={() => void handleGoogleSignOut()}
                        className="pressable min-h-[38px] px-2.5 rounded-xl text-[11px] font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Desconectar</span>
                      </button>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                      {googleDriveState.googleUser.displayName &&
                      googleDriveState.googleUser.displayName.trim() !== userName.trim() ? (
                        <button
                          type="button"
                          onClick={() => {
                            const nextName = googleDriveState.googleUser?.displayName?.trim() || '';
                            if (!nextName) return;
                            setUserName(nextName);
                            setNameDraft(nextName);
                            hapticSuccess();
                            showTempFeedback('success', 'Nome do perfil atualizado com sua conta Google.');
                          }}
                          className="pressable min-h-[36px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                        >
                          Usar nome do Google
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {googleDriveState.hasActiveDriveSession
                            ? 'Google Drive autorizado nesta sessão'
                            : 'Sessão de Drive precisa ser reconectada'}
                        </span>
                      )}

                      {!googleDriveState.hasActiveDriveSession ? (
                        <GoogleSignInButton
                          onClick={() => void handleGoogleSignIn()}
                          loading={googleDriveState.isAuthBusy}
                          label="Reconectar Drive"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            setActiveTab('account');
                          }}
                          className="pressable min-h-[36px] px-3 rounded-xl text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Gerenciar backup no Drive
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>

              <section className="space-y-2.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                  Aparência do aplicativo
                </span>
                <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                      {theme === 'dark' ? (
                        <Moon className="w-4 h-4 text-indigo-400" />
                      ) : (
                        <Sun className="w-4 h-4 text-amber-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                        Tema do aplicativo
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {theme === 'dark' ? 'Modo Escuro ativo' : 'Modo Claro ativo'}
                      </span>
                    </div>
                  </div>
                  <div
                    role="group"
                    aria-label="Escolher tema"
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (theme !== 'light') {
                          hapticImpactLight();
                          toggleTheme();
                        }
                      }}
                      aria-pressed={theme === 'light'}
                      className={`pressable min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        theme === 'light'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                      <span>Claro</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (theme !== 'dark') {
                          hapticImpactLight();
                          toggleTheme();
                        }
                      }}
                      aria-pressed={theme === 'dark'}
                      className={`pressable min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        theme === 'dark'
                          ? 'bg-zinc-900 text-zinc-100 shadow-xs'
                          : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Escuro</span>
                    </button>
                  </div>
                </div>
              </section>

              {onOpenQuickTour && (
                <section className="space-y-2.5">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                    Guia do aplicativo
                  </span>
                  <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Compass className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                          Tour interativo (4 cliques)
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                          Aponta barra principal, botão +, avisos e ajustes
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        onClose();
                        onOpenQuickTour();
                      }}
                      className="pressable min-h-[40px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Ver tour
                    </button>
                  </div>
                </section>
              )}

              <section className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                    Reiniciar dados locais
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                    Limpa este dispositivo com confirmação prévia
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    onClose();
                    openStartFromScratchModal();
                  }}
                  className="pressable min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Recomeçar do zero</span>
                </button>
              </section>
            </div>
          )}

          {/* TAB 2: BACKUP & COFRE LOCAL (Google Drive .lifeedy, Arquivo cifrado, Pasta Automática & Cofre) */}
          {activeTab === 'account' && (
            <div role="tabpanel" className="space-y-5">
              {/* Backup na Nuvem (Google Drive · .lifeedy) */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Backup na nuvem (Google Drive · .lifeedy)
                  </span>
                  {googleDriveState.googleUser && googleDriveState.hasActiveDriveSession && (
                    <button
                      type="button"
                      disabled={googleDriveState.isCheckingDrive || googleDriveState.isSyncingDrive}
                      onClick={() => {
                        hapticSelection();
                        void refreshDriveBackupFile();
                      }}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${googleDriveState.isCheckingDrive ? 'animate-spin' : ''}`}
                      />
                      <span>Atualizar status</span>
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3 bg-zinc-50/60 dark:bg-zinc-800/30">
                  {!googleDriveState.googleUser ? (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <Cloud className="w-4 h-4" />
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          Conecte sua conta Google para manter um backup cifrado por senha (.lifeedy) no seu Google Drive, mantendo disponibilidade completa offline no aparelho.
                        </p>
                      </div>
                      <GoogleSignInButton
                        onClick={() => void handleGoogleSignIn()}
                        loading={googleDriveState.isAuthBusy}
                        label="Entrar com o Google"
                        className="w-full sm:w-auto"
                      />
                    </div>
                  ) : !googleDriveState.hasActiveDriveSession ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200/70 dark:border-zinc-800">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                            {googleDriveState.googleUser.displayName || 'Conta Google'}
                          </span>
                          {googleDriveState.googleUser.email && (
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                              {googleDriveState.googleUser.email}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleGoogleSignOut()}
                          className="text-[11px] font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          Sair
                        </button>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        Por segurança, a permissão do Google Drive e a senha de cifragem não ficam gravadas entre sessões. Reconecte para enviar, atualizar ou restaurar do Drive.
                      </p>
                      <GoogleSignInButton
                        onClick={() => void handleGoogleSignIn()}
                        loading={googleDriveState.isAuthBusy}
                        label="Reconectar Google Drive"
                        className="w-full sm:w-auto"
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Conta & arquivo no Drive */}
                      <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <Cloud className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                              {googleDriveState.googleUser.email ||
                                googleDriveState.googleUser.displayName ||
                                'Google Drive conectado'}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 block truncate">
                              {googleDriveState.isCheckingDrive
                                ? 'Consultando Google Drive...'
                                : googleDriveState.driveBackupFile
                                ? `${googleDriveState.driveBackupFile.name} · ${new Date(
                                    googleDriveState.driveBackupFile.modifiedTime
                                  ).toLocaleString('pt-BR')} · ${formatFileSize(
                                    googleDriveState.driveBackupFile.size
                                  )}`
                                : 'Nenhum arquivo salvo no Drive ainda'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleGoogleSignOut()}
                          className="min-h-[34px] px-2 rounded-lg text-[11px] font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sair</span>
                        </button>
                      </div>

                      {googleDriveState.lastSyncedAt && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                          Último envio nesta conta: {new Date(googleDriveState.lastSyncedAt).toLocaleString('pt-BR')}
                        </p>
                      )}

                      {googleDriveState.pendingCloudSync && (
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3 py-2">
                          Alterações pendentes na fila — serão enviadas ao Drive assim que houver internet e senha ativa nesta sessão.
                        </p>
                      )}

                      {/* Senha da sessão para cifragem .lifeedy */}
                      <form onSubmit={handleSaveDriveSessionPassphrase} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                            <Lock className="w-3 h-3 text-indigo-500" />
                            <span>
                              {googleDriveState.hasSessionPassphrase
                                ? 'Senha da sessão (.lifeedy) · Ativa'
                                : 'Senha para cifrar no Drive (.lifeedy) *'}
                            </span>
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <input
                              type={showDrivePass ? 'text' : 'password'}
                              minLength={4}
                              value={drivePassDraft}
                              onChange={(e) => setDrivePassDraft(e.target.value)}
                              placeholder={
                                googleDriveState.hasSessionPassphrase
                                  ? 'Nova senha (para alterar na sessão)'
                                  : 'Mínimo 4 caracteres'
                              }
                              className="lifeedy-field w-full min-h-0 h-10 pr-10 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => setShowDrivePass((p) => !p)}
                              aria-label={showDrivePass ? 'Ocultar senha' : 'Mostrar senha'}
                              className="pressable absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                            >
                              {showDrivePass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <button
                            type="submit"
                            disabled={drivePassDraft.trim().length < 4}
                            className="pressable h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-zinc-800 dark:text-zinc-200 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            {googleDriveState.hasSessionPassphrase ? 'Atualizar' : 'Definir'}
                          </button>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          A senha fica apenas na memória durante esta sessão e cifra seus dados antes de sair do aparelho.
                        </p>
                      </form>

                      {/* Sincronização automática */}
                      <label className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer pt-1">
                        <span>Sincronizar automaticamente após cada alteração</span>
                        <input
                          type="checkbox"
                          checked={googleDriveState.autoSyncEnabled}
                          onChange={(e) => handleToggleDriveAutoSync(e.target.checked)}
                          className="w-4 h-4 rounded accent-indigo-600 shrink-0"
                        />
                      </label>

                      {/* Ações manuais no Google Drive */}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={
                            googleDriveState.isSyncingDrive ||
                            isOperatingDrive ||
                            (!googleDriveState.hasSessionPassphrase && drivePassDraft.trim().length < 4)
                          }
                          onClick={handleManualSaveToDrive}
                          className="pressable flex-1 min-w-[170px] min-h-[44px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {googleDriveState.isSyncingDrive ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                              <span>Enviando...</span>
                            </>
                          ) : (
                            <>
                              <CloudUpload className="w-4 h-4 shrink-0" />
                              <span>Salvar agora no Drive</span>
                            </>
                          )}
                        </button>

                        {googleDriveState.driveBackupFile && (
                          <>
                            <button
                              type="button"
                              disabled={googleDriveState.isCheckingDrive || isOperatingDrive}
                              onClick={() => void handleRestoreFromDrive()}
                              className="pressable min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 text-zinc-800 dark:text-zinc-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <span>Restaurar do Drive</span>
                            </button>

                            <button
                              type="button"
                              disabled={googleDriveState.isSyncingDrive || isOperatingDrive}
                              onClick={handleDeleteFromDrive}
                              aria-label="Remover backup do Google Drive"
                              title="Remover backup do Google Drive"
                              className="pressable min-h-[44px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-45 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Remover</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {(googleDriveState.authError || googleDriveState.driveError) && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3 py-2">
                      {googleDriveState.authError || googleDriveState.driveError}
                    </p>
                  )}
                  {isNativeApk && (!getConfiguredAppServerUrl() || Boolean(googleDriveState.authError)) && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setActiveTab('system');
                      }}
                      className="pressable text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Configurar / alterar URL Web em Sistema</span>
                    </button>
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Backup portátil cifrado (.lifeedy · offline)
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {tasks.length} tar. · {localEvents.length} ev. · {transactions.length} lanç. ·{' '}
                    {financialGoals.length + draftNotes.length} metas/notas
                  </span>
                </div>

                <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3 bg-zinc-50/60 dark:bg-zinc-800/30">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pb-2 border-b border-zinc-200/70 dark:border-zinc-800">
                    <span className="text-zinc-600 dark:text-zinc-300 font-medium">
                      Último backup portátil
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        backupHealth.level === 'healthy'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : backupHealth.level === 'warning'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {backupHealth.lastBackupAt
                        ? backupHealth.daysSinceLastBackup === 0
                          ? `Hoje · ${new Date(backupHealth.lastBackupAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : `Há ${backupHealth.daysSinceLastBackup} dia(s)`
                        : 'Nenhum exportado ainda'}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Gere um arquivo protegido por senha (AES-256) para guardar seus dados no celular, enviar para você mesmo ou restaurar ao trocar de aparelho.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        hapticImpactLight();
                        setIsEncryptedExportOpen(true);
                      }}
                      className="pressable min-h-[44px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <FileKey2 className="w-4 h-4 shrink-0" />
                      <span>Criar backup cifrado</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="pressable min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Restaurar (.lifeedy / .json)</span>
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={isNativeApk ? undefined : '.lifeedy,.json,application/json,application/octet-stream'}
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Precisa de formato aberto sem senha?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        hapticImpactLight();
                        void exportBackupJson({ share: isNativeApk }).then(() => {
                          showTempFeedback(
                            'success',
                            isNativeApk
                              ? 'Backup JSON pronto para compartilhamento.'
                              : 'Arquivo JSON simples baixado.'
                          );
                        });
                      }}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isNativeApk ? 'Exportar JSON' : 'Baixar JSON simples'}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Pasta Automática Android (Storage Access Framework) */}
              <section className="space-y-2.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                  Cópia automática em pasta do aparelho
                </span>

                {autoBackupStatus.supported ? (
                  <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            autoBackupStatus.configured && autoBackupStatus.accessible
                              ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          <FolderSync className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                            {autoBackupStatus.configured
                              ? autoBackupStatus.folderName || 'Pasta selecionada'
                              : 'Nenhuma pasta selecionada'}
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                            {autoBackupStatus.configured
                              ? autoBackupStatus.accessible
                                ? autoBackupStatus.lastSyncedAt
                                  ? `Última cópia: ${new Date(
                                      autoBackupStatus.lastSyncedAt
                                    ).toLocaleString('pt-BR')}`
                                  : 'Pasta pronta · defina a senha para ativar'
                                : 'Permissão revogada · escolha a pasta novamente'
                              : 'Escolha uma pasta (ex.: Documents/Lifeedy) para manter um .lifeedy atualizado automaticamente.'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          hapticImpactLight();
                          void selectAutoBackupFolder().then((ok) => {
                            if (ok) {
                              showTempFeedback('success', 'Pasta de backup automático conectada.');
                            }
                          });
                        }}
                        className="pressable min-h-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>{autoBackupStatus.configured ? 'Alterar' : 'Escolher pasta'}</span>
                      </button>
                    </div>

                    {autoBackupStatus.configured && (
                      <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (autoPassDraft.trim().length < 4) return;
                            setIsSavingAutoPass(true);
                            try {
                              await configureAutoBackupPassphrase(autoPassDraft.trim());
                              setAutoPassDraft('');
                              hapticSuccess();
                              showTempFeedback(
                                'success',
                                'Senha protegida no Android Keystore. Cópia automática pronta.'
                              );
                            } catch (err: any) {
                              showTempFeedback(
                                'error',
                                err?.message || 'Erro ao salvar senha do backup automático.'
                              );
                            } finally {
                              setIsSavingAutoPass(false);
                            }
                          }}
                          className="space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                              <Lock className="w-3 h-3 text-indigo-500" />
                              <span>
                                {autoBackupStatus.hasPassphrase
                                  ? 'Senha do backup automático · Configurada'
                                  : 'Definir senha do backup automático *'}
                              </span>
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="password"
                              minLength={4}
                              value={autoPassDraft}
                              onChange={(e) => setAutoPassDraft(e.target.value)}
                              placeholder={
                                autoBackupStatus.hasPassphrase
                                  ? 'Nova senha (para alterar)'
                                  : 'Mínimo 4 caracteres'
                              }
                              className="lifeedy-field flex-1 min-h-0 h-10 text-xs"
                            />
                            <button
                              type="submit"
                              disabled={isSavingAutoPass || autoPassDraft.trim().length < 4}
                              className="pressable h-10 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              {isSavingAutoPass
                                ? 'Salvando...'
                                : autoBackupStatus.hasPassphrase
                                ? 'Alterar senha'
                                : 'Salvar senha'}
                            </button>
                          </div>
                        </form>

                        <label className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer pt-1">
                          <span>Atualizar arquivo automaticamente após alterações</span>
                          <input
                            type="checkbox"
                            checked={autoBackupStatus.enabled}
                            onChange={(e) => {
                              hapticSelection();
                              toggleAutoBackupEnabled(e.target.checked);
                            }}
                            className="w-4 h-4 rounded accent-indigo-600 shrink-0"
                          />
                        </label>

                        {autoBackupStatus.lastError && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3 py-2">
                            {autoBackupStatus.lastError}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={
                              autoBackupStatus.isSyncing ||
                              !autoBackupStatus.accessible ||
                              !autoBackupStatus.hasPassphrase
                            }
                            onClick={() => {
                              hapticImpactLight();
                              void runAutoFolderBackupNow().then((res) => {
                                if (res.ok) {
                                  hapticSuccess();
                                  showTempFeedback(
                                    'success',
                                    'Cópia cifrada atualizada na pasta do aparelho.'
                                  );
                                } else if (res.error) {
                                  showTempFeedback('error', res.error);
                                }
                              });
                            }}
                            className="pressable min-h-[38px] px-3 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                autoBackupStatus.isSyncing ? 'animate-spin' : ''
                              }`}
                            />
                            <span>
                              {autoBackupStatus.isSyncing
                                ? 'Salvando...'
                                : 'Salvar cópia na pasta agora'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              void disconnectAutoBackupFolder();
                            }}
                            className="min-h-[38px] px-2.5 rounded-xl text-[11px] font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            <span>Desconectar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    No aplicativo Android instalado (APK), você pode vincular uma pasta fixa do celular (como <span className="font-mono text-zinc-700 dark:text-zinc-300">Documents/Lifeedy</span>) para gravar cópias cifradas automáticas.
                  </div>
                )}
              </section>

              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <DiagnosticsAndPermissionsSection mode="vault" />
              </div>
            </div>
          )}

          {/* TAB 3: SEGURANÇA & PERMISSÕES */}
          {activeTab === 'security' && (
            <div role="tabpanel" className="space-y-5">
              <section className="space-y-2.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                  Privacidade e automações
                </span>

                {/* Biometria para Finanças */}
                <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        financeLockEnabled
                          ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <Fingerprint className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                        Biometria em Finanças {financeLockEnabled ? '· Ativa' : ''}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                        {!biometricPlatformSupported
                          ? 'Protege saldos e lançamentos no APK Android'
                          : biometricAvailable
                          ? 'Exige digital, rosto ou senha ao abrir Finanças'
                          : 'Configure digital ou PIN de tela no Android'}
                      </span>
                      {biometricMessage && (
                        <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 block mt-0.5">
                          {biometricMessage}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleFinanceLock}
                    disabled={isCheckingBiometric}
                    className={`pressable min-h-[40px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-60 whitespace-nowrap ${
                      financeLockEnabled
                        ? 'border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                  >
                    {isCheckingBiometric ? 'Validando...' : financeLockEnabled ? 'Desativar' : 'Ativar'}
                  </button>
                </div>

                {/* Leitura Automática de Bancos */}
                <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          bankListenerSupported && bankListenerPermission
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {bankListenerSupported && bankListenerPermission ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <Smartphone className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                          Leitura Financeira{' '}
                          {bankListenerSupported
                            ? bankListenerPermission
                              ? '· Ativa'
                              : '· Inativa'
                            : ''}
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mt-0.5 leading-relaxed">
                          {[
                            bankCaptureSettings.captureBanksEnabled ? 'Bancos' : null,
                            bankCaptureSettings.captureWalletEnabled ? 'Google Wallet' : null,
                            bankCaptureSettings.captureSmsEnabled ? 'SMS' : null,
                            bankCaptureSettings.manualApps.filter((a) => a.enabled).length > 0
                              ? `${bankCaptureSettings.manualApps.filter((a) => a.enabled).length} manual(is)`
                              : null,
                            scheduledValueMessages.filter((m) => m.enabled).length > 0
                              ? `${scheduledValueMessages.filter((m) => m.enabled).length} programada(s)`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Fontes desativadas'}
                        </span>
                      </div>
                    </div>

                    {bankListenerSupported && (
                      <button
                        type="button"
                        onClick={() => void refreshBankListenerPermission()}
                        aria-label="Verificar permissão bancária"
                        title="Verificar permissão bancária"
                        className="pressable w-9 h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {(onOpenBankCaptureInFinance || bankListenerSupported) && (
                    <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                      {onOpenBankCaptureInFinance ? (
                        <button
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            onClose();
                            onOpenBankCaptureInFinance();
                          }}
                          className="pressable min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <span>Configurar em Finanças</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span />
                      )}

                      {bankListenerSupported && (
                        <button
                          type="button"
                          onClick={() => void openBankListenerSettings()}
                          className="pressable min-h-[38px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap ml-auto"
                        >
                          Permissão
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>

              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <DiagnosticsAndPermissionsSection mode="permissions" />
              </div>
            </div>
          )}

          {/* TAB 4: SISTEMA & LOGS (Versão, Atualizações & Diário de Erros) */}
          {activeTab === 'system' && (
            <div role="tabpanel" className="space-y-5">
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Versão e atualizações
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {installedAppVersion}
                    {installedBuildNumber > 0 ? ` · #${installedBuildNumber}` : ''}
                    {' · '}
                    {distributionChannel === 'githubApk' ? 'APK Direto' : 'Web'}
                  </span>
                </div>

                {isNativeApk ? (
                  <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Package className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-mono truncate">
                          {githubRepo}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowRepoConfig((prev) => !prev)}
                          className="pressable min-h-[36px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Settings className="w-3 h-3" />
                          <span>Repo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCheckUpdates()}
                          disabled={isCheckingAppUpdate || isDownloadingNow}
                          className="pressable min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <RefreshCw className={`w-3 h-3 ${isCheckingAppUpdate ? 'animate-spin' : ''}`} />
                          <span>{isCheckingAppUpdate ? 'Buscando...' : 'Buscar atualização'}</span>
                        </button>
                      </div>
                    </div>

                    {showRepoConfig && (
                      <form
                        onSubmit={handleSaveGitHubConfigAndCheck}
                        className="space-y-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                              <GitBranch className="w-3 h-3" /> Repositório
                            </span>
                            <input
                              type="text"
                              required
                              value={githubRepo}
                              onChange={(e) => setGithubRepo(e.target.value)}
                              placeholder="usuario/repositorio"
                              className="lifeedy-field min-h-0 h-10 px-3 text-xs font-mono"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                              <Key className="w-3 h-3" /> Token (opcional)
                            </span>
                            <input
                              type="password"
                              value={githubToken}
                              onChange={(e) => setGithubToken(e.target.value)}
                              placeholder="ghp_..."
                              autoComplete="off"
                              className="lifeedy-field min-h-0 h-10 px-3 text-xs font-mono"
                            />
                          </label>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoCheckUpdates}
                              onChange={(e) => setAutoCheckUpdates(e.target.checked)}
                              className="w-4 h-4 rounded accent-indigo-600"
                            />
                            <span>Verificar automaticamente</span>
                          </label>
                          <button
                            type="submit"
                            disabled={isCheckingAppUpdate || !githubRepo.trim()}
                            className="pressable min-h-[36px] px-3 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Salvar e verificar
                          </button>
                        </div>
                      </form>
                    )}

                    {appUpdateResult?.error ? (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2">
                        <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{appUpdateResult.error}</span>
                        </div>
                        <a
                          href={appUpdateResult.actionsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" /> Abrir GitHub Actions
                        </a>
                      </div>
                    ) : appUpdateResult?.hasUpdate ? (
                      <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Nova versão disponível: {appUpdateResult.latestVersion}</span>
                          </div>
                          {installTarget?.size ? (
                            <span className="text-[11px] font-mono tabular-nums text-indigo-600/80 dark:text-indigo-300/80">
                              {formatFileSize(installTarget.size)}
                            </span>
                          ) : null}
                        </div>

                        {isDownloadingNow && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                              <span>
                                {updateDownloadState.status === 'extracting'
                                  ? 'Extraindo APK...'
                                  : updateDownloadState.status === 'verifying'
                                  ? 'Verificando pacote...'
                                  : 'Baixando atualização...'}
                              </span>
                              <span>{updateDownloadState.progress}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-indigo-200/70 dark:bg-indigo-900 overflow-hidden">
                              <div
                                className="h-full bg-indigo-600 rounded-full transition-all duration-150"
                                style={{
                                  width: `${Math.max(4, Math.min(100, updateDownloadState.progress))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}

                        {updateDownloadState.status === 'permission_required' && (
                          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
                            <p className="text-[11px] text-amber-800 dark:text-amber-200">
                              Autorize o Lifeedy a instalar atualizações nas configurações do Android. Ao voltar, a instalação abrirá sozinha.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void openUnknownSourcesAndAwaitReturn()}
                                className="pressable min-h-[36px] px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Permitir instalação
                              </button>
                              <button
                                type="button"
                                onClick={() => void retryInstallPendingApk()}
                                className="pressable min-h-[36px] px-3 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer"
                              >
                                Já permiti
                              </button>
                            </div>
                          </div>
                        )}

                        {updateDownloadState.status === 'installer_launched' && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                            Instalador do Android aberto. Confirme em &ldquo;Atualizar&rdquo; — seus dados serão mantidos.
                          </p>
                        )}

                        {updateDownloadState.status === 'error' &&
                          updateDownloadState.error &&
                          (/assinatura digital|signature/i.test(updateDownloadState.error) ? (
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2 text-[11px] text-amber-900 dark:text-amber-200">
                              <p className="font-bold">Troca única de assinatura do APK</p>
                              <p className="leading-relaxed">
                                Esta versão instalada usa uma chave antiga diferente da atualização. Exporte um backup (.lifeedy), baixe o novo APK pelo navegador, desinstale esta versão e instale o novo arquivo (as próximas atualizações voltarão a ser diretas).
                              </p>
                              <div className="flex flex-wrap gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticSelection();
                                    setActiveTab('account');
                                    setIsEncryptedExportOpen(true);
                                  }}
                                  className="pressable min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Fazer backup (.lifeedy)
                                </button>
                                {(appUpdateResult.apkAsset?.browser_download_url ||
                                  appUpdateResult.latestRelease?.html_url) && (
                                  <a
                                    href={
                                      appUpdateResult.apkAsset?.browser_download_url ||
                                      appUpdateResult.latestRelease?.html_url
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="pressable min-h-[36px] px-3 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 text-xs font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Baixar APK no navegador</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          ) : (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400">
                              {updateDownloadState.error}
                            </p>
                          ))}

                        {!isDownloadingNow && updateDownloadState.status !== 'permission_required' && (
                          <div className="flex flex-wrap gap-2">
                            {nativeSelfUpdate &&
                              installTarget &&
                              (installTarget.kind === 'release_apk' ||
                                installTarget.kind === 'actions_artifact_zip') ? (
                              <button
                                type="button"
                                onClick={() => void startInAppUpdate()}
                                className="pressable min-h-[38px] px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Atualizar agora</span>
                              </button>
                            ) : installTarget ? (
                              <button
                                type="button"
                                onClick={() => void startInAppUpdate()}
                                className="pressable min-h-[38px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>
                                  {installTarget.kind === 'external_page'
                                    ? 'Abrir página de download'
                                    : `Baixar APK${installTarget.size ? ` (${formatFileSize(installTarget.size)})` : ''}`}
                                </span>
                              </button>
                            ) : null}

                            {appUpdateResult.latestRelease?.html_url && (
                              <a
                                href={appUpdateResult.latestRelease.html_url}
                                target="_blank"
                                rel="noreferrer"
                                className="pressable min-h-[38px] px-3 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Release</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                        <span className="flex items-center gap-1.5 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {appUpdateResult ? 'Aplicativo atualizado' : 'Versão local pronta'}
                        </span>
                        <button
                          type="button"
                          onClick={handleHardRefresh}
                          disabled={isRefreshingCache}
                          className="text-xs font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[32px]"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCache ? 'animate-spin' : ''}`} />
                          <span>Recarregar app</span>
                        </button>
                      </div>
                    )}

                    {appUpdateResult?.recentCommits && appUpdateResult.recentCommits.length > 0 && (
                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1">
                        {appUpdateResult.recentCommits.slice(0, 2).map((commit) => (
                          <a
                            key={commit.sha}
                            href={commit.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-300 hover:text-indigo-600"
                          >
                            <span className="truncate flex items-center gap-1.5">
                              <GitCommit className="w-3 h-3 shrink-0 text-zinc-400" />
                              <span className="font-mono text-indigo-600 dark:text-indigo-400">
                                {commit.shortSha}
                              </span>
                              <span className="truncate">{commit.message}</span>
                            </span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block">
                          Versão Web ativa
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                          Atualizações aplicadas automaticamente ao recarregar o navegador
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleHardRefresh}
                      disabled={isRefreshingCache}
                      className="pressable min-h-[36px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCache ? 'animate-spin' : ''}`} />
                      <span>Recarregar app</span>
                    </button>
                  </div>
                )}
              </section>

              {(isNativeApk || hasCustomServerUrl) && (
                <section className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                  <form
                    onSubmit={handleSaveServerUrl}
                    className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>URL Web do Lifeedy (Login Google &amp; IA)</span>
                      </span>
                      {hasCustomServerUrl && (
                        <button
                          type="button"
                          onClick={handleClearCustomServerUrl}
                          className="text-[11px] font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Necessária no APK para autenticar o Google Drive com segurança via Chrome. O leitor de cupons offline segue funcionando sem servidor.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={serverUrlDraft}
                        onChange={(e) => setServerUrlDraft(e.target.value)}
                        placeholder="https://seu-app.run.app"
                        className="lifeedy-field flex-1 min-w-0 min-h-0 h-10 px-3 text-xs font-mono"
                      />
                      <button
                        type="submit"
                        disabled={!serverUrlDraft.trim() || isTestingServerUrl}
                        className="pressable h-10 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {isTestingServerUrl ? 'Testando...' : 'Salvar URL'}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <DiagnosticsAndPermissionsSection mode="logs" />
              </div>
            </div>
          )}
        </div>
      </div>

      <EncryptedBackupExportModal
        isOpen={isEncryptedExportOpen}
        onClose={() => setIsEncryptedExportOpen(false)}
        onExported={() => showTempFeedback('success', 'Backup cifrado (.lifeedy) salvo com sucesso!')}
      />

      <BackupImportModal
        pendingFile={pendingImportFile}
        onClose={() => setPendingImportFile(null)}
        onImported={() => showTempFeedback('success', 'Backup restaurado com sucesso!')}
      />
    </div>
  );
};
