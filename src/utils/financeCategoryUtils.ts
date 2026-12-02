import { BuiltinFinanceCategory, CustomFinanceCategory, FinanceCategory } from '../types';

export interface FinanceCategoryDescriptor {
  id: FinanceCategory;
  name: string;
  type: 'despesa' | 'receita' | 'ambos';
  color: string;
  isCustom: boolean;
}

export const BUILTIN_FINANCE_CATEGORIES: FinanceCategoryDescriptor[] = [
  { id: 'moradia', name: 'Moradia & Contas', type: 'despesa', color: '#B6543C', isCustom: false },
  { id: 'alimentacao', name: 'Alimentação', type: 'despesa', color: '#D5942C', isCustom: false },
  { id: 'transporte', name: 'Transporte', type: 'despesa', color: '#C87A5B', isCustom: false },
  { id: 'saude', name: 'Saúde', type: 'despesa', color: '#317D57', isCustom: false },
  { id: 'educacao', name: 'Educação', type: 'despesa', color: '#75675F', isCustom: false },
  { id: 'lazer', name: 'Lazer & Cultura', type: 'despesa', color: '#B45769', isCustom: false },
  { id: 'salario', name: 'Salário', type: 'receita', color: '#317D57', isCustom: false },
  { id: 'freelance', name: 'Freelance', type: 'receita', color: '#4CA376', isCustom: false },
  { id: 'investimentos', name: 'Investimentos', type: 'ambos', color: '#E28065', isCustom: false },
  { id: 'outros', name: 'Outros', type: 'ambos', color: '#9E8E84', isCustom: false },
];

export const BUILTIN_CATEGORY_LABELS: Record<BuiltinFinanceCategory, string> = {
  salario: 'Salário',
  investimentos: 'Investimentos',
  freelance: 'Freelance',
  moradia: 'Moradia & Contas',
  alimentacao: 'Alimentação',
  transporte: 'Transporte',
  saude: 'Saúde',
  educacao: 'Educação',
  lazer: 'Lazer & Cultura',
  outros: 'Outros',
};

export const BUILTIN_CATEGORY_COLORS: Record<string, string> = {
  moradia: '#B6543C',
  alimentacao: '#D5942C',
  transporte: '#C87A5B',
  saude: '#317D57',
  lazer: '#B45769',
  educacao: '#75675F',
  salario: '#317D57',
  freelance: '#4CA376',
  investimentos: '#E28065',
  outros: '#9E8E84',
};

export const CATEGORY_COLOR_PALETTE: string[] = [
  '#B6543C',
  '#D5942C',
  '#317D57',
  '#B45769',
  '#75675F',
  '#C87A5B',
  '#4CA376',
  '#9C432E',
];

export const CARD_COLOR_PALETTE: string[] = [
  '#8B3F2D',
  '#B6543C',
  '#317D57',
  '#B45769',
  '#574B44',
  '#A56C17',
];

export function isBuiltinFinanceCategory(cat: string): cat is BuiltinFinanceCategory {
  return Object.prototype.hasOwnProperty.call(BUILTIN_CATEGORY_LABELS, cat);
}

export function getFinanceCategoryLabel(
  category: FinanceCategory,
  customCategories: CustomFinanceCategory[] = []
): string {
  if (isBuiltinFinanceCategory(category)) {
    return BUILTIN_CATEGORY_LABELS[category];
  }
  const custom = customCategories.find((c) => c.id === category);
  if (custom) return custom.name;
  return category || 'Outros';
}

export function getFinanceCategoryColor(
  category: FinanceCategory,
  customCategories: CustomFinanceCategory[] = []
): string {
  const custom = customCategories.find((c) => c.id === category);
  if (custom && custom.color) return custom.color;
  return BUILTIN_CATEGORY_COLORS[category] || '#9E8E84';
}

export function getAllFinanceCategories(
  customCategories: CustomFinanceCategory[] = [],
  filterType?: 'despesa' | 'receita'
): FinanceCategoryDescriptor[] {
  const customDescriptors: FinanceCategoryDescriptor[] = customCategories.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    color: c.color || '#B6543C',
    isCustom: true,
  }));

  const combined = [...BUILTIN_FINANCE_CATEGORIES, ...customDescriptors];
  if (!filterType) return combined;
  return combined.filter((c) => c.type === 'ambos' || c.type === filterType);
}
