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
          <span className="text-xs font-bold text-[#1D1816] dark:text-[#F5EFE6] block">
            Personalizar recursos do Livedia
          </span>
          <span className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] font-mono tabular-nums">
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
            className="pressable min-h-[38px] px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-xs font-semibold text-[#1D1816] dark:text-[#F5EFE6] cursor-pointer whitespace-nowrap"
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
            className="pressable min-h-[38px] px-3 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Ativar todos
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] leading-relaxed px-3.5 py-2.5 rounded-xl bg-[#EFE9DF]/70 dark:bg-[#241E1B] border border-[#E5DEC9] dark:border-[#2C2522]">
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
            <span className="text-xs font-semibold text-[#5C534E] dark:text-[#AFA69F] block">
              {title}
            </span>
            <div className="rounded-2xl border border-[#E5DEC9] dark:border-[#2C2522] bg-[#FFFFFF] dark:bg-[#191513] divide-y divide-[#EFE9DF] dark:divide-[#241E1B] overflow-hidden">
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
                    className="w-full min-h-[56px] px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] dark:hover:bg-[#241E1B]/50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span className="text-xs font-bold text-[#1D1816] dark:text-[#F5EFE6] block">
                        {mod.label}
                      </span>
                      <span className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] block leading-snug">
                        {mod.description}
                      </span>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        checked
                          ? 'bg-[#A9442E] dark:bg-[#E07A5F]'
                          : 'bg-[#D8CFC0] dark:bg-[#3A322D]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-[#13100E] shadow-xs transition-transform ${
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
