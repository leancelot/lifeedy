import { describe, expect, it } from 'vitest';
import { Transaction } from '../../types';
import {
  computePeriodSpendingAnalytics,
  getPeriodBounds,
  isInvestmentCategory,
  shiftPeriodReferenceDate,
} from '../financeSpendingAnalytics';

const makeTx = (overrides: Partial<Transaction>): Transaction => ({
  id: overrides.id || 'tx-1',
  type: overrides.type || 'despesa',
  title: overrides.title || 'Compra',
  amount: overrides.amount ?? 100,
  category: overrides.category || 'alimentacao',
  date: overrides.date || '2026-12-05',
  recurring: overrides.recurring ?? false,
  ...overrides,
});

describe('financeSpendingAnalytics', () => {
  it('detecta categoria nativa e personalizada de investimentos', () => {
    expect(isInvestmentCategory('investimentos', [])).toBe(true);
    expect(isInvestmentCategory('alimentacao', [])).toBe(false);
    expect(
      isInvestmentCategory('custom_cdb', [
        { id: 'custom_cdb', name: 'Investimentos CDB', type: 'despesa', color: '#246A49' },
      ])
    ).toBe(true);
  });

  it('separa investimentos dos gastos do dia a dia e calcula percentual sobre entradas no mês', () => {
    const txs: Transaction[] = [
      makeTx({ id: 'inc-1', type: 'receita', title: 'Salário', amount: 5000, category: 'salario', date: '2026-12-01' }),
      makeTx({ id: 'exp-1', type: 'despesa', title: 'Aluguel', amount: 1500, category: 'moradia', date: '2026-12-02', recurring: true }),
      makeTx({ id: 'exp-2', type: 'despesa', title: 'Mercado', amount: 500, category: 'alimentacao', date: '2026-12-05' }),
      makeTx({ id: 'inv-1', type: 'despesa', title: 'Tesouro Direto', amount: 1000, category: 'investimentos', date: '2026-12-06' }),
      makeTx({ id: 'note-1', type: 'despesa', title: 'Anotação', amount: 9999, category: 'outros', date: '2026-12-06', ignoreInBalance: true }),
      // Mês anterior: novembro/2026
      makeTx({ id: 'prev-1', type: 'despesa', title: 'Novembro Gastos', amount: 1000, category: 'moradia', date: '2026-11-10' }),
    ];

    const result = computePeriodSpendingAnalytics({
      transactions: txs,
      referenceDate: new Date(2026, 11, 1), // Dezembro/2026
      mode: 'monthly',
      pendingRecurringTotal: 300,
      todayStr: '2026-12-10',
    });

    expect(result.incomeTotal).toBe(5000);
    expect(result.routineSpendTotal).toBe(2000); // Aluguel + Mercado (exclui investimentos e ignoreInBalance)
    expect(result.investedTotal).toBe(1000);
    expect(result.totalOutflows).toBe(3000);

    expect(result.routineSpendIncomePct).toBe(40);
    expect(result.investedIncomePct).toBe(20);
    expect(result.totalOutflowsIncomePct).toBe(60);

    // Comparativo com mês anterior (2000 vs 1000 -> +100%)
    expect(result.previousRoutineSpendTotal).toBe(1000);
    expect(result.routineDeltaAmount).toBe(1000);
    expect(result.routineDeltaPct).toBe(100);

    // Média diária (10 dias corridos em dezembro até 2026-12-10 -> 2000 / 10 = 200)
    expect(result.dailyAverageRoutineSpend).toBe(200);

    // Maior gasto comum é Aluguel (1500), não Tesouro Direto nem note-1
    expect(result.highestRoutineExpense?.title).toBe('Aluguel');
    expect(result.highestRoutineExpense?.amount).toBe(1500);

    // Previsão: 2000 realizados + 300 fixas pendentes + (500 variável / 10d * 21 dias restantes = 1050) = 3350
    expect(result.monthForecast).not.toBeNull();
    expect(result.monthForecast?.dailyVariableRate).toBe(50);
    expect(result.monthForecast?.remainingDays).toBe(21);
    expect(result.monthForecast?.projectedVariableAddition).toBe(1050);
    expect(result.monthForecast?.projectedRoutineTotal).toBe(3350);

    // Ranking de categorias ordenado decrescente
    expect(result.categories.map((c) => c.category)).toEqual([
      'moradia',
      'investimentos',
      'alimentacao',
    ]);
    expect(result.categories[1].isInvestment).toBe(true);
  });

  it('agrega janela de 6 meses e compara contra os 6 meses imediatamente anteriores', () => {
    const txs: Transaction[] = [
      // Janela atual Jul/26 – Dez/26
      makeTx({ id: 'c1', amount: 400, date: '2026-07-15', category: 'moradia' }),
      makeTx({ id: 'c2', amount: 600, date: '2026-11-20', category: 'alimentacao' }),
      makeTx({ id: 'c3', type: 'receita', amount: 2000, date: '2026-10-01', category: 'salario' }),
      // Janela anterior Jan/26 – Jun/26
      makeTx({ id: 'p1', amount: 800, date: '2026-03-10', category: 'moradia' }),
    ];

    const result = computePeriodSpendingAnalytics({
      transactions: txs,
      referenceDate: new Date(2026, 11, 1), // Dez/26 -> Jul/26..Dez/26
      mode: 'semiannual',
      todayStr: '2026-12-02',
    });

    expect(result.bounds.startDate).toBe('2026-07-01');
    expect(result.bounds.endDate).toBe('2026-12-31');
    expect(result.routineSpendTotal).toBe(1000);
    expect(result.previousRoutineSpendTotal).toBe(800);
    expect(result.routineDeltaPct).toBe(25);
    expect(result.routineSpendIncomePct).toBe(50);
    expect(result.monthForecast).toBeNull();
  });

  it('agrega janela anual e navega de 6 em 6 meses ou ano a ano corretamente', () => {
    const txs: Transaction[] = [
      makeTx({ id: 'a1', amount: 1200, date: '2026-01-10', category: 'moradia' }),
      makeTx({ id: 'a2', amount: 800, date: '2026-08-18', category: 'lazer' }),
      makeTx({ id: 'a0', amount: 2500, date: '2025-05-02', category: 'moradia' }),
    ];

    const annual = computePeriodSpendingAnalytics({
      transactions: txs,
      referenceDate: new Date(2026, 5, 1),
      mode: 'annual',
      todayStr: '2026-12-02',
    });

    expect(annual.bounds.startDate).toBe('2026-01-01');
    expect(annual.bounds.endDate).toBe('2026-12-31');
    expect(annual.routineSpendTotal).toBe(2000);
    expect(annual.previousRoutineSpendTotal).toBe(2500);
    expect(annual.routineDeltaPct).toBe(-20);
    expect(annual.routineSpendIncomePct).toBeNull(); // sem entradas registradas

    const shiftedSemi = shiftPeriodReferenceDate(new Date(2026, 11, 1), 'semiannual', -1);
    expect(shiftedSemi.getFullYear()).toBe(2026);
    expect(shiftedSemi.getMonth()).toBe(5); // Jun/26

    const shiftedAnnual = shiftPeriodReferenceDate(new Date(2026, 11, 1), 'annual', -1);
    expect(shiftedAnnual.getFullYear()).toBe(2025);

    const pastBounds = getPeriodBounds('monthly', new Date(2026, 9, 1), '2026-12-02');
    expect(pastBounds.isCurrentActiveMonth).toBe(false);
    expect(pastBounds.elapsedDays).toBe(31);
  });
});
