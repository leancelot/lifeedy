import { DraftColorId, DraftNote, FinanceCategory } from '../types';

export interface DraftColorOption {
  id: DraftColorId;
  label: string;
  swatchClass: string;
  cardClass: string;
  agendaRowClass: string;
  iconBoxClass: string;
  accentTextClass: string;
}

export const DRAFT_COLOR_OPTIONS: DraftColorOption[] = [
  {
    id: 'default',
    label: 'Branco',
    swatchClass: 'bg-[#FFFFFF] dark:bg-[#1A1C21] border-[#D1D5DB] dark:border-[#363A45]',
    cardClass:
      'bg-[#FFFFFF] dark:bg-[#1A1C21] border-[#E5E7EB] dark:border-[#2A2D35]',
    agendaRowClass:
      'bg-[#FFFFFF] dark:bg-[#1A1C21] hover:bg-[#F7F8FA] dark:hover:bg-[#24272E] border-[#E5E7EB] dark:border-[#2A2D35]',
    iconBoxClass: 'bg-[#F2F3F5] dark:bg-[#24272E]',
    accentTextClass: 'text-[#1A1B1E] dark:text-[#F4F5F7]',
  },
  {
    id: 'amber',
    label: 'Areia',
    swatchClass: 'bg-[#F6E2BE] dark:bg-[#5E451E] border-[#DFBA78] dark:border-[#9E7432]',
    cardClass:
      'bg-[#FAF2E4] dark:bg-[#231D16] border-[#EAD5AE] dark:border-[#4A3A20]',
    agendaRowClass:
      'bg-[#FAF2E4] dark:bg-[#231D16] hover:bg-[#F5E8D1] dark:hover:bg-[#2B2216] border-[#EAD5AE] dark:border-[#4A3A20]',
    iconBoxClass: 'bg-[#F3E5CE] dark:bg-[#332613]',
    accentTextClass: 'text-[#8C5E22] dark:text-[#E2C8A0]',
  },
  {
    id: 'sage',
    label: 'Sálvia',
    swatchClass: 'bg-[#D6ECDF] dark:bg-[#204232] border-[#9BCBB0] dark:border-[#397358]',
    cardClass:
      'bg-[#F1F8F4] dark:bg-[#14201A] border-[#C9E2D3] dark:border-[#264234]',
    agendaRowClass:
      'bg-[#F1F8F4] dark:bg-[#14201A] hover:bg-[#E7F3EC] dark:hover:bg-[#1A2A22] border-[#C9E2D3] dark:border-[#264234]',
    iconBoxClass: 'bg-[#E3F1E9] dark:bg-[#1D3529]',
    accentTextClass: 'text-[#246A49] dark:text-[#4AA878]',
  },
  {
    id: 'rose',
    label: 'Coral',
    swatchClass: 'bg-[#F5D6D2] dark:bg-[#522723] border-[#DEA29B] dark:border-[#8C453E]',
    cardClass:
      'bg-[#FCF2F1] dark:bg-[#231716] border-[#EBCAC6] dark:border-[#4A2E2B]',
    agendaRowClass:
      'bg-[#FCF2F1] dark:bg-[#231716] hover:bg-[#F8E7E5] dark:hover:bg-[#2C1D1B] border-[#EBCAC6] dark:border-[#4A2E2B]',
    iconBoxClass: 'bg-[#F6DFDC] dark:bg-[#38211E]',
    accentTextClass: 'text-[#C24535] dark:text-[#E87A6B]',
  },
  {
    id: 'slate',
    label: 'Ardósia',
    swatchClass: 'bg-[#DCE4EE] dark:bg-[#263242] border-[#A9BAD0] dark:border-[#455A75]',
    cardClass:
      'bg-[#F2F5F9] dark:bg-[#161B22] border-[#CDD7E4] dark:border-[#2B3544]',
    agendaRowClass:
      'bg-[#F2F5F9] dark:bg-[#161B22] hover:bg-[#E8EEF5] dark:hover:bg-[#1D242E] border-[#CDD7E4] dark:border-[#2B3544]',
    iconBoxClass: 'bg-[#E4EBF4] dark:bg-[#222C3A]',
    accentTextClass: 'text-[#435B78] dark:text-[#8FB0D6]',
  },
];

export function normalizeDraftColor(color?: string): DraftColorId {
  if (color === 'amber' || color === 'sage' || color === 'rose' || color === 'slate') {
    return color;
  }
  return 'default';
}

export function getDraftColorMeta(color?: string, isPinned?: boolean): DraftColorOption {
  const normalized = normalizeDraftColor(color);
  if (normalized !== 'default') {
    return (
      DRAFT_COLOR_OPTIONS.find((opt) => opt.id === normalized) || DRAFT_COLOR_OPTIONS[0]
    );
  }
  if (isPinned) {
    return {
      ...DRAFT_COLOR_OPTIONS[0],
      cardClass:
        'bg-[#FAF2E4]/75 dark:bg-[#231D16] border-[#E9D9BE] dark:border-[#4A3B26]',
    };
  }
  return DRAFT_COLOR_OPTIONS[0];
}

