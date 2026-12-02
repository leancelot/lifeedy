import { AppModuleKey, AppModulesConfig } from '../types';

export interface AppModuleDefinition {
  key: AppModuleKey;
  label: string;
  description: string;
  group: 'financas' | 'geral';
}

export const DEFAULT_ENABLED_MODULES: AppModulesConfig = {
  creditCards: true,
  payables: true,
  budgetsAndGoals: true,
  receiptAndStatementImport: true,
  bankAutoCapture: true,
  monthlyComparisonChart: true,
  dashboardWeather: true,
  dashboardDrafts: true,
  aiAssistant: true,
};

export const ESSENTIAL_MODULES_PRESET: AppModulesConfig = {
  creditCards: false,
  payables: false,
  budgetsAndGoals: false,
  receiptAndStatementImport: false,
  bankAutoCapture: false,
  monthlyComparisonChart: false,
  dashboardWeather: true,
  dashboardDrafts: true,
  aiAssistant: false,
};

export const APP_MODULE_DEFINITIONS: AppModuleDefinition[] = [
  {
    key: 'creditCards',
    label: 'Cartões de crédito e faturas',
    description: 'Faturas mensais, datas de fechamento e parcelamento em compras',
    group: 'financas',
  },
  {
    key: 'payables',
    label: 'Contas a pagar e vencimentos',
    description: 'Status Pago/A pagar, filtro de pendentes, baixa rápida e alertas',
    group: 'financas',
  },
  {
    key: 'budgetsAndGoals',
    label: 'Orçamentos e metas financeiras',
    description: 'Tetos por categoria, sub-aba Metas e progresso no Início',
    group: 'financas',
  },
  {
    key: 'receiptAndStatementImport',
    label: 'Leitor de Nota e extrato OFX/CSV',
    description: 'Leitura de cupom fiscal, QR Code SEFAZ e importação de extratos',
    group: 'financas',
  },
  {
    key: 'bankAutoCapture',
    label: 'Captura automática bancária',
    description: 'Fila de revisão, colar aviso/SMS, fontes Android e regras agendadas',
    group: 'financas',
  },
  {
    key: 'monthlyComparisonChart',
    label: 'Comparativo de 6 meses',
    description: 'Gráfico de evolução mensal entre receitas e despesas no Resumo',
    group: 'financas',
  },
  {
    key: 'dashboardWeather',
    label: 'Previsão do tempo no Início',
    description: 'Clima local e temperatura ao lado da saudação do dia',
    group: 'geral',
  },
  {
    key: 'dashboardDrafts',
    label: 'Rascunhos e notas rápidas',
    description: 'Mural de notas, listas e áudios no Início e na criação rápida',
    group: 'geral',
  },
  {
    key: 'aiAssistant',
    label: 'Assistente IA',
    description: 'Botão de apoio com inteligência artificial na barra superior',
    group: 'geral',
  },
];

export const APP_MODULE_KEYS = Object.keys(DEFAULT_ENABLED_MODULES) as AppModuleKey[];

export function normalizeEnabledModules(raw: unknown): AppModulesConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_ENABLED_MODULES };
  }

  const record = raw as Record<string, unknown>;
  const normalized: AppModulesConfig = { ...DEFAULT_ENABLED_MODULES };
  for (const key of APP_MODULE_KEYS) {
    if (typeof record[key] === 'boolean') {
      normalized[key] = record[key] as boolean;
    }
  }
  return normalized;
}

export function countActiveModules(config: AppModulesConfig): number {
  return APP_MODULE_KEYS.filter((key) => config[key]).length;
}
