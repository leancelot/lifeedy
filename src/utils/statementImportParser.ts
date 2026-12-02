import { FinanceCategory, Transaction, TransactionType } from '../types';
import { formatLocalDateIso } from './dateUtils';
import { guessFinanceCategoryFromText } from './draftConversionUtils';

export interface ParsedStatementItem {
  id: string;
  fitId?: string;
  date: string; // YYYY-MM-DD
  title: string;
  amount: number;
  type: TransactionType;
  category: FinanceCategory;
  paymentMethod: NonNullable<Transaction['paymentMethod']>;
  notes?: string;
  isDuplicate: boolean;
  duplicateReason?: string;
  selected: boolean;
}

export interface StatementParseResult {
  format: 'ofx' | 'csv';
  items: ParsedStatementItem[];
  skippedCount: number;
  bankLabel?: string;
  error?: string;
}

export async function decodeStatementFileBuffer(buffer: ArrayBuffer): Promise<string> {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  if (!utf8.includes('\uFFFD')) {
    return utf8;
  }
  try {
    return new TextDecoder('windows-1252', { fatal: false }).decode(buffer);
  } catch {
    return utf8;
  }
}

function inferPaymentMethod(text: string, type: TransactionType): NonNullable<Transaction['paymentMethod']> {
  const lower = text.toLowerCase();
  if (lower.includes('pix')) return 'pix';
  if (lower.includes('credito') || lower.includes('crédito') || lower.includes('fatura')) {
    return 'cartao_credito';
  }
  if (lower.includes('debito') || lower.includes('débito') || lower.includes('compra cartao')) {
    return 'cartao_debito';
  }
  if (lower.includes('saque') || lower.includes('dinheiro')) return 'dinheiro';
  if (type === 'receita' && lower.includes('pix')) return 'pix';
  return 'transferencia';
}

function parseBrazilianAmount(raw: string): number | null {
  let cleaned = String(raw || '').trim();
  if (!cleaned) return null;

  let isNegative = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (cleaned.startsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  cleaned = cleaned.replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // 1.234,56 -> 1234.56
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,234.56 -> 1234.56
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    // 1234,56 -> 1234.56
    normalized = cleaned.replace(',', '.');
  }

  const num = parseFloat(normalized);
  if (!Number.isFinite(num)) return null;
  const signed = isNegative ? -Math.abs(num) : num;
  return Math.round(signed * 100) / 100;
}

function parseFlexibleDate(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const brMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (brMatch) {
    const [, d, m, yRaw] = brMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const mNum = parseInt(m, 10);
    const dNum = parseInt(d, 10);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // OFX YYYYMMDD...
  const ofxMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofxMatch) {
    const [, y, m, d] = ofxMatch;
    return `${y}-${m}-${d}`;
  }

  return null;
}

function extractOfxTagValue(block: string, tag: string): string {
  const xmlRegex = new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i');
  const xmlMatch = block.match(xmlRegex);
  if (xmlMatch) return xmlMatch[1].trim();

  const sgmlRegex = new RegExp(`<${tag}>([^\\r\\n<]+)`, 'i');
  const sgmlMatch = block.match(sgmlRegex);
  if (sgmlMatch) return sgmlMatch[1].trim();

  return '';
}