export function formatDraftScheduledLabel(
  scheduledDate: string | undefined,
  todayStr: string
): string | null {
  if (!scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) return null;
  if (scheduledDate === todayStr) return 'Hoje';

  const todayMs = new Date(`${todayStr}T12:00:00`).getTime();
  const targetMs = new Date(`${scheduledDate}T12:00:00`).getTime();
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays === 1) return 'Amanhã';
  if (diffDays === -1) return 'Ontem';

  return new Date(`${scheduledDate}T12:00:00`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatDraftForClipboard(draft: DraftNote): string {
  const sections: string[] = [];
  const title = (draft.title || '').trim();
  const content = (draft.content || '').trim();

  if (title) {
    sections.push(title);
  }
  if (draft.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.scheduledDate)) {
    const formattedDate = new Date(`${draft.scheduledDate}T12:00:00`).toLocaleDateString('pt-BR');
    sections.push(`Agenda: ${formattedDate}`);
  }
  if (content && content !== title) {
    sections.push(content);
  }

  const items = draft.checklistItems || [];
  if (items.length > 0) {
    sections.push(
      items.map((item) => `${item.completed ? '[x]' : '[ ]'} ${item.text}`).join('\n')
    );
  }

  return sections.join('\n\n').trim();
}

export function matchesDraftSearch(draft: DraftNote, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if ((draft.title || '').toLowerCase().includes(q)) return true;
  if ((draft.content || '').toLowerCase().includes(q)) return true;
  return (draft.checklistItems || []).some((item) => item.text.toLowerCase().includes(q));
}

export function extractAmountFromDraftText(text: string): number | null {
  if (!text) return null;

  // Strip dates like 17/11/2026 or 17-11 and times like 14:30 before scanning numbers
  const sanitized = text
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ');

  // Priority 1: Explicit R$ value (e.g. R$ 1.234,56 or R$ 45,90 or R$ 80)
  const currencyMatch = sanitized.match(/R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})|\d+(?:[.,]\d{1,2})?)/i);
  if (currencyMatch) {
    const parsed = parseBrazilianNumber(currencyMatch[1]);
    if (parsed !== null && parsed > 0) return parsed;
  }

  // Priority 2: Standalone decimal number (e.g. 45,90 or 120.50 or 1.250,00)
  const decimalMatch = sanitized.match(/\b(\d{1,3}(?:\.\d{3})*,\d{1,2}|\d+[.,]\d{2})\b/);
  if (decimalMatch) {
    const parsed = parseBrazilianNumber(decimalMatch[1]);
    if (parsed !== null && parsed > 0) return parsed;
  }

  return null;
}

function parseBrazilianNumber(raw: string): number | null {
  let normalized = raw.trim();
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

export function guessFinanceCategoryFromText(text: string): FinanceCategory {
  const t = text.toLowerCase();
  if (/(mercado|supermercado|almo[cç]o|jantar|lanche|caf[eé]|restaurante|ifood|padaria|pizza)/.test(t)) {
    return 'alimentacao';
  }
  if (/(uber|99|gasolina|combust[ií]vel|[oô]nibus|metr[oô]|estacionamento|ped[aá]gio|passagem)/.test(t)) {
    return 'transporte';
  }
  if (/(farm[aá]cia|rem[eé]dio|m[eé]dic|consulta|dentista|exame|plano de sa[uú]de)/.test(t)) {
    return 'saude';
  }
  if (/(aluguel|condom[ií]nio|luz|energia|[aá]gua|internet|g[aá]s|iptu|celular)/.test(t)) {
    return 'moradia';
  }
  if (/(curso|livro|faculdade|escola|aula|apostila)/.test(t)) {
    return 'educacao';
  }
  if (/(cinema|show|viagem|streaming|netflix|spotify|jogo|lazer)/.test(t)) {
    return 'lazer';
  }
  if (/(sal[aá]rio|pagamento|adiantamento)/.test(t)) {
    return 'salario';
  }
  if (/(freela|freelance|projeto|cliente)/.test(t)) {
    return 'freelance';
  }
  return 'outros';
}

export function buildDraftSummaryNote(draft: DraftNote): { title: string; notes: string } {
  const cleanTitle = draft.title.trim() || draft.content.trim().split('\n')[0].slice(0, 60) || 'Nota';
  const parts: string[] = [];
  if (draft.content.trim() && draft.content.trim() !== cleanTitle) {
    parts.push(draft.content.trim());
  }
  const items = draft.checklistItems || [];
  if (items.length > 0) {
    parts.push(items.map((i) => `${i.completed ? '[x]' : '[ ]'} ${i.text}`).join('\n'));
  }
  return {
    title: cleanTitle,
    notes: parts.join('\n\n').trim(),
  };
}
