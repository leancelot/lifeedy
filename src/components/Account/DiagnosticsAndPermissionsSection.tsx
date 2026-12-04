import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  HardDrive,
  Mail,
  Mic,
  Package,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { usePlanner, useWorkspace } from '../../context/AppContext';
import {
  getWebMediaPermissionsStatus,
  isAndroidNativeHealthSupported,
  MediaPermissionTarget,
  requestMediaPermission,
  WebMediaPermissionsStatus,
} from '../../services/appHealthBridge';
import {
  buildErrorReportMailtoUrl,
  clearErrorJournal,
  ErrorJournalEntry,
  exportErrorJournalText,
  getAutoErrorReportEnabled,
  getErrorJournal,
  sendDiagnosticReport,
  setAutoErrorReportEnabled,
  subscribeErrorJournal,
} from '../../services/errorJournalService';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { formatLocalDateIso } from '../../utils/dateUtils';

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export type DiagnosticsSectionMode = 'all' | 'permissions' | 'vault' | 'logs';

interface DiagnosticsAndPermissionsSectionProps {
  mode?: DiagnosticsSectionMode;
}

export const DiagnosticsAndPermissionsSection: React.FC<DiagnosticsAndPermissionsSectionProps> = ({
  mode = 'all',
}) => {
  const {
    installedAppVersion,
    installedBuildNumber,
    distributionChannel,
    androidPermissions,
    refreshAndroidPermissions,
    openAndroidSettings,
    vaultStatus,
    isOnline,
  } = useWorkspace();
  const { notificationPermission, enableNotifications } = usePlanner();

  const nativeAndroid = isAndroidNativeHealthSupported();
  const [journalEntries, setJournalEntries] = useState<ErrorJournalEntry[]>(() => getErrorJournal());
  const [showErrorLogList, setShowErrorLogList] = useState(false);
  const [autoReport, setAutoReport] = useState<boolean>(() => getAutoErrorReportEnabled());
  const [isSendingReport, setIsSendingReport] = useState(false);
  const [diagMessage, setDiagMessage] = useState<string | null>(null);
  const [webMediaPerms, setWebMediaPerms] = useState<WebMediaPermissionsStatus>({
    microphone: 'unsupported',
    camera: 'unsupported',
  });
  const [requestingMedia, setRequestingMedia] = useState<MediaPermissionTarget | null>(null);

  const refreshWebMedia = async () => {
    if (nativeAndroid) return;
    const status = await getWebMediaPermissionsStatus();
    setWebMediaPerms(status);
  };

  useEffect(() => {
    setJournalEntries(getErrorJournal());
    void refreshWebMedia();
    return subscribeErrorJournal((entries) => {
      setJournalEntries(entries);
    });
  }, []);

  const handleRequestMediaAccess = async (target: MediaPermissionTarget) => {
    hapticImpactLight();
    setRequestingMedia(target);
    setDiagMessage(null);
    const result = await requestMediaPermission(target);
    setRequestingMedia(null);

    if (nativeAndroid) {
      await refreshAndroidPermissions();
    } else {
      await refreshWebMedia();
    }

    if (result.granted) {
      hapticSuccess();
      setDiagMessage(
        target === 'microphone'
          ? 'Permissão de microfone concedida.'
          : 'Permissão de câmera concedida.'
      );
      return;
    }

    if (nativeAndroid) {
      setDiagMessage(
        `Permissão de ${
          target === 'microphone' ? 'microfone' : 'câmera'
        } não concedida. Abrindo ajustes do aplicativo...`
      );
      void openAndroidSettings('appDetails');
    } else if (result.state === 'unsupported') {
      setDiagMessage(
        `Nenhum recurso de ${
          target === 'microphone' ? 'microfone' : 'câmera'
        } disponível neste navegador.`
      );
    } else {
      setDiagMessage(
        `Acesso bloqueado no navegador. Libere o ${
          target === 'microphone' ? 'microfone' : 'câmera'
        } nas configurações do site na barra de endereços.`
      );
    }
  };

  const handleExportLog = () => {
    hapticImpactLight();
    const text = exportErrorJournalText({
      appVersion: installedAppVersion,
      buildNumber: installedBuildNumber,
      distributionChannel,
    });
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Diagnostico_${formatLocalDateIso()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    setDiagMessage('Arquivo de diagnóstico exportado com segurança (sem dados sensíveis).');
  };

  const handleSendReportToServer = async () => {
    hapticImpactLight();
    setIsSendingReport(true);
    setDiagMessage(null);
    const result = await sendDiagnosticReport({
      appVersion: installedAppVersion,
      buildNumber: installedBuildNumber,
      distributionChannel,
    });
    setIsSendingReport(false);
    if (result.ok) {
      hapticSuccess();
      setDiagMessage(`Relatório sanitizado enviado ao servidor (${result.reportId || 'OK'}).`);
    } else {
      setDiagMessage(result.error || 'Não foi possível enviar ao servidor agora.');
    }
  };

  const handleToggleAutoReport = (next: boolean) => {
    hapticSelection();
    setAutoReport(next);
    setAutoErrorReportEnabled(next);
  };

  const mailtoUrl = buildErrorReportMailtoUrl({
    appVersion: installedAppVersion,
    buildNumber: installedBuildNumber,
    distributionChannel,
  });

  const notificationsGranted = nativeAndroid
    ? Boolean(androidPermissions?.notifications ?? notificationPermission === 'granted')
    : notificationPermission === 'granted';

  const exactAlarmsGranted = nativeAndroid ? Boolean(androidPermissions?.exactAlarms ?? true) : true;
  const microphoneGranted = nativeAndroid
    ? Boolean(androidPermissions?.microphone)
    : webMediaPerms.microphone === 'granted';
  const cameraGranted = nativeAndroid
    ? Boolean(androidPermissions?.camera)
    : webMediaPerms.camera === 'granted';
  const bankListenerGranted = nativeAndroid ? Boolean(androidPermissions?.bankListener) : false;
  const installPackagesGranted = nativeAndroid
    ? Boolean(androidPermissions?.installPackages)
    : false;

  const microphoneStatusLabel = microphoneGranted
    ? 'Permitido'
    : !nativeAndroid && webMediaPerms.microphone === 'denied'
    ? 'Bloqueado'
    : 'Pendente';

  const cameraStatusLabel = cameraGranted
    ? 'Permitida'
    : !nativeAndroid && webMediaPerms.camera === 'denied'
    ? 'Bloqueada'
    : 'Pendente';

  const showPermissions = mode === 'all' || mode === 'permissions';
  const showVault = mode === 'all' || mode === 'vault';
  const showLogs = mode === 'all' || mode === 'logs';

  return (
    <section
      className={`${mode === 'all' ? 'pt-4 border-t border-[#F3F4F6] dark:border-[#22252C] ' : ''}space-y-3`}
    >
      {showPermissions && (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3]">
              {nativeAndroid ? 'Permissões do Android' : 'Permissões do navegador'}
            </span>
            {nativeAndroid && (
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  void refreshAndroidPermissions();
                }}
                className="text-xs font-semibold text-[#E05A47] dark:text-[#F08070] inline-flex items-center gap-1 cursor-pointer min-h-[32px] px-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Atualizar</span>
              </button>
            )}
          </div>

          <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-2.5">
            {/* 1. Notificações */}
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing
                  className={`w-4 h-4 shrink-0 ${
                    notificationsGranted
                      ? 'text-[#246A49] dark:text-[#4AA878]'
                      : 'text-[#8C5E22] dark:text-[#E2C8A0]'
                  }`}
                />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                    Notificações · {notificationsGranted ? 'Permitidas' : 'Bloqueadas'}
                  </span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                    Canais separados de tarefas e finanças
                  </span>
                </div>
              </div>
              {!notificationsGranted && (
                <button
                  type="button"
                  onClick={() => {
                    if (nativeAndroid && notificationPermission === 'denied') {
                      void openAndroidSettings('notifications');
                    } else {
                      void enableNotifications().then((ok) => {
                        if (!ok && nativeAndroid) {
                          void openAndroidSettings('notifications');
                        }
                      });
                    }
                  }}
                  className="pressable min-h-[36px] px-3 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  {nativeAndroid ? 'Abrir config.' : 'Permitir'}
                </button>
              )}
            </div>

            {/* 2. Alarmes Exatos (Android 12+) */}
            {nativeAndroid && (
              <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock
                    className={`w-4 h-4 shrink-0 ${
                      exactAlarmsGranted
                        ? 'text-[#246A49] dark:text-[#4AA878]'
                        : 'text-[#8C5E22] dark:text-[#E2C8A0]'
                    }`}
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                      Alarmes em 2º plano · {exactAlarmsGranted ? 'Ativos' : 'Restritos'}
                    </span>
                    <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                      Garante lembretes na hora exata com tela apagada
                    </span>
                  </div>
                </div>
                {!exactAlarmsGranted && (
                  <button
                    type="button"
                    onClick={() => void openAndroidSettings('exactAlarms')}
                    className="pressable min-h-[36px] px-3 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Abrir config.
                  </button>
                )}
              </div>
            )}

            {/* 3. Microfone */}
            <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
              <div className="flex items-center gap-2 min-w-0">
                <Mic
                  className={`w-4 h-4 shrink-0 ${
                    microphoneGranted
                      ? 'text-[#246A49] dark:text-[#4AA878]'
                      : 'text-[#8C5E22] dark:text-[#E2C8A0]'
                  }`}
                />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                    Microfone · {microphoneStatusLabel}
                  </span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                    Gravação de notas de voz nos rascunhos
                  </span>
                </div>
              </div>
              {!microphoneGranted && (
                <button
                  type="button"
                  disabled={requestingMedia === 'microphone'}
                  onClick={() => void handleRequestMediaAccess('microphone')}
                  className="pressable min-h-[36px] px-3 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] disabled:opacity-50 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  {requestingMedia === 'microphone' ? 'Pedindo...' : 'Permitir'}
                </button>
              )}
            </div>

            {/* 4. Câmera */}
            <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
              <div className="flex items-center gap-2 min-w-0">
                <Camera
                  className={`w-4 h-4 shrink-0 ${
                    cameraGranted ? 'text-[#246A49] dark:text-[#4AA878]' : 'text-[#9CA3AF]'
                  }`}
                />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                    Câmera · {cameraStatusLabel}
                  </span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                    Fotos diretas de notas fiscais e anexos
                  </span>
                </div>
              </div>
              {!cameraGranted && (
                <button
                  type="button"
                  disabled={requestingMedia === 'camera'}
                  onClick={() => void handleRequestMediaAccess('camera')}
                  className="pressable min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] disabled:opacity-50 text-[#1A1B1E] dark:text-[#F4F5F7] text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  {requestingMedia === 'camera' ? 'Pedindo...' : 'Permitir'}
                </button>
              )}
            </div>

            {/* 5. Leitura Bancária */}
            {nativeAndroid && (
              <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      bankListenerGranted ? 'text-[#246A49] dark:text-[#4AA878]' : 'text-[#9CA3AF]'
                    }`}
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                      Leitor bancário · {bankListenerGranted ? 'Ativo' : 'Desativado'}
                    </span>
                    <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                      Captura opcional de alertas de bancos
                    </span>
                  </div>
                </div>
                {!bankListenerGranted && (
                  <button
                    type="button"
                    onClick={() => void openAndroidSettings('bankListener')}
                    className="pressable min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Abrir config.
                  </button>
                )}
              </div>
            )}

            {/* 6. Instalação in-app */}
            {nativeAndroid && distributionChannel === 'githubApk' && (
              <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[#F3F4F6] dark:border-[#22252C]">
                <div className="flex items-center gap-2 min-w-0">
                  <Package
                    className={`w-4 h-4 shrink-0 ${
                      installPackagesGranted
                        ? 'text-[#246A49] dark:text-[#4AA878]'
                        : 'text-[#8C5E22] dark:text-[#E2C8A0]'
                    }`}
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                      Instalação in-app · {installPackagesGranted ? 'Permitida' : 'Pendente'}
                    </span>
                    <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                      Permite atualizar por cima sem desinstalar
                    </span>
                  </div>
                </div>
                {!installPackagesGranted && (
                  <button
                    type="button"
                    onClick={() => void openAndroidSettings('installPackages')}
                    className="pressable min-h-[36px] px-3 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Abrir config.
                  </button>
                )}
              </div>
            )}

            {nativeAndroid && (
              <div className="pt-2 border-t border-[#F3F4F6] dark:border-[#22252C] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3]">
                  Canal: APK Direto (GitHub)
                </span>
                <button
                  type="button"
                  onClick={() => void openAndroidSettings('appDetails')}
                  className="text-[11px] font-semibold text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Settings className="w-3 h-3" />
                  <span>Ajustes do app no Android</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Cofre & Integridade dos Dados */}
      {showVault && (
        <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-start gap-2.5">
          <HardDrive className="w-4 h-4 text-[#8C5E22] dark:text-[#E2C8A0] shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Cofre Local &amp; Integridade
              </span>
              {vaultStatus.checksum && (
                <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF] dark:text-[#A1A6B3]">
                  {formatBytes(vaultStatus.byteSize)} · #{vaultStatus.checksum}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed">
              {nativeAndroid
                ? 'Espelhamento atômico cifrado (AES-256-GCM via Android Keystore) no armazenamento privado do aparelho, com backup automático e sem permissão de extração ADB.'
                : 'Validação estrutural em runtime, sanitização e deduplicação automática ativas no armazenamento local.'}
            </p>
            {vaultStatus.recoveredFromNative && (
              <p className="text-[11px] font-medium text-[#246A49] dark:text-[#4AA878] flex items-center gap-1 pt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Dados recuperados automaticamente do cofre interno nesta sessão.</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Diário de Erros Local & Envio de Relatórios */}
      {showLogs && (
        <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileWarning
                className={`w-4 h-4 shrink-0 ${
                  journalEntries.length > 0
                    ? 'text-[#8C5E22] dark:text-[#E2C8A0]'
                    : 'text-[#246A49] dark:text-[#4AA878]'
                }`}
              />
              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
                Diário de Erros · {journalEntries.length} registro(s)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setShowErrorLogList((prev) => !prev);
              }}
              className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070] hover:underline cursor-pointer"
            >
              {showErrorLogList ? 'Ocultar' : 'Ver registros'}
            </button>
          </div>

          {nativeAndroid && (
            <label className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#A1A6B3] cursor-pointer">
              <span>Enviar relatórios sanitizados automaticamente quando online</span>
              <input
                type="checkbox"
                checked={autoReport}
                onChange={(e) => handleToggleAutoReport(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7] shrink-0"
              />
            </label>
          )}

          {diagMessage && (
            <p className="text-[11px] font-medium text-[#8C5E22] dark:text-[#E2C8A0] bg-[#FAF2E4] dark:bg-[#231D16] border border-[#E9D9BE] dark:border-[#4A3B26] rounded-xl px-3 py-2">
              {diagMessage}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleExportLog}
              className="pressable min-h-[36px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar log</span>
            </button>

            {nativeAndroid && (
              <button
                type="button"
                onClick={() => void handleSendReportToServer()}
                disabled={isSendingReport || !isOnline}
                className="pressable min-h-[36px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingReport ? 'Enviando...' : 'Enviar relatório'}</span>
              </button>
            )}

            <a
              href={mailtoUrl}
              className="pressable min-h-[36px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>E-mail</span>
            </a>

            {journalEntries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  clearErrorJournal();
                  setDiagMessage('Diário de erros limpo.');
                }}
                className="pressable min-h-[36px] px-3 rounded-full text-[11px] font-semibold text-[#B93842] dark:text-[#E06A72] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpar</span>
              </button>
            )}
          </div>

          {showErrorLogList && (
            <div className="pt-2 border-t border-[#F3F4F6] dark:border-[#22252C] space-y-2 max-h-48 overflow-y-auto">
              {journalEntries.length === 0 ? (
                <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3]">
                  Nenhuma falha registrada localmente.
                </p>
              ) : (
                journalEntries.slice(0, 15).map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#9CA3AF]">
                      <span className="truncate font-semibold text-[#8C5E22] dark:text-[#E2C8A0] inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        {item.source}
                      </span>
                      <span className="shrink-0">
                        {new Date(item.timestamp).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-[#1A1B1E] dark:text-[#F4F5F7] break-words">
                      {item.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
