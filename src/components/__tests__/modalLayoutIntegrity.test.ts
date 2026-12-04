import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../context/AppContext', () => ({
  useWorkspace: () => ({
    enabledModules: {
      creditCards: true,
      payables: true,
      budgetsAndGoals: true,
      bankCaptureAndComparison: true,
      dashboardWeather: true,
      dashboardDrafts: true,
      aiAssistant: true,
      receiptAndStatementImport: true,
    },
    signInWithGoogleAccount: async () => {},
  }),
  usePlanner: () => ({
    tasks: [],
    calendarEvents: [],
    addTask: () => {},
    updateTask: () => {},
    addLocalEvent: () => {},
    updateLocalEvent: () => {},
    addDraftNote: () => {},
    updateEventImages: () => {},
    createGoogleEvent: async () => ({ ok: false }),
    updateGoogleEvent: () => {},
    googleCalendarState: {
      calendars: [],
      selectedCalendarIds: [],
      isConnectedAccount: false,
      hasLiveSession: false,
      isSyncing: false,
      tokenExpiredNeedsReconnect: false,
    },
  }),
  useFinance: () => ({
    transactions: [],
    addTransaction: () => {},
    addTransactionsBatch: () => {},
    updateTransaction: () => {},
    approvePendingBankNotification: () => {},
    creditCards: [],
    customCategories: [],
  }),
}));

vi.mock('../../context/BackNavigationContext', () => ({
  useBackHandler: () => {},
}));

import { QuickCreateModal } from '../Common/QuickCreateModal';

const readWorkspaceFile = (relativePath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relativePath), 'utf8');

describe('Modal layout & CSS containing-block integrity', () => {
  it('tabEnter e animações de sheet não mantêm transform ativo após concluir (evita prender fixed inset-0)', () => {
    const css = readWorkspaceFile('src/index.css');

    expect(css).toContain('.animate-tab-enter {\n  animation: tabEnter 180ms cubic-bezier(0.16, 1, 0.3, 1) backwards;');
    expect(css).toContain('.animate-bottom-sheet {\n  animation: bottomSheetUp 200ms cubic-bezier(0.16, 1, 0.3, 1) backwards;');
    expect(css).toContain('.animate-sheet-up {\n  animation: sheetUp 190ms cubic-bezier(0.16, 1, 0.3, 1) backwards;');

    const tabEnterBlock = css.match(/@keyframes tabEnter\s*\{[\s\S]*?\n\}/)?.[0] || '';
    expect(tabEnterBlock).toContain('transform: none;');
    expect(tabEnterBlock).not.toMatch(/to\s*\{[^}]*translate3d/);
  });

  it('modais renderizados dentro de abas utilizam ModalPortal para montar em document.body acima de Header e MobileNav', () => {
    const modalBearingTabFiles = [
      'src/components/Finance/FinanceModals.tsx',
      'src/components/Finance/FinancePasteBankModal.tsx',
      'src/components/Finance/CreditCardModals.tsx',
      'src/components/Finance/StatementImportModal.tsx',
      'src/components/Finance/ReceiptScannerModal.tsx',
      'src/components/Finance/BankCaptureConfigModal.tsx',
      'src/components/Agenda/AgendaModals.tsx',
      'src/components/Account/AccountSettingsModal.tsx',
      'src/components/Dashboard/DraftDetailModal.tsx',
      'src/components/Dashboard/RichDraftModal.tsx',
      'src/components/Common/ConfirmModal.tsx',
      'src/components/Common/GlobalConfirmModal.tsx',
      'src/components/Common/QuickCreateModal.tsx',
      'src/components/Notifications/NotificationCenterModal.tsx',
      'src/components/AIAssistant/AIAssistantModal.tsx',
    ];

    for (const file of modalBearingTabFiles) {
      const source = readWorkspaceFile(file);
      expect(source, `${file} deve importar e usar ModalPortal`).toContain('ModalPortal');
    }
  });

  it('QuickCreateModal renderiza cabeçalho fixo, corpo rolável isolado e campos únicos na edição de transação', () => {
    const noop = () => {};
    const html = renderToStaticMarkup(
      React.createElement(QuickCreateModal, {
        isOpen: true,
        request: {
          mode: 'edit',
          tab: 'transaction',
          editingTransaction: {
            id: 'tx-1',
            type: 'receita',
            title: 'Cashback',
            amount: 0.08,
            category: 'outros',
            date: '2026-11-30',
            paymentMethod: 'cartao_credito',
            status: 'paid',
          },
        },
        onOpenCreditCards: noop,
        onOpenCustomCategories: noop,
        onClose: noop,
      })
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('flex-1 min-h-0 overflow-y-auto overscroll-contain');

    expect(html.match(/Editar Transação/g)?.length).toBe(1);
    expect(html.match(/Método de Pagamento/g)?.length).toBe(1);
    expect(html.match(/id="txRecurringCheckbox"/g)?.length).toBe(1);
    expect(html.match(/id="txIgnoreInBalanceCheckbox"/g)?.length).toBe(1);
    expect(html.match(/Notas \/ Observações/g)?.length).toBe(1);
    expect(html.match(/Salvar Alterações/g)?.length).toBe(1);
  });
});
