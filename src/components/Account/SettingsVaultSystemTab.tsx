import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileKey2,
  FolderOpen,
  FolderSync,
  GitBranch,
  GitCommit,
  Globe,
  Key,
  Lock,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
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
import { GoogleSignInButton } from '../Common/GoogleSignInButton';
import { DiagnosticsAndPermissionsSection } from './DiagnosticsAndPermissionsSection';

interface SettingsVaultSystemTabProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenEncryptedExport: () => void;
  onSelectImportFile: (file: { name: string; size: number; content: string }) => void;
  onShowFeedback: (type: 'success' | 'error', text: string) => void;
}

const formatFileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export const SettingsVaultSystemTab: React.FC<SettingsVaultSystemTabProps> = ({
  isOpen,
  onClose,
  onOpenEncryptedExport,
  onSelectImportFile,
  onShowFeedback,
}) => {
  const {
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
  const { transactions, financialGoals } = useFinance();
  const { tasks, localEvents, draftNotes } = usePlanner();

  const [autoPassDraft, setAutoPassDraft] = useState('');
  const [isSavingAutoPass, setIsSavingAutoPass] = useState(false);
  const [drivePassDraft, setDrivePassDraft] = useState('');
  const [showDrivePass, setShowDrivePass] = useState(false);
  const [isOperatingDrive, setIsOperatingDrive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const serverUrlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const config = getStoredGitHubConfig();
    setGithubRepo(config.repo);
    setGithubToken(config.token);
    setAutoCheckUpdates(config.autoCheck);
    setServerUrlDraft(getConfiguredAppServerUrl());
    setHasCustomServerUrl(Boolean(getCustomAppServerUrl()));
  }, [isOpen]);

  const handleGoogleSignIn = async () => {
    hapticImpactLight();
    const res = await signInWithGoogleAccount();
    if (res.ok) {
      hapticSuccess();
      onShowFeedback(
        'success',
        res.profile?.email
          ? `Conta Google conectada: ${res.profile.email}`
          : 'Conta Google conectada ao Google Drive e Agenda.'
      );
    } else if (res.error) {
      onShowFeedback('error', res.error);
    }
  };

  const handleGoogleSignOut = async () => {
    hapticSelection();
    await signOutGoogleAccount();
    setDrivePassDraft('');
    onShowFeedback('success', 'Conta Google desconectada deste aparelho.');
  };

  const handleSaveDriveSessionPassphrase = (e: React.FormEvent) => {
    e.preventDefault();
    hapticImpactLight();
    const ok = setDriveSessionPassphrase(drivePassDraft);
    if (ok) {
      setDrivePassDraft('');
      hapticSuccess();
      onShowFeedback('success', 'Senha da sessão definida para cifrar backups do Google Drive.');
    }
  };

  const handleToggleDriveAutoSync = (nextEnabled: boolean) => {
    hapticSelection();
    if (!nextEnabled) {
      enableDriveAutoSync(false);
      onShowFeedback('success', 'Sincronização automática no Google Drive desativada.');
      return;
    }

    const draftClean = drivePassDraft.trim();
    if (draftClean.length < 4 && !googleDriveState.hasSessionPassphrase) {
      onShowFeedback(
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
        onShowFeedback('success', 'Sincronização automática no Google Drive ativada.');
      },
    });
  };

  const handleManualSaveToDrive = () => {
    hapticImpactLight();
    if (!googleDriveState.hasActiveDriveSession) {
      onShowFeedback('error', 'Conecte ou reconecte sua conta Google para enviar ao Drive.');
      return;
    }

    const draftClean = drivePassDraft.trim();
    if (draftClean.length < 4 && !googleDriveState.hasSessionPassphrase) {
      onShowFeedback(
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
          onShowFeedback('success', 'Backup cifrado (.lifeedy) salvo no Google Drive!');
        } else if (res.error) {
          onShowFeedback('error', res.error);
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
        onSelectImportFile({
          name: res.name || 'Lifeedy_Backup.lifeedy',
          size: res.size || res.content.length,
          content: res.content,
        });
      } else if (res.error) {
        onShowFeedback('error', res.error);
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
            onShowFeedback('success', 'Backup removido do Google Drive.');
          } else if (res.error) {
            onShowFeedback('error', res.error);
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
        onSelectImportFile({
          name: file.name,
          size: file.size,
          content,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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
      onShowFeedback('error', repoCheck.error || 'Repositório GitHub inválido.');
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
      onShowFeedback('error', res.error || 'URL do servidor inválida.');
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
      onShowFeedback(probe.ok ? 'success' : 'error', probe.message);
    } finally {
      setIsTestingServerUrl(false);
    }
  };

  const handleClearCustomServerUrl = () => {
    hapticImpactLight();
    clearCustomAppServerUrl();
    setHasCustomServerUrl(false);
    setServerUrlDraft(getBuiltInAppServerUrl());
    onShowFeedback('success', 'URL personalizada removida. Usando padrão do build.');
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

  const nativeSelfUpdate = isNativeSelfUpdateSupported();
  const isNativeApk = Capacitor.isNativePlatform();
  const installTarget = resolveInstallableUpdateTarget(appUpdateResult, githubToken);
  const isDownloadingNow =
    updateDownloadState.status === 'downloading' ||
    updateDownloadState.status === 'extracting' ||
    updateDownloadState.status === 'verifying';

  return (
    <div role="tabpanel" className="space-y-5">
      {/* Backup na Nuvem (Google Drive · .lifeedy) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3]">
            Conta Google &amp; Backup na nuvem (.lifeedy)
          </span>
          {googleDriveState.googleUser && googleDriveState.hasActiveDriveSession && (
            <button
              type="button"
              disabled={googleDriveState.isCheckingDrive || googleDriveState.isSyncingDrive}
              onClick={() => {
                hapticSelection();
                void refreshDriveBackupFile();
              }}
              className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${googleDriveState.isCheckingDrive ? 'animate-spin' : ''}`}
              />
              <span>Atualizar status</span>
            </button>
          )}
        </div>

        <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] space-y-3 bg-[#FFFFFF] dark:bg-[#1A1C21]">
          {!googleDriveState.googleUser ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
                  Conecte sua conta Google para sincronizar o Google Agenda e manter um backup cifrado por senha (.lifeedy) no seu Google Drive, mantendo disponibilidade completa offline no aparelho.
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
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F3F4F6] dark:border-[#22252C]">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block truncate">
                    {googleDriveState.googleUser.displayName || 'Conta Google'}
                  </span>
                  {googleDriveState.googleUser.email && (
                    <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                      {googleDriveState.googleUser.email}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  className="text-[11px] font-semibold text-[#6B7280] hover:text-[#B93842] dark:text-[#A1A6B3] dark:hover:text-[#E06A72] cursor-pointer shrink-0"
                >
                  Sair
                </button>
              </div>
              <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
                Por segurança, as permissões do Google Drive, Google Agenda e a senha de cifragem não ficam gravadas entre sessões. Reconecte para sincronizar eventos ou enviar/restaurar backups.
              </p>
              <GoogleSignInButton
                onClick={() => void handleGoogleSignIn()}
                loading={googleDriveState.isAuthBusy}
                label="Reconectar Google (Drive e Agenda)"
                className="w-full sm:w-auto"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-[#F3F4F6] dark:border-[#22252C]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block truncate">
                      {googleDriveState.googleUser.email ||
                        googleDriveState.googleUser.displayName ||
                        'Google Drive conectado'}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3] block truncate">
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
                  className="min-h-[34px] px-2.5 rounded-full text-[11px] font-semibold text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#B93842] dark:hover:text-[#E06A72] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair</span>
                </button>
              </div>

              {googleDriveState.lastSyncedAt && (
                <p className="text-[11px] text-[#246A49] dark:text-[#4AA878] font-medium tabular-nums">
                  Último envio nesta conta: {new Date(googleDriveState.lastSyncedAt).toLocaleString('pt-BR')}
                </p>
              )}

              {googleDriveState.pendingCloudSync && (
                <p className="text-[11px] text-[#8C5E22] dark:text-[#E2C8A0] bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] rounded-xl px-3 py-2">
                  Alterações pendentes na fila — serão enviadas ao Drive assim que houver internet e senha ativa nesta sessão.
                </p>
              )}

              <form onSubmit={handleSaveDriveSessionPassphrase} className="space-y-1.5">
                <span className="text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center gap-1">
                  <Lock className="w-3 h-3 text-[#8C5E22] dark:text-[#E2C8A0]" />
                  <span>
                    {googleDriveState.hasSessionPassphrase
                      ? 'Senha da sessão (.lifeedy) · Ativa'
                      : 'Senha para cifrar no Drive (.lifeedy) *'}
                  </span>
                </span>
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
                      className="pressable absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] cursor-pointer"
                    >
                      {showDrivePass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={drivePassDraft.trim().length < 4}
                    className="pressable h-10 px-4 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#24272E] hover:bg-[#F2F3F5] dark:hover:bg-[#2F333C] disabled:opacity-40 text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {googleDriveState.hasSessionPassphrase ? 'Atualizar' : 'Definir'}
                  </button>
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3]">
                  A senha fica apenas na memória durante esta sessão e cifra seus dados antes de sair do aparelho.
                </p>
              </form>

              <label className="flex items-center justify-between gap-2 text-xs text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer pt-1">
                <span>Sincronizar automaticamente após cada alteração</span>
                <input
                  type="checkbox"
                  checked={googleDriveState.autoSyncEnabled}
                  onChange={(e) => handleToggleDriveAutoSync(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] shrink-0"
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={
                    googleDriveState.isSyncingDrive ||
                    isOperatingDrive ||
                    (!googleDriveState.hasSessionPassphrase && drivePassDraft.trim().length < 4)
                  }
                  onClick={handleManualSaveToDrive}
                  className="pressable flex-1 min-w-[170px] min-h-[44px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] disabled:opacity-45 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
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
                      className="pressable min-h-[44px] px-4 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#24272E] hover:bg-[#F2F3F5] dark:hover:bg-[#2F333C] disabled:opacity-45 text-[#1A1B1E] dark:text-[#F4F5F7] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#1A1B1E] dark:text-[#F4F5F7] shrink-0" />
                      <span>Restaurar do Drive</span>
                    </button>

                    <button
                      type="button"
                      disabled={googleDriveState.isSyncingDrive || isOperatingDrive}
                      onClick={handleDeleteFromDrive}
                      aria-label="Remover backup do Google Drive"
                      title="Remover backup do Google Drive"
                      className="pressable min-h-[44px] px-3.5 rounded-full border border-[#E7BFC3] dark:border-[#55262A] text-[#B93842] dark:text-[#E06A72] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] disabled:opacity-45 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
            <p className="text-[11px] font-medium text-[#B93842] dark:text-[#E06A72] bg-[#F7E5E7] dark:bg-[#2B1719] border border-[#E7BFC3] dark:border-[#55262A] rounded-xl px-3 py-2">
              {googleDriveState.authError || googleDriveState.driveError}
            </p>
          )}
          {isNativeApk && (!getConfiguredAppServerUrl() || Boolean(googleDriveState.authError)) && (
            <button
              type="button"
              onClick={() => serverUrlInputRef.current?.focus()}
              className="pressable text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Configurar URL Web abaixo</span>
            </button>
          )}
        </div>
      </section>

      {/* Backup Portátil Cifrado */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3]">
            Backup portátil cifrado (.lifeedy · offline)
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3]">
            {tasks.length} tar. · {localEvents.length} ev. · {transactions.length} lanç. ·{' '}
            {financialGoals.length + draftNotes.length} metas/notas
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] space-y-3 bg-[#FFFFFF] dark:bg-[#1A1C21]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pb-2 border-b border-[#F3F4F6] dark:border-[#22252C]">
            <span className="text-[#6B7280] dark:text-[#A1A6B3] font-medium">
              Último backup portátil
            </span>
            <span
              className={`font-semibold tabular-nums ${
                backupHealth.level === 'healthy'
                  ? 'text-[#246A49] dark:text-[#4AA878]'
                  : backupHealth.level === 'warning'
                  ? 'text-[#8C5E22] dark:text-[#E2C8A0]'
                  : 'text-[#9CA3AF] dark:text-[#A1A6B3]'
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

          <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
            Gere um arquivo protegido por senha (AES-256) para guardar seus dados no celular, enviar para você mesmo ou restaurar ao trocar de aparelho.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticImpactLight();
                onOpenEncryptedExport();
              }}
              className="pressable min-h-[44px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileKey2 className="w-4 h-4 shrink-0" />
              <span>Criar backup cifrado</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pressable min-h-[44px] px-4 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#24272E] hover:bg-[#F2F3F5] dark:hover:bg-[#2F333C] text-[#1A1B1E] dark:text-[#F4F5F7] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#1A1B1E] dark:text-[#F4F5F7] shrink-0" />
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

          <div className="pt-2 border-t border-[#F3F4F6] dark:border-[#22252C] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3]">
              Precisa de formato aberto sem senha?
            </span>
            <button
              type="button"
              onClick={() => {
                hapticImpactLight();
                void exportBackupJson({ share: isNativeApk }).then(() => {
                  onShowFeedback(
                    'success',
                    isNativeApk
                      ? 'Backup JSON pronto para compartilhamento.'
                      : 'Arquivo JSON simples baixado.'
                  );
                });
              }}
              className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isNativeApk ? 'Exportar JSON' : 'Baixar JSON simples'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Pasta Automática Android (Storage Access Framework) */}
      <section className="space-y-2.5">
        <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
          Cópia automática em pasta do aparelho
        </span>

        {autoBackupStatus.supported ? (
          <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    autoBackupStatus.configured && autoBackupStatus.accessible
                      ? 'bg-[#E5F2EC] dark:bg-[#172B22] text-[#246A49] dark:text-[#4AA878]'
                      : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280]'
                  }`}
                >
                  <FolderSync className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block truncate">
                    {autoBackupStatus.configured
                      ? autoBackupStatus.folderName || 'Pasta selecionada'
                      : 'Nenhuma pasta selecionada'}
                  </span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block">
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
                      onShowFeedback('success', 'Pasta de backup automático conectada.');
                    }
                  });
                }}
                className="pressable min-h-[40px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#8C5E22] dark:text-[#E2C8A0]" />
                <span>{autoBackupStatus.configured ? 'Alterar' : 'Escolher pasta'}</span>
              </button>
            </div>

            {autoBackupStatus.configured && (
              <div className="pt-2.5 border-t border-[#F3F4F6] dark:border-[#22252C] space-y-2.5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (autoPassDraft.trim().length < 4) return;
                    setIsSavingAutoPass(true);
                    try {
                      await configureAutoBackupPassphrase(autoPassDraft.trim());
                      setAutoPassDraft('');
                      hapticSuccess();
                      onShowFeedback(
                        'success',
                        'Senha protegida no Android Keystore. Cópia automática pronta.'
                      );
                    } catch (err: any) {
                      onShowFeedback(
                        'error',
                        err?.message || 'Erro ao salvar senha do backup automático.'
                      );
                    } finally {
                      setIsSavingAutoPass(false);
                    }
                  }}
                  className="space-y-1.5"
                >
                  <span className="text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#8C5E22] dark:text-[#E2C8A0]" />
                    <span>
                      {autoBackupStatus.hasPassphrase
                        ? 'Senha do backup automático · Configurada'
                        : 'Definir senha do backup automático *'}
                    </span>
                  </span>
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
                      className="pressable h-10 px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {isSavingAutoPass
                        ? 'Salvando...'
                        : autoBackupStatus.hasPassphrase
                        ? 'Alterar senha'
                        : 'Salvar senha'}
                    </button>
                  </div>
                </form>

                <label className="flex items-center justify-between gap-2 text-xs text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer pt-1">
                  <span>Atualizar arquivo automaticamente após alterações</span>
                  <input
                    type="checkbox"
                    checked={autoBackupStatus.enabled}
                    onChange={(e) => {
                      hapticSelection();
                      toggleAutoBackupEnabled(e.target.checked);
                    }}
                    className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] shrink-0"
                  />
                </label>

                {autoBackupStatus.lastError && (
                  <p className="text-[11px] text-[#B93842] dark:text-[#E06A72] bg-[#F7E5E7] dark:bg-[#2B1719] border border-[#E7BFC3] dark:border-[#55262A] rounded-xl px-3 py-2">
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
                          onShowFeedback(
                            'success',
                            'Cópia cifrada atualizada na pasta do aparelho.'
                          );
                        } else if (res.error) {
                          onShowFeedback('error', res.error);
                        }
                      });
                    }}
                    className="pressable min-h-[38px] px-3.5 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${autoBackupStatus.isSyncing ? 'animate-spin' : ''}`}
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
                    className="min-h-[38px] px-3 rounded-full text-[11px] font-semibold text-[#6B7280] hover:text-[#B93842] dark:text-[#A1A6B3] dark:hover:text-[#E06A72] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Desconectar</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] text-xs text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
            No aplicativo Android instalado (APK), você pode vincular uma pasta fixa do celular (como <span className="font-mono text-[#1A1B1E] dark:text-[#F4F5F7]">Documents/Lifeedy</span>) para gravar cópias cifradas automáticas.
          </div>
        )}
      </section>

      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35]">
        <DiagnosticsAndPermissionsSection mode="vault" />
      </div>

      {/* Versão e Atualizações */}
      <section className="space-y-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3]">
            Versão e atualizações
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3]">
            {installedAppVersion}
            {installedBuildNumber > 0 ? ` · #${installedBuildNumber}` : ''}
            {' · '}
            {distributionChannel === 'githubApk' ? 'APK Direto' : 'Web'}
          </span>
        </div>

        {isNativeApk ? (
          <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Package className="w-4 h-4 text-[#8C5E22] dark:text-[#E2C8A0] shrink-0" />
                <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] font-mono truncate">
                  {githubRepo}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowRepoConfig((prev) => !prev)}
                  className="pressable min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[11px] font-semibold text-[#6B7280] dark:text-[#A1A6B3] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Settings className="w-3 h-3" />
                  <span>Repo</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCheckUpdates()}
                  disabled={isCheckingAppUpdate || isDownloadingNow}
                  className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 ${isCheckingAppUpdate ? 'animate-spin' : ''}`} />
                  <span>{isCheckingAppUpdate ? 'Buscando...' : 'Buscar atualização'}</span>
                </button>
              </div>
            </div>

            {showRepoConfig && (
              <form
                onSubmit={handleSaveGitHubConfigAndCheck}
                className="space-y-2.5 pt-2.5 border-t border-[#F3F4F6] dark:border-[#22252C]"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[#6B7280] dark:text-[#A1A6B3] flex items-center gap-1">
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
                    <span className="text-[11px] font-semibold text-[#6B7280] dark:text-[#A1A6B3] flex items-center gap-1">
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
                  <label className="flex items-center gap-2 text-[11px] text-[#6B7280] dark:text-[#A1A6B3] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCheckUpdates}
                      onChange={(e) => setAutoCheckUpdates(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7]"
                    />
                    <span>Verificar automaticamente</span>
                  </label>
                  <button
                    type="submit"
                    disabled={isCheckingAppUpdate || !githubRepo.trim()}
                    className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] dark:text-[#111215] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Salvar e verificar
                  </button>
                </div>
              </form>
            )}

            {appUpdateResult?.error ? (
              <div className="p-3 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] space-y-2">
                <div className="flex items-start gap-2 text-xs text-[#8C5E22] dark:text-[#E2C8A0]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{appUpdateResult.error}</span>
                </div>
                <a
                  href={appUpdateResult.actionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-[#8C5E22] dark:text-[#E2C8A0] inline-flex items-center gap-1 hover:underline"
                >
                  <ExternalLink className="w-3 h-3" /> Abrir GitHub Actions
                </a>
              </div>
            ) : appUpdateResult?.hasUpdate ? (
              <div className="p-3 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#8C5E22] dark:text-[#E2C8A0]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Nova versão disponível: {appUpdateResult.latestVersion}</span>
                  </div>
                  {installTarget?.size ? (
                    <span className="text-[11px] font-mono tabular-nums text-[#8C5E22] dark:text-[#E2C8A0]">
                      {formatFileSize(installTarget.size)}
                    </span>
                  ) : null}
                </div>

                {isDownloadingNow && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]">
                      <span>
                        {updateDownloadState.status === 'extracting'
                          ? 'Extraindo APK...'
                          : updateDownloadState.status === 'verifying'
                          ? 'Verificando pacote...'
                          : 'Baixando atualização...'}
                      </span>
                      <span>{updateDownloadState.progress}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#E5E7EB] dark:bg-[#2A2D35] overflow-hidden">
                      <div
                        className="h-full bg-[#1A1B1E] dark:bg-[#F4F5F7] rounded-full transition-all duration-150"
                        style={{
                          width: `${Math.max(4, Math.min(100, updateDownloadState.progress))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {updateDownloadState.status === 'permission_required' && (
                  <div className="p-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E9D9BE] dark:border-[#4A3B26] space-y-2">
                    <p className="text-[11px] text-[#8C5E22] dark:text-[#E2C8A0]">
                      Autorize o aplicativo a instalar atualizações nas configurações do Android. Ao voltar, a instalação abrirá sozinha.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void openUnknownSourcesAndAwaitReturn()}
                        className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer"
                      >
                        Permitir instalação
                      </button>
                      <button
                        type="button"
                        onClick={() => void retryInstallPendingApk()}
                        className="pressable min-h-[36px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold cursor-pointer"
                      >
                        Já permiti
                      </button>
                    </div>
                  </div>
                )}

                {updateDownloadState.status === 'installer_launched' && (
                  <p className="text-[11px] text-[#246A49] dark:text-[#4AA878] font-medium">
                    Instalador do Android aberto. Confirme em &ldquo;Atualizar&rdquo; — seus dados serão mantidos.
                  </p>
                )}

                {updateDownloadState.status === 'error' &&
                  updateDownloadState.error &&
                  (/assinatura digital|signature/i.test(updateDownloadState.error) ? (
                    <div className="p-3 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E9D9BE] dark:border-[#4A3B26] space-y-2 text-[11px] text-[#8C5E22] dark:text-[#E2C8A0]">
                      <p className="font-bold">Troca única de assinatura do APK</p>
                      <p className="leading-relaxed">
                        Esta versão instalada usa uma chave antiga diferente da atualização. Exporte um backup (.lifeedy), baixe o novo APK pelo navegador, desinstale esta versão e instale o novo arquivo.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            onOpenEncryptedExport();
                          }}
                          className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer"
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
                            className="pressable min-h-[36px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar APK no navegador</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#B93842] dark:text-[#E06A72]">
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
                        className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Atualizar agora</span>
                      </button>
                    ) : installTarget ? (
                      <button
                        type="button"
                        onClick={() => void startInAppUpdate()}
                        className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                        className="pressable min-h-[38px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Release</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-[#246A49] dark:text-[#4AA878]">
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
              <div className="pt-2 border-t border-[#F3F4F6] dark:border-[#22252C] space-y-1">
                {appUpdateResult.recentCommits.slice(0, 2).map((commit) => (
                  <a
                    key={commit.sha}
                    href={commit.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]"
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <GitCommit className="w-3 h-3 shrink-0 text-[#9CA3AF]" />
                      <span className="font-mono text-[#E05A47] dark:text-[#F08070]">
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
          <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#246A49] dark:text-[#4AA878] shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                  Versão Web ativa
                </span>
                <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                  Atualizações aplicadas automaticamente ao recarregar o navegador
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleHardRefresh}
              disabled={isRefreshingCache}
              className="pressable min-h-[36px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCache ? 'animate-spin' : ''}`} />
              <span>Recarregar app</span>
            </button>
          </div>
        )}
      </section>

      {(isNativeApk || hasCustomServerUrl) && (
        <section className="pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35]">
          <form
            onSubmit={handleSaveServerUrl}
            className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#8C5E22] dark:text-[#E2C8A0]" />
                <span>URL Web do Servidor (Login Google &amp; IA)</span>
              </span>
              {hasCustomServerUrl && (
                <button
                  type="button"
                  onClick={handleClearCustomServerUrl}
                  className="text-[11px] font-semibold text-[#6B7280] hover:text-[#B93842] dark:hover:text-[#E06A72] cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
              Necessária no APK para autenticar o Google Drive e o Google Agenda com segurança via Chrome. O leitor de cupons offline segue funcionando sem servidor.
            </p>
            <div className="flex gap-2">
              <input
                ref={serverUrlInputRef}
                type="url"
                value={serverUrlDraft}
                onChange={(e) => setServerUrlDraft(e.target.value)}
                placeholder="https://seu-app.run.app"
                className="lifeedy-field flex-1 min-w-0 min-h-0 h-10 px-3 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={!serverUrlDraft.trim() || isTestingServerUrl}
                className="pressable h-10 px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                {isTestingServerUrl ? 'Testando...' : 'Salvar URL'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35]">
        <DiagnosticsAndPermissionsSection mode="logs" />
      </div>

      {/* Reiniciar dados locais */}
      <section className="pt-4 border-t border-[#E5E7EB] dark:border-[#2A2D35] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
            Reiniciar dados locais
          </span>
          <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block">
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
          className="pressable min-h-[40px] px-4 rounded-full border border-[#E7BFC3] dark:border-[#55262A] text-xs font-semibold text-[#B93842] dark:text-[#E06A72] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Recomeçar do zero</span>
        </button>
      </section>
    </div>
  );
};
