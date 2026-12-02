import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Cloud,
  Download,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { useWorkspace } from '../../context/AppContext';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  getConfiguredAppServerUrl,
  probeAppServerUrl,
  saveCustomAppServerUrl,
} from '../../utils/appServerUrl';
import { BackupImportModal } from '../Backup/BackupModals';
import { GoogleSignInButton } from '../Common/GoogleSignInButton';

function formatBytesLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const OnboardingView: React.FC = () => {
  const {
    theme,
    setThemeMode,
    userName,
    completeOnboarding,
    googleDriveState,
    signInWithGoogleAccount,
    signOutGoogleAccount,
    downloadDriveBackupForRestore,
  } = useWorkspace();

  const [nameInput, setNameInput] = useState(userName || '');
  const [pendingRestoreFile, setPendingRestoreFile] = useState<{
    name: string;
    size: number;
    content: string;
  } | null>(null);
  const [isDownloadingDrive, setIsDownloadingDrive] = useState(false);
  const [driveActionError, setDriveActionError] = useState<string | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [hasServerUrl, setHasServerUrl] = useState<boolean>(() => Boolean(getConfiguredAppServerUrl()));
  const [serverUrlDraft, setServerUrlDraft] = useState<string>(() => getConfiguredAppServerUrl());
  const [isTestingServerUrl, setIsTestingServerUrl] = useState(false);
  const autoFilledUidRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNativeApk = Capacitor.isNativePlatform();

  const {
    googleUser,
    hasActiveDriveSession,
    isAuthBusy,
    authError,
    driveBackupFile,
    isCheckingDrive,
    driveError,
  } = googleDriveState;

  useEffect(() => {
    setAvatarLoadError(false);
  }, [googleUser?.photoURL]);

  useEffect(() => {
    if (!googleUser?.uid || !googleUser.displayName) return;
    if (autoFilledUidRef.current === googleUser.uid) return;
    autoFilledUidRef.current = googleUser.uid;
    setNameInput((prev) => (prev.trim() ? prev : googleUser.displayName || ''));
  }, [googleUser?.uid, googleUser?.displayName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    completeOnboarding(nameInput.trim());
  };

  const handleGoogleSignIn = async () => {
    hapticImpactLight();
    setDriveActionError(null);
    const res = await signInWithGoogleAccount();
    if (res.ok) {
      hapticSuccess();
      if (res.profile?.displayName && !nameInput.trim()) {
        setNameInput(res.profile.displayName);
      }
    }
  };

  const handleRestoreFromDrive = async () => {
    if (!driveBackupFile) return;
    hapticImpactLight();
    setIsDownloadingDrive(true);
    setDriveActionError(null);
    try {
      const res = await downloadDriveBackupForRestore(driveBackupFile.id);
      if (res.ok && res.content) {
        setPendingRestoreFile({
          name: res.name || driveBackupFile.name,
          size: res.size || res.content.length,
          content: res.content,
        });
      } else if (res.error) {
        setDriveActionError(res.error);
      }
    } finally {
      setIsDownloadingDrive(false);
    }
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result;
      if (typeof content === 'string') {
        setPendingRestoreFile({
          name: file.name,
          size: file.size,
          content,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const visibleCloudError = driveActionError || authError || driveError;

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#110E0D] text-[#1D1816] dark:text-[#F5EFE6] flex flex-col overflow-y-auto px-4 pt-[calc(max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))+2rem)] pb-[calc(max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px))+var(--keyboard-inset,0px)+2rem)] transition-colors">
      <div className="w-full max-w-lg mx-auto my-auto bg-white dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-3xl p-6 sm:p-8 space-y-6">
        {/* Marca & Boas-vindas */}
        <header className="space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl border border-[#D8CFC0] dark:border-[#3A322D] bg-[#FAF7F2] dark:bg-[#231D1A] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center font-display text-lg font-semibold leading-none">
              L
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6]">
              Livedia
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6] text-balance">
            Seu espaço privado e offline
          </h1>
          <p className="text-sm text-[#5C534E] dark:text-[#AFA69F] leading-relaxed">
            Funciona offline no cofre do aparelho e permite conectar sua conta Google para restaurar ou guardar backup cifrado (.lifeedy) no Drive.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. Nome do Usuário */}
          <div className="space-y-2">
            <label
              htmlFor="onboarding-name"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Como gostaria de ser chamado? *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="onboarding-name"
                type="text"
                required
                autoComplete="name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Digite seu nome"
                className="lifeedy-field h-12 pl-10 pr-4 rounded-2xl"
              />
            </div>
          </div>

          {/* 2. Tema Visual */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Tema visual
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setThemeMode('light');
                }}
                className={`pressable min-h-[56px] p-3.5 rounded-2xl border flex items-center justify-between transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'border-[#A9442E] dark:border-[#E07A5F] bg-[#F4E6DF]/70 dark:bg-[#2B1F1B]/70 text-[#A9442E] dark:text-[#E07A5F]'
                    : 'border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#241E1B]/60 text-[#1D1816] dark:text-[#F5EFE6] hover:border-[#D8CFC0] dark:hover:border-[#3A322D]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold">
                  <Sun className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />
                  Claro
                </span>
                {theme === 'light' && <Check className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setThemeMode('dark');
                }}
                className={`pressable min-h-[56px] p-3.5 rounded-2xl border flex items-center justify-between transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'border-[#A9442E] dark:border-[#E07A5F] bg-[#F4E6DF]/70 dark:bg-[#2B1F1B]/70 text-[#A9442E] dark:text-[#E07A5F]'
                    : 'border-[#E5DEC9] dark:border-[#2C2522] bg-[#FAF7F2] dark:bg-[#241E1B]/60 text-[#1D1816] dark:text-[#F5EFE6] hover:border-[#D8CFC0] dark:hover:border-[#3A322D]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold">
                  <Moon className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />
                  Escuro
                </span>
                {theme === 'dark' && <Check className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />}
              </button>
            </div>
          </div>

          {/* 3. Conta Google & Backup no Google Drive (Opcional) */}
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Conta Google e Backup no Drive (Opcional)
            </span>

            {!googleUser ? (
              <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/30 space-y-2.5">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Entre com sua conta Google para preencher seu perfil e restaurar automaticamente seu arquivo cifrado (.lifeedy) do Google Drive.
                </p>
                {isNativeApk && !hasServerUrl ? (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                      No APK Android, informe a URL Web pública onde o Livedia foi publicado para abrir o login Google seguro pelo Chrome.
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
                        type="button"
                        disabled={!serverUrlDraft.trim() || isTestingServerUrl}
                        onClick={() => {
                          void (async () => {
                            const saved = saveCustomAppServerUrl(serverUrlDraft);
                            if (!saved.ok || !saved.url) {
                              setDriveActionError(saved.error || 'URL inválida.');
                              return;
                            }
                            setServerUrlDraft(saved.url);
                            setIsTestingServerUrl(true);
                            try {
                              const probe = await probeAppServerUrl(saved.url);
                              if (probe.mode === 'not_found' || probe.mode === 'http_error') {
                                setDriveActionError(probe.message);
                                return;
                              }
                              setDriveActionError(probe.ok ? null : probe.message);
                              setHasServerUrl(true);
                              if (probe.ok) {
                                hapticSuccess();
                              }
                            } finally {
                              setIsTestingServerUrl(false);
                            }
                          })();
                        }}
                        className="pressable h-10 px-3.5 rounded-xl bg-[#A9442E] hover:bg-[#8E3624] dark:bg-[#E07A5F] dark:hover:bg-[#C9674D] disabled:opacity-40 text-white dark:text-[#191513] text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {isTestingServerUrl ? 'Testando...' : 'Salvar URL'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <GoogleSignInButton
                      onClick={() => void handleGoogleSignIn()}
                      loading={isAuthBusy}
                      label="Entrar com o Google"
                      className="w-full"
                    />
                    {isNativeApk && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setDriveActionError(null);
                          setHasServerUrl(false);
                        }}
                        className="text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:underline cursor-pointer"
                      >
                        Alterar URL Web configurada
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/30 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {googleUser.photoURL && !avatarLoadError ? (
                      <img
                        src={googleUser.photoURL}
                        alt={googleUser.displayName || 'Foto do perfil Google'}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarLoadError(true)}
                        className="w-10 h-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center text-sm font-bold shrink-0">
                        {(googleUser.displayName || googleUser.email || 'G').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                        {googleUser.displayName || 'Conta Google conectada'}
                      </span>
                      {googleUser.email && (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block truncate">
                          {googleUser.email}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={() => {
                      hapticSelection();
                      void signOutGoogleAccount();
                    }}
                    className="pressable min-h-[36px] px-2.5 rounded-xl text-[11px] font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sair</span>
                  </button>
                </div>

                {!hasActiveDriveSession ? (
                  <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2">
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Reconecte para verificar se existe um backup salvo no seu Google Drive.
                    </p>
                    <GoogleSignInButton
                      onClick={() => void handleGoogleSignIn()}
                      loading={isAuthBusy}
                      label="Reconectar Google Drive"
                      className="w-full"
                    />
                  </div>
                ) : isCheckingDrive ? (
                  <div className="pt-2.5 border-t border-[#E5DEC9]/80 dark:border-[#2C2522] flex items-center gap-2 text-xs text-[#5C534E] dark:text-[#AFA69F]">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#A9442E] dark:text-[#E07A5F] shrink-0" />
                    <span>Procurando backup .lifeedy no Google Drive...</span>
                  </div>
                ) : driveBackupFile ? (
                  <div className="pt-2.5 border-t border-[#E5DEC9]/80 dark:border-[#2C2522] space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <Cloud className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] block">
                          Backup encontrado no Google Drive
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] block truncate">
                          {driveBackupFile.name} ·{' '}
                          {new Date(driveBackupFile.modifiedTime).toLocaleDateString('pt-BR')} ·{' '}
                          {formatBytesLabel(driveBackupFile.size)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isDownloadingDrive}
                      onClick={() => void handleRestoreFromDrive()}
                      className="pressable w-full min-h-[44px] px-4 rounded-xl border border-[#E5CBBF] dark:border-[#4A3229] bg-[#F4E6DF]/70 dark:bg-[#2B1F1B]/70 hover:bg-[#F4E6DF] dark:hover:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
                    >
                      {isDownloadingDrive ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Baixando backup do Drive...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4" />
                          <span>Restaurar do Google Drive</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Nenhum backup .lifeedy encontrado neste Google Drive. Você poderá ativar a sincronização nas configurações depois de iniciar.
                  </p>
                )}
              </div>
            )}

            {visibleCloudError && (
              <div className="flex items-start gap-2 text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{visibleCloudError}</span>
              </div>
            )}
          </div>

          {/* 4. Restaurar Backup do Aparelho (Opcional) */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Ou restaurar arquivo do aparelho (Opcional)
            </span>

            <button
              type="button"
              onClick={() => {
                hapticImpactLight();
                fileInputRef.current?.click();
              }}
              className="pressable w-full min-h-[56px] px-4 py-3 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] block">
                    Restaurar arquivo salvo
                  </span>
                  <span className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] block truncate">
                    Aceita arquivo cifrado (.lifeedy) ou legado (.json)
                  </span>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#A9442E] dark:text-[#E07A5F] shrink-0">
                Selecionar
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={Capacitor.isNativePlatform() ? undefined : '.lifeedy,.json,application/json,application/octet-stream'}
              onChange={handleBackupFileSelected}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Cofre local cifrado no aparelho e biometria opcional disponíveis em Finanças.
            </span>
          </div>

          {/* Botão Primário */}
          <button
            type="submit"
            disabled={!nameInput.trim()}
            className="pressable w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#A9442E] hover:bg-[#8E3624] dark:bg-[#E07A5F] dark:hover:bg-[#C9674D] disabled:opacity-40 text-white dark:text-[#191513] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Começar a usar</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      <BackupImportModal
        pendingFile={pendingRestoreFile}
        onClose={() => setPendingRestoreFile(null)}
        replaceWarning={false}
      />
    </div>
  );
};
