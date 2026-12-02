import { shareOrDownloadTextFile } from '../services/encryptedBackupService';
import { CustomFinanceCategory, Transaction } from '../types';
import { getFinanceCategoryLabel } from './financeCategoryUtils';

const FORMULA_TRIGGER_PATTERN = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: string): string {
  const cleaned = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  const neutralized = FORMULA_TRIGGER_PATTERN.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildMonthlyFinanceCsv(
  transactions: Transaction[],
  customCategories: CustomFinanceCategory[] = []
): string {
  const headers = [
    'Data',
    'Tipo',
    'Título',
    'Categoria',
    'Valor (R$)',
    'Forma de Pagamento',
    'Status',
    'Vencimento',
    'Parcela',
    'Recorrente',
    'Impacta Saldo',
    'Observações',
  ];

  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const rows = sorted.map((tx) => [
    sanitizeCsvCell(tx.date),
    sanitizeCsvCell(tx.type === 'receita' ? 'Receita' : 'Despesa'),
    sanitizeCsvCell(tx.title),
    sanitizeCsvCell(getFinanceCategoryLabel(tx.category, customCategories)),
    tx.amount.toFixed(2).replace('.', ','),
    sanitizeCsvCell(tx.paymentMethod ? tx.paymentMethod.replace(/_/g, ' ') : ''),
    sanitizeCsvCell(tx.status === 'pending' ? 'A pagar' : 'Pago'),
    sanitizeCsvCell(tx.dueDate || ''),
    sanitizeCsvCell(
      tx.installmentNumber && tx.installmentTotal
        ? `${tx.installmentNumber}/${tx.installmentTotal}`
        : ''
    ),
    tx.recurring ? 'Sim' : 'Não',
    tx.ignoreInBalance ? 'Não (só registro)' : 'Sim',
    sanitizeCsvCell(tx.notes || ''),
  ]);

  return '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
}

export async function exportMonthlyFinanceCsv(params: {
  transactions: Transaction[];
  year: number;
  monthIndex: number;
  customCategories?: CustomFinanceCategory[];
}): Promise<'native_share' | 'web_share' | 'download'> {
  const csvContent = buildMonthlyFinanceCsv(params.transactions, params.customCategories);
  const fileName = `Extrato_Lifeedy_${params.year}_${String(params.monthIndex + 1).padStart(
    2,
    '0'
  )}.csv`;

  return shareOrDownloadTextFile({
    fileName,
    content: csvContent,
    mimeType: 'text/csv;charset=utf-8',
    chooserTitle: 'Exportar extrato financeiro (.csv)',
    preferShare: false,
  });
}