export function parseOfxStatement(rawText: string): StatementParseResult {
  const text = String(rawText || '').trim();
  const bankLabel =
    extractOfxTagValue(text, 'ORG') || extractOfxTagValue(text, 'BANKID') || undefined;

  const blocks: string[] = [];
  const blockRegex = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>|<\/CCSTMTTRNRS>|$))/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(text)) !== null) {
    if (match[1]) blocks.push(match[1]);
  }

  if (blocks.length === 0) {
    return {
      format: 'ofx',
      items: [],
      skippedCount: 0,
      bankLabel,
      error: 'Nenhuma transação <STMTTRN> encontrada neste arquivo OFX.',
    };
  }

  const items: ParsedStatementItem[] = [];
  let skippedCount = 0;

  blocks.forEach((block, idx) => {
    const rawAmt = extractOfxTagValue(block, 'TRNAMT');
    const amountSigned = parseBrazilianAmount(rawAmt);
    const rawDate =
      extractOfxTagValue(block, 'DTPOSTED') || extractOfxTagValue(block, 'DTUSER');
    const date = parseFlexibleDate(rawDate) || formatLocalDateIso();
    const memo = extractOfxTagValue(block, 'MEMO');
    const name = extractOfxTagValue(block, 'NAME');
    const trnType = extractOfxTagValue(block, 'TRNTYPE').toUpperCase();
    const fitId = extractOfxTagValue(block, 'FITID') || undefined;

    if (amountSigned === null || amountSigned === 0) {
      skippedCount += 1;
      return;
    }

    const titleRaw = (memo || name || 'Movimentação bancária').replace(/\s+/g, ' ').trim();
    const type: TransactionType =
      amountSigned > 0 || (trnType === 'CREDIT' && amountSigned >= 0) ? 'receita' : 'despesa';
    const absAmount = Math.round(Math.abs(amountSigned) * 100) / 100;
    const combinedText = `${titleRaw} ${name} ${memo}`;
    const guessedCat = guessFinanceCategoryFromText(combinedText);
    const category: FinanceCategory =
      type === 'receita' && guessedCat === 'outros' ? 'freelance' : guessedCat;

    items.push({
      id: `imp-ofx-${idx}-${Date.now()}`,
      fitId,
      date,
      title: titleRaw.slice(0, 120),
      amount: absAmount,
      type,
      category,
      paymentMethod: inferPaymentMethod(combinedText, type),
      notes: bankLabel ? `Importado OFX (${bankLabel})` : 'Importado via OFX',
      isDuplicate: false,
      selected: true,
    });
  });

  return {
    format: 'ofx',
    items,
    skippedCount,
    bankLabel,
  };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectCsvDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 8).join('\n');
  const semicolons = (sample.match(/;/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const tabs = (sample.match(/\t/g) || []).length;
  if (tabs > semicolons && tabs > commas) return '\t';
  if (semicolons >= commas) return ';';
  return ',';
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function parseCsvStatement(rawText: string): StatementParseResult {
  const cleanedText = String(rawText || '').replace(/^\uFEFF/, '');
  const lines = cleanedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      format: 'csv',
      items: [],
      skippedCount: 0,
      error: 'O arquivo CSV não possui linhas suficientes para importação.',
    };
  }

  const delimiter = detectCsvDelimiter(lines);

  // Find header line among first 10 lines
  let headerIdx = 0;
  let dateCol = -1;
  let titleCol = -1;
  let amountCol = -1;
  let creditCol = -1;
  let debitCol = -1;
  let typeCol = -1;

  for (let i = 0; i < Math.min(10, lines.length); i++) {
    const cols = splitCsvLine(lines[i], delimiter).map(normalizeHeader);
    const dIdx = cols.findIndex((c) => /^(data|date|dt|data lancamento|movimentacao)/.test(c));
    const tIdx = cols.findIndex((c) =>
      /^(titulo|descricao|historico|lancamento|title|memo|estabelecimento|nome|detalhe)/.test(c)
    );
    const aIdx = cols.findIndex((c) => /^(valor|amount|quantia|valor \(r\$\))/.test(c));
    const cIdx = cols.findIndex((c) => /^(credito|entrada|receita)/.test(c));
    const debIdx = cols.findIndex((c) => /^(debito|saida|despesa)/.test(c));
    const tpIdx = cols.findIndex((c) => /^(tipo|type|natureza)/.test(c));

    if (dIdx !== -1 && (aIdx !== -1 || (cIdx !== -1 && debIdx !== -1))) {
      headerIdx = i;
      dateCol = dIdx;
      titleCol = tIdx;
      amountCol = aIdx;
      creditCol = cIdx;
      debitCol = debIdx;
      typeCol = tpIdx;
      break;
    }
  }

  // Fallback headerless CSV: infer from first data line
  const startRow = dateCol !== -1 ? headerIdx + 1 : 0;
  if (dateCol === -1) {
    const firstCols = splitCsvLine(lines[0], delimiter);
    dateCol = firstCols.findIndex((c) => parseFlexibleDate(c) !== null);
    amountCol = firstCols.findIndex((c) => parseBrazilianAmount(c) !== null && parseFlexibleDate(c) === null);
    titleCol = firstCols.findIndex((_, idx) => idx !== dateCol && idx !== amountCol);
  }

  if (dateCol === -1 || (amountCol === -1 && creditCol === -1 && debitCol === -1)) {
    return {
      format: 'csv',
      items: [],
      skippedCount: 0,
      error: 'Não foi possível reconhecer as colunas de Data e Valor neste CSV.',
    };
  }

  const items: ParsedStatementItem[] = [];
  let skippedCount = 0;

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const date = parseFlexibleDate(cols[dateCol] || '');
    if (!date) {
      skippedCount += 1;
      continue;
    }

    const rawTitle =
      (titleCol >= 0 ? cols[titleCol] : '') ||
      cols.find((_, idx) => idx !== dateCol && idx !== amountCol && idx !== creditCol && idx !== debitCol) ||
      'Lançamento CSV';
    const title = rawTitle.replace(/\s+/g, ' ').trim();
    if (/^saldo\s+(anterior|do dia|atual|bloqueado)/i.test(title)) {
      skippedCount += 1;
      continue;
    }

    let signedAmount: number | null = null;
    if (amountCol >= 0) {
      signedAmount = parseBrazilianAmount(cols[amountCol] || '');
    } else {
      const cr = creditCol >= 0 ? parseBrazilianAmount(cols[creditCol] || '') : null;
      const db = debitCol >= 0 ? parseBrazilianAmount(cols[debitCol] || '') : null;
      if (cr && cr > 0) signedAmount = cr;
      else if (db && db !== 0) signedAmount = -Math.abs(db);
    }

    if (signedAmount === null || signedAmount === 0) {
      skippedCount += 1;
      continue;
    }

    let type: TransactionType = signedAmount > 0 ? 'receita' : 'despesa';
    if (typeCol >= 0 && cols[typeCol]) {
      const typeVal = normalizeHeader(cols[typeCol]);
      if (typeVal.includes('receita') || typeVal.includes('entrada') || typeVal.includes('credito')) {
        type = 'receita';
      } else if (typeVal.includes('despesa') || typeVal.includes('saida') || typeVal.includes('debito')) {
        type = 'despesa';
      }
    }

    const absAmount = Math.round(Math.abs(signedAmount) * 100) / 100;
    const guessed = guessFinanceCategoryFromText(title);
    const category: FinanceCategory =
      type === 'receita' && guessed === 'outros' ? 'freelance' : guessed;

    items.push({
      id: `imp-csv-${i}-${Date.now()}`,
      date,
      title: title.slice(0, 120),
      amount: absAmount,
      type,
      category,
      paymentMethod: inferPaymentMethod(title, type),
      notes: 'Importado via CSV',
      isDuplicate: false,
      selected: true,
    });
  }

  return {
    format: 'csv',
    items,
    skippedCount,
  };
}

export function parseStatementContent(rawText: string, fileName = ''): StatementParseResult {
  const lowerName = fileName.toLowerCase();
  const looksOfx =
    lowerName.endsWith('.ofx') ||
    lowerName.endsWith('.qfx') ||
    /<OFX>|<STMTTRN>|OFXHEADER:/i.test(rawText);

  if (looksOfx) {
    return parseOfxStatement(rawText);
  }
  return parseCsvStatement(rawText);
}

function dayDifference(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T12:00:00`).getTime();
  const b = new Date(`${dateB}T12:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.abs(Math.round((a - b) / (1000 * 60 * 60 * 24)));
}

export function markStatementDuplicates(
  items: ParsedStatementItem[],
  existingTransactions: Transaction[]
): ParsedStatementItem[] {
  return items.map((item) => {
    const match = existingTransactions.find(
      (tx) =>
        tx.type === item.type &&
        Math.abs(tx.amount - item.amount) < 0.01 &&
        dayDifference(tx.date, item.date) <= 1
    );

    if (!match) return item;

    const brDate = match.date.split('-').reverse().join('/');
    return {
      ...item,
      isDuplicate: true,
      selected: false,
      duplicateReason: `Possível duplicata de "${match.title}" (${brDate})`,
    };
  });
}
