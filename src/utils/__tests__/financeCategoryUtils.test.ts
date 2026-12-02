import { describe, expect, it } from 'vitest';
import {
  getAllFinanceCategories,
  getFinanceCategoryColor,
  getFinanceCategoryLabel,
  isBuiltinFinanceCategory,
} from '../financeCategoryUtils';
import { CustomFinanceCategory } from '../../types';

const customCats: CustomFinanceCategory[] = [
  { id: 'cat-pets', name: 'Pets', type: 'despesa', color: '#B45769', createdAt: '2026-11-01T00:00:00Z' },
  { id: 'cat-bonus', name: 'Bônus', type: 'receita', color: '#317D57', createdAt: '2026-11-01T00:00:00Z' },
];

describe('financeCategoryUtils', () => {
  it('resolve nomes e cores tanto de categorias nativas quanto personalizadas', () => {
    expect(isBuiltinFinanceCategory('alimentacao')).toBe(true);
    expect(isBuiltinFinanceCategory('cat-pets')).toBe(false);

    expect(getFinanceCategoryLabel('alimentacao', customCats)).toBe('Alimentação');
    expect(getFinanceCategoryLabel('cat-pets', customCats)).toBe('Pets');
    expect(getFinanceCategoryColor('cat-pets', customCats)).toBe('#B45769');
  });

  it('filtra categorias combinadas por tipo receita ou despesa mantendo tipo ambos', () => {
    const expenses = getAllFinanceCategories(customCats, 'despesa');
    expect(expenses.some((c) => c.id === 'cat-pets')).toBe(true);
    expect(expenses.some((c) => c.id === 'cat-bonus')).toBe(false);
    expect(expenses.some((c) => c.id === 'outros')).toBe(true);

    const incomes = getAllFinanceCategories(customCats, 'receita');
    expect(incomes.some((c) => c.id === 'cat-bonus')).toBe(true);
    expect(incomes.some((c) => c.id === 'cat-pets')).toBe(false);
  });
});
