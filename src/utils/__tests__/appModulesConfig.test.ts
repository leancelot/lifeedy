import { describe, expect, it } from 'vitest';
import {
  APP_MODULE_DEFINITIONS,
  APP_MODULE_KEYS,
  DEFAULT_ENABLED_MODULES,
  ESSENTIAL_MODULES_PRESET,
  countActiveModules,
  normalizeEnabledModules,
} from '../appModulesConfig';

describe('appModulesConfig', () => {
  it('mantém todos os 9 módulos ativos por padrão para preservar compatibilidade', () => {
    expect(APP_MODULE_DEFINITIONS).toHaveLength(9);
    expect(APP_MODULE_KEYS).toHaveLength(9);
    expect(countActiveModules(DEFAULT_ENABLED_MODULES)).toBe(9);
    for (const key of APP_MODULE_KEYS) {
      expect(DEFAULT_ENABLED_MODULES[key]).toBe(true);
    }
  });

  it('define preset Essencial enxuto mantendo Clima e Rascunhos no Início', () => {
    expect(ESSENTIAL_MODULES_PRESET.dashboardWeather).toBe(true);
    expect(ESSENTIAL_MODULES_PRESET.dashboardDrafts).toBe(true);
    expect(ESSENTIAL_MODULES_PRESET.creditCards).toBe(false);
    expect(ESSENTIAL_MODULES_PRESET.payables).toBe(false);
    expect(ESSENTIAL_MODULES_PRESET.budgetsAndGoals).toBe(false);
    expect(ESSENTIAL_MODULES_PRESET.receiptAndStatementImport).toBe(false);
    expect(ESSENTIAL_MODULES_PRESET.bankAutoCapture).toBe(false);
    expect(ESSENTIAL_MODULES_PRESET.monthlyComparisonChart).toBe(false);
    expect(ESSENTIAL_MODULES_PRESET.aiAssistant).toBe(false);
    expect(countActiveModules(ESSENTIAL_MODULES_PRESET)).toBe(2);
  });

  it('normaliza configurações parciais ou corrompidas com fallback seguro para true', () => {
    expect(normalizeEnabledModules(undefined)).toEqual(DEFAULT_ENABLED_MODULES);
    expect(normalizeEnabledModules(null)).toEqual(DEFAULT_ENABLED_MODULES);
    expect(normalizeEnabledModules(['creditCards'])).toEqual(DEFAULT_ENABLED_MODULES);
    expect(normalizeEnabledModules('invalid')).toEqual(DEFAULT_ENABLED_MODULES);

    const partial = normalizeEnabledModules({
      creditCards: false,
      aiAssistant: false,
      payables: 'nao-booleano',
      unknownKey: false,
    });

    expect(partial.creditCards).toBe(false);
    expect(partial.aiAssistant).toBe(false);
    expect(partial.payables).toBe(true);
    expect(partial.budgetsAndGoals).toBe(true);
    expect((partial as Record<string, unknown>).unknownKey).toBeUndefined();
  });
});
