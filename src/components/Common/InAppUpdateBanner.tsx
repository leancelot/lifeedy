import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/AppContext';
import { isNativeSelfUpdateSupported } from '../../services/appUpdaterBridge';
import {
  getStoredGitHubConfig,
  refreshAppCache,
  resolveInstallableUpdateTarget,
} from '../../services/githubUpdateService';

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

interface InAppUpdateBannerProps {
  onOpenBackup?: () => void;
}

export const InAppUpdateBanner: React.FC<InAppUpdateBannerProps> = ({ onOpenBackup }) => {
  const {
    appUpdateResult,
    installedAppVersion,
    installedBuildNumber,
    updateDownloadState,
    isUpdateBannerDismissed,
    startInAppUpdate,
    openUnknownSourcesAndAwaitReturn,
    retryInstallPendingApk,
    dismissUpdateBanner,
    resetUpdateDownloadState,
  } = useWorkspace();

  const nativeAndroid = isNativeSelfUpdateSupported();
  const isFlowActive = updateDownloadState.status !== 'idle';
  const hasVisibleUpdate = Boolean(appUpdateResult?.hasUpdate && !isUpdateBannerDismissed);

  if (!nativeAndroid || (!hasVisibleUpdate && !isFlowActive)) {
    return null;
  }

  const cfg = getStoredGitHubConfig();
  const target = resolveInstallableUpdateTarget(appUpdateResult, cfg.token);
  const canDirectSelfInstall =
    nativeAndroid &&
    Boolean(target && (target.kind === 'release_apk' || target.kind === 'actions_artifact_zip'));

  const isBusy =
    updateDownloadState.status === 'downloading' ||
    updateDownloadState.status === 'extracting' ||
    updateDownloadState.status === 'verifying';

  const isSignatureMismatch =
    updateDownloadState.status === 'error' &&
    Boolean(updateDownloadState.error && /assinatura digital|signature/i.test(updateDownloadState.error));

  const browserApkUrl =
    appUpdateResult?.apkAsset?.browser_download_url ||
    appUpdateResult?.latestRelease?.html_url ||
    appUpdateResult?.releasesUrl ||
    target?.url;

  const latestSummary =
    appUpdateResult?.recentCommits?.[0]?.message ||
    appUpdateResult?.latestRelease?.name ||
    'Melhorias e correções prontas para atualizar sem perder seus dados.';

  const sizeLabel = target?.size ? formatBytes(target.size) : '';

  return (
    <div className="mb-4 p-3.5 sm:p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5CBBF] dark:border-[#4A3229] shadow-xs space-y-3 animate-tab-enter">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#F4E6DF] dark:bg-[#2B1F1B] text-[#A9442E] dark:text-[#E07A5F] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="text-xs sm:text-sm font-bold text-[#1D1816] dark:text-[#F5EFE6]">
                Nova versão disponível: {appUpdateResult?.latestVersion || 'Atualização'}
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#847870] dark:text-[#AFA69F]">
                Atual: {installedAppVersion}
                {installedBuildNumber > 0 ? ` · #${installedBuildNumber}` : ''}
              </span>
            </div>
            <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] mt-0.5 line-clamp-2">
              {latestSummary}
            </p>
          </div>
        </div>

        {!isBusy && (
          <button
            type="button"
            onClick={() => {
              if (isFlowActive) {
                resetUpdateDownloadState();
              }
              dismissUpdateBanner();
            }}
            aria-label="Dispensar aviso de atualização"
            className="pressable w-9 h-9 rounded-lg text-[#847870] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Download / Extraction / Verification Progress */}
      {isBusy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
            <span>
              {updateDownloadState.status === 'extracting'
                ? 'Extraindo APK...'
                : updateDownloadState.status === 'verifying'
                ? 'Validando assinatura e SHA-256...'
                : 'Baixando atualização...'}
            </span>
            <span>
              {updateDownloadState.progress}%
              {updateDownloadState.downloadedBytes > 0
                ? ` · ${formatBytes(updateDownloadState.downloadedBytes)}${
                    updateDownloadState.totalBytes > 0
                      ? ` / ${formatBytes(updateDownloadState.totalBytes)}`
                      : ''
                  }`
                : ''}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#EFE9DF] dark:bg-[#241E1B] overflow-hidden">
            <div
              className="h-full bg-[#A9442E] dark:bg-[#E07A5F] rounded-full transition-all duration-150"
              style={{ width: `${Math.max(4, Math.min(100, updateDownloadState.progress))}%` }}
            />
          </div>
        </div>
      )}

      {/* Unknown sources permission prompt */}
      {updateDownloadState.status === 'permission_required' && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Para instalar atualizações sem sair do app, autorize o Livedia a instalar pacotes no Android. Ao voltar, a instalação abrirá automaticamente.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void openUnknownSourcesAndAwaitReturn()}
              className="pressable min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
            >
              Permitir instalação
            </button>
            <button
              type="button"
              onClick={() => void retryInstallPendingApk()}
              className="pressable min-h-[38px] px-3.5 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer"
            >
              Já permiti, instalar
            </button>
          </div>
        </div>
      )}

      {/* Installer launched feedback */}
      {updateDownloadState.status === 'installer_launched' && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Instalador do Android aberto. Confirme em &ldquo;Atualizar&rdquo; — seus dados serão mantidos.
          </span>
          <button
            type="button"
            onClick={() => void retryInstallPendingApk()}
            className="pressable min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            Abrir novamente
          </button>
        </div>
      )}

      {/* Error state */}
      {updateDownloadState.status === 'error' && updateDownloadState.error && (
        isSignatureMismatch ? (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2.5 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-bold">Troca única de assinatura do APK</p>
                <p className="text-[11px] leading-relaxed">
                  A versão instalada usa uma assinatura antiga diferente desta compilação. Para preservar seus dados e passar a receber atualizações diretas:
                </p>
                <ol className="text-[11px] list-decimal pl-4 space-y-0.5 leading-relaxed">
                  <li>Exporte um backup cifrado (.lifeedy) antes de remover o app.</li>
                  <li>Baixe o novo APK pelo navegador e desinstale esta versão antiga.</li>
                  <li>Instale o APK baixado e restaure seu arquivo .lifeedy.</li>
                </ol>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {onOpenBackup && (
                <button
                  type="button"
                  onClick={() => onOpenBackup()}
                  className="pressable min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Fazer backup (.lifeedy)
                </button>
              )}
              {browserApkUrl && (
                <a
                  href={browserApkUrl}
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
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{updateDownloadState.error}</span>
          </div>
        )
      )}

      {/* Action Buttons when idle or error */}
      {!isBusy &&
        !isSignatureMismatch &&
        updateDownloadState.status !== 'permission_required' &&
        updateDownloadState.status !== 'installer_launched' && (
          <div className="flex flex-wrap items-center gap-2">
            {canDirectSelfInstall ? (
              <button
                type="button"
                onClick={() => void startInAppUpdate()}
                className="pressable min-h-[40px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  Atualizar agora{sizeLabel ? ` (${sizeLabel})` : ''}
                </span>
              </button>
            ) : nativeAndroid && target ? (
              <button
                type="button"
                onClick={() => void startInAppUpdate()}
                className="pressable min-h-[40px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Abrir página do APK</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void refreshAppCache()}
                  className="pressable min-h-[40px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Recarregar nova versão</span>
                </button>
                {target && (
                  <button
                    type="button"
                    onClick={() => void startInAppUpdate()}
                    className="pressable min-h-[40px] px-3.5 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-[#1D1816] dark:text-[#F5EFE6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar APK{sizeLabel ? ` (${sizeLabel})` : ''}</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}
    </div>
  );
};
