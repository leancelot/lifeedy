import { describe, expect, it } from 'vitest';
import {
  buildInstallmentTransactions,
  computeFirstInvoiceMonth,
  computeMonthlyCardInvoices,
  computeMonthlyComparisonSeries,
  computeMonthlyPayablesSummary,
} from '../financeCardAndPayablesUtils';
import { CreditCardAccount, Transaction } from '../../types';

const sampleCardSameMonth: CreditCardAccount = {
  id: 'card-inter',
  name: 'Inter',
  closingDay: 5,
  dueDay: 15,
  limit: 4000,
  color: '#B6543C',
  createdAt: '2026-10-01T00:00:00Z',
};

const sampleCardNextMonth: CreditCardAccount = {
  id: 'card-nubank',
  name: 'Nubank',
  closingDay: 25,
  dueDay: 5,
  limit: 6000,
  color: '#8B3F2D',
  createdAt: '2026-10-01T00:00:00Z',
};

describe('financeCardAndPayablesUtils', () => {
  it('calcula o mês da primeira fatura respeitando fechamento e vencimento no mesmo mês ou no mês seguinte', () => {
    // Cartão fecha 5 e vence 15: compra dia 04 entra no dia 15 do mesmo mês
    const beforeCloseSame = computeFirstInvoiceMonth('2026-11-04', 5, 15);
    expect(beforeCloseSame.dueDate).toBe('2026-11-15');

    // Cartão fecha 5 e vence 15: compra dia 06 cai para 15 do próximo mês
    const afterCloseSame = computeFirstInvoiceMonth('2026-11-06', 5, 15);
    expect(afterCloseSame.dueDate).toBe('2026-12-15');

    // Cartão fecha 25 e vence 5: compra dia 20 entra no dia 05 do mês seguinte
    const beforeCloseNext = computeFirstInvoiceMonth('2026-11-20', 25, 5);
    expect(beforeCloseNext.dueDate).toBe('2026-12-05');

    // Cartão fecha 25 e vence 5: compra dia 26 pula para dia 05 de dois meses depois
    const afterCloseNext = computeFirstInvoiceMonth('2026-11-26', 25, 5);
    expect(afterCloseNext.dueDate).toBe('2027-01-05');
  });

  it('divide compra parcelada distribuindo centavos restantes na 1ª parcela e ajusta cada vencimento', () => {
    const items = buildInstallmentTransactions({
      baseTransaction: {
        type: 'despesa',
        title: 'Monitor 4K',
        amount: 0,
        category: 'outros',
        date: '2026-11-26',
        paymentMethod: 'cartao_credito',
      },
      installmentsCount: 3,
      amountMode: 'total',
      inputAmount: 1000,
      card: sampleCardNextMonth,
    });

    expect(items).toHaveLength(3);
    expect(items[0].amount).toBe(333.34);
    expect(items[1].amount).toBe(333.33);
    expect(items[2].amount).toBe(333.33);
    expect(items[0].date).toBe('2027-01-05');
    expect(items[1].date).toBe('2027-02-05');
    expect(items[2].date).toBe('2027-03-05');
    expect(items[0].installmentGroupId).toBe(items[1].installmentGroupId);
    expect(items[0].installmentNumber).toBe(1);
    expect(items[2].installmentNumber).toBe(3);
    expect(items[0].installmentTotal).toBe(3);
    expect(items[0].status).toBe('pending');
  });

  it('resume contas a pagar vencidas, que vencem hoje e já liquidadas sem contar ignoreInBalance', () => {
    const txs: Transaction[] = [
      {
        id: 'p1',
        type: 'despesa',
        title: 'Energia',
        amount: 180,
        category: 'moradia',
        date: '2026-11-10',
        dueDate: '2026-11-10',
        status: 'pending',
      },
      {
        id: 'p2',
        type: 'despesa',
        title: 'Internet',
        amount: 120,
        category: 'moradia',
        date: '2026-11-15',
        dueDate: '2026-11-15',
        status: 'pending',
      },
      {
        id: 'p3',
        type: 'despesa',
        title: 'Supermercado',
        amount: 300,
        category: 'alimentacao',
        date: '2026-11-05',
      },
      {
        id: 'p4',
        type: 'despesa',
        title: 'Só histórico',
        amount: 999,
        category: 'outros',
        date: '2026-11-08',
        status: 'pending',
        ignoreInBalance: true,
      },
    ];

    const summary = computeMonthlyPayablesSummary(txs, 2026, 10, '2026-11-15');
    expect(summary.pendingCount).toBe(2);
    expect(summary.totalPending).toBe(300);
    expect(summary.overdueCount).toBe(1);
    expect(summary.overdueTotal).toBe(180);
    expect(summary.dueTodayCount).toBe(1);
    expect(summary.dueTodayTotal).toBe(120);
    expect(summary.paidCount).toBe(1);
    expect(summary.totalPaid).toBe(300);
  });

  it('agrupa faturas mensais por cartão e calcula status aberta, fechada e paga', () => {
    const txs: Transaction[] = [
      {
        id: 'c1',
        type: 'despesa',
        title: 'Uber',
        amount: 45,
        category: 'transporte',
        date: '2026-11-15',
        paymentMethod: 'cartao_credito',
        cardId: 'card-inter',
        status: 'pending',
      },
      {
        id: 'c2',
        type: 'despesa',
        title: 'Farmácia',
        amount: 90,
        category: 'saude',
        date: '2026-11-05',
        paymentMethod: 'cartao_credito',
        cardId: 'card-nubank',
        status: 'paid',
      },
    ];

    const invoices = computeMonthlyCardInvoices(
      txs,
      [sampleCardSameMonth, sampleCardNextMonth],
      2026,
      10,
      '2026-11-10'
    );
    const inter = invoices.find((i) => i.cardId === 'card-inter');
    const nubank = invoices.find((i) => i.cardId === 'card-nubank');
    expect(inter?.status).toBe('closed'); // fecha dia 05, hoje é dia 10
    expect(inter?.pendingTotal).toBe(45);
    expect(nubank?.status).toBe('paid');
    expect(nubank?.paidTotal).toBe(90);
  });

  it('monta comparativo dos últimos 6 meses com variação percentual MoM', () => {
    const txs: Transaction[] = [
      { id: '1', type: 'receita', title: 'Salário', amount: 5000, category: 'salario', date: '2026-10-05' },
      { id: '2', type: 'despesa', title: 'Gastos Out', amount: 2000, category: 'moradia', date: '2026-10-10' },
      { id: '3', type: 'receita', title: 'Salário', amount: 5500, category: 'salario', date: '2026-11-05' },
      { id: '4', type: 'despesa', title: 'Gastos Nov', amount: 2500, category: 'moradia', date: '2026-11-10' },
    ];

    const series = computeMonthlyComparisonSeries(txs, 2026, 10, 6);
    expect(series.points).toHaveLength(6);
    expect(series.points[5].key).toBe('2026-11');
    expect(series.points[5].isSelected).toBe(true);
    expect(series.expenseDeltaPct).toBe(25);
    expect(series.incomeDeltaPct).toBe(10);
  });
});
