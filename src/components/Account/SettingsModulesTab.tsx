import React from 'react';
import { useWorkspace } from '../../context/AppContext';
import { hapticSelection } from '../../services/hapticsService';
import {
  APP_MODULE_DEFINITIONS,
  countActiveModules,
} from '../../utils/appModulesConfig';

interface SettingsModulesTabProps {
  onShowFeedback: (type: 'success' | 'error', text: string) => void;
}

export const SettingsModulesTab: React.FC<SettingsModulesTabProps> = ({ onShowFeedback }) => {
  const { enabledModules, toggleAppModule, applyModulePreset } = useWorkspace();

  return (
    <div role="tabpanel" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
            Personalizar recursos
          </span>
          <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] font-mono tabular-nums">
            {countActiveModules(enabledModules)} de {APP_MODULE_DEFINITIONS.length} módulos ativos
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              applyModulePreset('essential');
              onShowFeedback('success', 'Modo Essencial ativado.');
            }}
            className="pressable min-h-[38px] px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer whitespace-nowrap"
          >
            Essencial
          </button>
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              applyModulePreset('full');
              onShowFeedback('success', 'Todos os módulos foram ativados.');
            }}
            className="pressable min-h-[38px] px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Ativar todos
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed px-3.5 py-2.5 rounded-xl bg-[#F2F3F5] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35]">
        Desativar um módulo oculta apenas a interface — seus dados, histórico e totais continuam salvos com segurança.
      </p>

      {(
        [
          { group: 'financas', title: 'Finanças' },
          { group: 'geral', title: 'Início e Ferramentas' },
        ] as const
      ).map(({ group, title }) => {
        const items = APP_MODULE_DEFINITIONS.filter((m) => m.group === group);
        return (
          <section key={group} className="space-y-2">
            <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] block">
              {title}
            </span>
            <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] divide-y divide-[#F3F4F6] dark:divide-[#22252C] overflow-hidden">
              {items.map((mod) => {
                const checked = enabledModules[mod.key];
                return (
                  <button
                    key={mod.key}
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => {
                      hapticSelection();
                      toggleAppModule(mod.key);
                    }}
                    className="w-full min-h-[56px] px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]/50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span className="text-xs font-bold text-[#1A1B1E] dark:text-[#F4F5F7] block">
                        {mod.label}
                      </span>
                      <span className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] block leading-snug">
                        {mod.description}
                      </span>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        checked
                          ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7]'
                          : 'bg-[#D1D5DB] dark:bg-[#363A45]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-[#111215] shadow-xs transition-transform ${
                          checked ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
