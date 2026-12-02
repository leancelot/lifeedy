import { describe, expect, it } from 'vitest';
import { PendingBankNotification } from '../../types';
import {
  buildBankNotificationHistoryEntry,
  partitionImmediateBankNotifications,
  resolveNativeBankDecisionsBatch,
} from '../bankQueueUtils';

const makeItem = (overrides: Partial<PendingBankNotification>): PendingBankNotification => ({
  id: 'bn-1',
  bankName: 'Nubank',
  title: 'Pix recebido',
  amount: 120,
  type: 'receita',
  category: 'outros',
  date: '2026-11-27',
  paymentMethod: 'pix',
  rawText: 'Você recebeu um Pix de R$ 120,00',
  receivedAt: '2026-11-27T10:00:00.000Z',
  signature: 'sig-1',
  source: 'android',
  ...overrides,
});

describe('partitionImmediateBankNotifications', () => {
  it('aprova apenas lançamentos imediatos e mantém agendamentos futuros (isScheduled) na fila', () => {
    const immediate = makeItem({
      id: 'bn-now',
      title: 'Mercado Central',
      amount: 85.5,
      type: 'despesa',
      category: 'alimentacao',
      isScheduled: false,
    });
    const scheduled = makeItem({
      id: 'bn-future',
      title: 'Pix agendado aluguel',
      amount: 1800,
      type: 'despesa',
      category: 'moradia',
      isScheduled: true,
      date: '2026-12-05',
    });

    const result = partitionImmediateBankNotifications([immediate, scheduled], 1700000000000);

    expect(result.immediateItems.map((i) => i.id)).toEqual(['bn-now']);
    expect(result.remainingItems.map((i) => i.id)).toEqual(['bn-future']);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      title: 'Mercado Central',
      amount: 85.5,
      type: 'despesa',
      category: 'alimentacao',
      notes: 'Origem: Nubank',
    });
  });

  it('retorna lista vazia de transações quando só existem itens agendados na fila', () => {
    const onlyScheduled = makeItem({
      id: 'bn-only-sched',
      isScheduled: true,
    });

    const result = partitionImmediateBankNotifications([onlyScheduled]);

    expect(result.transactions).toEqual([]);
    expect(result.immediateItems).toEqual([]);
    expect(result.remainingItems).toHaveLength(1);
    expect(result.remainingItems[0].id).toBe('bn-only-sched');
  });
});

describe('resolveNativeBankDecisionsBatch', () => {
  it('processa decisões em segundo plano: confirma cashback InfinitePay como receita e descarta excluídos sem duplicar', () => {
    const existingPending = makeItem({
      id: 'bn-existing',
      bankName: 'Itaú',
      title: 'Padaria',
      amount: 22.5,
      type: 'despesa',
      category: 'alimentacao',
    });
    const existingDismissed = makeItem({
      id: 'bn-dismiss',
      title: 'Uber',
      amount: 18,
      type: 'despesa',
      category: 'transporte',
    });

    const result = resolveNativeBankDecisionsBatch({
      pendingItems: [existingPending, existingDismissed],
      processedDecisionIds: new Set(['bn-already-applied']),
      includeScheduledMessages: true,
      nowBase: 1700000000000,
      decisions: [
        {
          id: 'bn-cashback-closed-app',
          action: 'approve',
          resolvedAt: 1700000001000,
          event: {
            id: 'bn-cashback-closed-app',
            packageName: 'io.cloudwalk.infinitepaydash',
            bankName: 'InfinitePay',
            sourceKind: 'bank',
            title: 'Cashback recebido',
            text: 'Você ganhou R$ 1,50 de cashback pela sua compra de R$ 100,00',
            timestamp: new Date('2026-11-28T14:00:00Z').getTime(),
          },
        },
        {
          id: 'bn-existing',
          action: 'approve',
          resolvedAt: 1700000002000,
        },
        {
          id: 'bn-dismiss',
          action: 'dismiss',
          resolvedAt: 1700000003000,
        },
        {
          id: 'bn-already-applied',
          action: 'approve',
          resolvedAt: 1700000004000,
          event: {
            id: 'bn-already-applied',
            packageName: 'com.nu.production',
            bankName: 'Nubank',
            title: 'Compra',
            text: 'Compra aprovada de R$ 50,00 em Loja',
            timestamp: 1700000004000,
          },
        },
      ],
    });

    expect(result.approvedTransactions).toHaveLength(2);
    expect(result.approvedTransactions[0]).toMatchObject({
      type: 'receita',
      amount: 1.5,
      notes: 'Origem: InfinitePay',
    });
    expect(result.approvedTransactions[1]).toMatchObject({
      type: 'despesa',
      title: 'Padaria',
      amount: 22.5,
      notes: 'Origem: Itaú',
    });
    expect(Array.from(result.removedPendingIds)).toEqual([
      'bn-cashback-closed-app',
      'bn-existing',
      'bn-dismiss',
      'bn-already-applied',
    ]);
    expect(result.acknowledgedDecisionIds).toHaveLength(4);
    expect(result.updatedProcessedIds.has('bn-cashback-closed-app')).toBe(true);
    expect(result.updatedProcessedIds.has('bn-dismiss')).toBe(true);
    expect(result.historyEntries).toHaveLength(3);
    expect(result.historyEntries.map((h) => [h.pendingId, h.decision])).toEqual([
      ['bn-cashback-closed-app', 'approved'],
      ['bn-existing', 'approved'],
      ['bn-dismiss', 'dismissed'],
    ]);
  });

  it('constrói entrada de histórico com decisão revisada e preserva campos de auditoria', () => {
    const item = makeItem({
      id: 'bn-edit-1',
      bankName: 'Inter',
      title: 'Farmácia Central',
      amount: 64.9,
      type: 'despesa',
      category: 'saude',
      sourceKind: 'sms',
    });

    const entry = buildBankNotificationHistoryEntry(
      item,
      'edited',
      undefined,
      '2026-12-01T15:30:00.000Z'
    );
    expect(entry).toMatchObject({
      pendingId: 'bn-edit-1',
      bankName: 'Inter',
      title: 'Farmácia Central',
      amount: 64.9,
      type: 'despesa',
      category: 'saude',
      decision: 'edited',
      decidedAt: '2026-12-01T15:30:00.000Z',
      sourceKind: 'sms',
    });
  });
});
