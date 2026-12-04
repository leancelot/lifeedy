import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Fingerprint,
  Moon,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { useFinance, useWorkspace } from '../../context/AppContext';
import {
  authenticateFinanceAccess,
  checkBiometricAvailability,
  isBiometricSupportedOnPlatform,
} from '../../services/biometricLockBridge';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { DiagnosticsAndPermissionsSection } from './DiagnosticsAndPermissionsSection';

interface SettingsPreferencesTabProps {
  onClose: () => void;
  onGoToVault: () => void;
  onOpenQuickTour?: () => void;
  onOpenBankCaptureInFinance?: () => void;
  onShowFeedback: (type: 'success' | 'error', text: string) => void;
}

export const SettingsPreferencesTab: React.FC<SettingsPreferencesTabProps> = ({
  onClose,
  onGoToVault,
  onOpenQuickTour,
  onOpenBankCaptureInFinance,
  onShowFeedback,
}) => {
  const {
    theme,
    toggleTheme,
    userName,
    setUserName,
    googleDriveState,
    enabledModules,
  } = useWorkspace();
  const {
    bankListenerSupported,
    bankListenerPermission,
    refreshBankListenerPermission,
    openBankListenerSettings,
    bankCaptureSettings,
    scheduledValueMessages,
    financeLockEnabled,
    setFinanceLockEnabled,
  } = useFinance();

  const [nameDraft, setNameDraft] = useState(userName || '');
  const [nameSavedFeedback, setNameSavedFeedback] = useState(false);
  const [googleAvatarError, setGoogleAvatarError] = useState(false);

  const biometricPlatformSupported = isBiometricSupportedOnPlatform();
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricMessage, setBiometricMessage] = useState<string | null>(null);
  const [isCheckingBiometric, setIsCheckingBiometric] = useState(false);

  useEffect(() => {
    setNameDraft(userName || '');
  }, [userName]);

  useEffect(() => {
    setGoogleAvatarError(false);
  }, [googleDriveState.googleUser?.photoURL]);

  useEffect(() => {
    if (!biometricPlatformSupported) return;
    checkBiometricAvailability()
      .then((res) => setBiometricAvailable(res.available))
      .catch(() => setBiometricAvailable(false));
  }, [biometricPlatformSupported]);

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

  return (
    <div role="tabpanel" className="space-y-5">
      {/* Perfil de Exibição */}
      <section className="space-y-2.5">
        <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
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
            className="pressable h-11 px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
          >
            {nameSavedFeedback ? 'Salvo!' : 'Salvar nome'}
          </button>
        </form>
      </section>

      {/* Resumo compacto da Conta Google (ações completas ficam em Cofre & Sistema) */}
      <section className="space-y-2.5">
        <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
          Conta Google
        </span>
        <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-center justify-between gap-3">
          {googleDriveState.googleUser ? (
            <div className="flex items-center gap-3 min-w-0">
              {googleDriveState.googleUser.photoURL && !googleAvatarError ? (
                <img
                  src={googleDriveState.googleUser.photoURL}
                  alt={googleDriveState.googleUser.displayName || 'Foto da conta Google'}
                  referrerPolicy="no-referrer"
                  onError={() => setGoogleAvatarError(true)}
                  className="w-9 h-9 rounded-full object-cover border border-[#E5E7EB] dark:border-[#2A2D35] shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center text-sm font-bold shrink-0">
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
                <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block truncate">
                  {googleDriveState.googleUser.displayName || 'Conta Google conectada'}
                </span>
                <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block truncate">
                  {googleDriveState.googleUser.email ||
                    (googleDriveState.hasActiveDriveSession
                      ? 'Google Drive e Agenda autorizados'
                      : 'Sessão offline local')}
                </span>
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                Nenhuma conta conectada
              </span>
              <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block">
                Conecte no Cofre &amp; Sistema para sincronizar na nuvem
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {googleDriveState.googleUser?.displayName &&
              googleDriveState.googleUser.displayName.trim() !== userName.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const nextName = googleDriveState.googleUser?.displayName?.trim() || '';
                    if (!nextName) return;
                    setUserName(nextName);
                    setNameDraft(nextName);
                    hapticSuccess();
                    onShowFeedback('success', 'Nome do perfil atualizado com sua conta Google.');
                  }}
                  className="pressable min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer whitespace-nowrap"
                >
                  Usar nome
                </button>
              )}
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                onGoToVault();
              }}
              className="pressable min-h-[36px] px-3 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C] text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{googleDriveState.googleUser ? 'Gerenciar' : 'Conectar'}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </section>

      {/* Aparência do Aplicativo */}
      <section className="space-y-2.5">
        <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
          Aparência do aplicativo
        </span>
        <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] flex items-center justify-center shrink-0">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-[#E2C8A0]" />
              ) : (
                <Sun className="w-4 h-4 text-[#8C5E22]" />
              )}
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                Tema do aplicativo
              </span>
              <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3]">
                {theme === 'dark' ? 'Modo Escuro ativo' : 'Modo Claro ativo'}
              </span>
            </div>
          </div>
          <div
            role="group"
            aria-label="Escolher tema"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] shrink-0"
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
              className={`pressable min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-[#1A1B1E] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#1A1B1E] dark:text-[#A1A6B3] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <Sun className={`w-3.5 h-3.5 ${theme === 'light' ? 'text-[#E2C8A0]' : 'text-[#8C5E22]'}`} />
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
              className={`pressable min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-[#F4F5F7] text-[#111215] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#1A1B1E] dark:text-[#A1A6B3] dark:hover:text-[#F4F5F7]'
              }`}
            >
              <Moon className={`w-3.5 h-3.5 ${theme === 'dark' ? 'text-[#111215]' : 'text-[#E2C8A0]'}`} />
              <span>Escuro</span>
            </button>
          </div>
        </div>
      </section>

      {/* Privacidade e Automações */}
      <section className="space-y-2.5">
        <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
          Privacidade e automações
        </span>

        {/* Biometria */}
        <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                financeLockEnabled
                  ? 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0]'
                  : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#A1A6B3]'
              }`}
            >
              <Fingerprint className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                Biometria em Finanças {financeLockEnabled ? '· Ativa' : ''}
              </span>
              <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block">
                {!biometricPlatformSupported
                  ? 'Protege saldos e lançamentos no APK Android'
                  : biometricAvailable
                  ? 'Exige digital, rosto ou senha ao abrir Finanças'
                  : 'Configure digital ou PIN de tela no Android'}
              </span>
              {biometricMessage && (
                <span className="text-[11px] font-medium text-[#8C5E22] dark:text-[#E2C8A0] block mt-0.5">
                  {biometricMessage}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleFinanceLock}
            disabled={isCheckingBiometric}
            className={`pressable min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-60 whitespace-nowrap ${
              financeLockEnabled
                ? 'border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                : 'bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white'
            }`}
          >
            {isCheckingBiometric ? 'Validando...' : financeLockEnabled ? 'Desativar' : 'Ativar'}
          </button>
        </div>

        {/* Leitura Financeira */}
        {enabledModules.bankAutoCapture && (
          <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    bankListenerSupported && bankListenerPermission
                      ? 'bg-[#E5F2EC] dark:bg-[#172B22] text-[#246A49] dark:text-[#4AA878]'
                      : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#A1A6B3]'
                  }`}
                >
                  {bankListenerSupported && bankListenerPermission ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                    Leitura Financeira{' '}
                    {bankListenerSupported
                      ? bankListenerPermission
                        ? '· Ativa'
                        : '· Inativa'
                      : ''}
                  </span>
                  <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block mt-0.5 leading-relaxed">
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
                  className="pressable w-9 h-9 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] flex items-center justify-center text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(onOpenBankCaptureInFinance || bankListenerSupported) && (
              <div className="pt-2.5 border-t border-[#F3F4F6] dark:border-[#22252C] flex flex-wrap items-center justify-between gap-2">
                {onOpenBankCaptureInFinance ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onClose();
                      onOpenBankCaptureInFinance();
                    }}
                    className="pressable min-h-[38px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                    className="pressable min-h-[38px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer whitespace-nowrap ml-auto"
                  >
                    Permissão
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35]">
        <DiagnosticsAndPermissionsSection mode="permissions" />
      </div>

      {onOpenQuickTour && (
        <section className="space-y-2.5 pt-2 border-t border-[#E5E7EB] dark:border-[#2A2D35]">
          <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
            Guia do aplicativo
          </span>
          <div className="p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                  Tour interativo (4 cliques)
                </span>
                <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block">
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
              className="pressable min-h-[40px] px-4 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer shrink-0 whitespace-nowrap"
            >
              Ver tour
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
