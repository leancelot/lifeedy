import { FinanceCategory, TaskItem, Transaction, TransactionType } from '../types';
import { CalendarEventPayload } from '../context/hooks/useLocalCalendarActions';
import { extractBRLAmount, parseBankNotificationText } from './bankNotificationParser';
import { formatLocalDateIso } from '../utils/dateUtils';

export interface AssistantActionPayload {
  type: 'transaction' | 'task' | 'event';
  transaction?: Omit<Transaction, 'id'>;
  task?: Omit<TaskItem, 'id'>;
  event?: CalendarEventPayload;
}

export interface AssistantMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  actionPayload?: AssistantActionPayload;
}

export interface AssistantAnalysisResult {
  replyText: string;
  actionPayload?: AssistantActionPayload;
}

function getRelativeDateIso(lower: string): string {
  const now = new Date();
  if (/\bamanh[ãa]\b/i.test(lower)) {
    now.setDate(now.getDate() + 1);
  }
  return formatLocalDateIso(now);
}

function extractHourMinute(lower: string): string | undefined {
  const match = lower.match(/\b([01]?\d|2[0-3])(?:[:h]([0-5]\d)|\s*horas?)\b/i);
  if (!match) return undefined;
  const hh = String(Number(match[1])).padStart(2, '0');
  const mm = match[2] ? String(Number(match[2])).padStart(2, '0') : '00';
  return `${hh}:${mm}`;
}

export function analyzeUserAssistantMessage(
  inputMessage: string,
  contextData: {
    transactions: Transaction[];
    tasks: TaskItem[];
  }
): AssistantAnalysisResult {
  const text = inputMessage.trim();
  const lower = text.toLowerCase();

  // 1. Resumo de Gastos / Entradas / Investimentos
  if (
    /\b(?:gastos?|gastei|quanto\s*gastei|investimentos?|saldo|quanto\s*tenho|resumo|extrato|balan[çc]o|como\s*est[aá]\s*meu\s*dinheiro)\b/i.test(
      lower
    ) &&
    !/\d+[.,]?\d*/.test(lower)
  ) {
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const monthly = contextData.transactions.filter((tx) => {
      const d = new Date(tx.date + 'T00:00:00');
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear && !tx.ignoreInBalance;
    });

    const income = monthly.filter((t) => t.type === 'receita').reduce((s, t) => s + t.amount, 0);
    const invested = monthly
      .filter((t) => t.type === 'despesa' && t.category === 'investimentos')
      .reduce((s, t) => s + t.amount, 0);
    const routineSpend = monthly
      .filter((t) => t.type === 'despesa' && t.category !== 'investimentos')
      .reduce((s, t) => s + t.amount, 0);
    const pct = income > 0 ? Math.round(((routineSpend + invested) / income) * 100) : null;

    const fmt = (v: number) =>
      new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

    return {
      replyText: `Neste mês, seus gastos do dia a dia somam ${fmt(routineSpend)}${
        invested > 0 ? ` e você investiu ${fmt(invested)}` : ''
      }. As entradas registradas totalizam ${fmt(income)}${
        pct !== null ? ` (${pct}% comprometido)` : ''
      }. Posso ajudar a registrar mais algum lançamento?`,
    };
  }

  // 2. Dica de Economia / Insights
  if (/\b(?:dica|economia|economizar|como\s*poupar|gastando\s*muito)\b/i.test(lower)) {
    const currentMonth = new Date().getMonth();
    const monthly = contextData.transactions.filter((tx) => {
      const d = new Date(tx.date + 'T00:00:00');
      return d.getMonth() === currentMonth && tx.type === 'despesa';
    });

    const categories: Record<string, number> = {};
    monthly.forEach((t) => {
      categories[t.category] = (categories[t.category] || 0) + t.amount;
    });

    let topCat = 'Alimentação';
    let topVal = 0;
    for (const [cat, val] of Object.entries(categories)) {
      if (val > topVal) {
        topVal = val;
        topCat = cat;
      }
    }

    return {
      replyText: `Analisando seus gastos recentes, sua maior categoria de despesa é ${topCat} (${new Intl.NumberFormat(
        'pt-BR',
        { style: 'currency', currency: 'BRL' }
      ).format(topVal)}). Uma dica de ouro é planejar compras semanais em vez de diárias para reduzir gastos por impulso!`,
    };
  }

  // 3. Agendar compromisso / evento na agenda
  if (
    /\b(?:agendar|marcar|evento|reuni[aã]o|consulta|encontro|compromisso)\b/i.test(lower) &&
    !/\bpendentes?\b/i.test(lower)
  ) {
    const cleanedSummary = text
      .replace(/^(?:agendar|marcar|criar\s*evento|novo\s*compromisso|evento|compromisso)\s*/i, '')
      .trim();
    const summary =
      cleanedSummary.length > 2
        ? cleanedSummary.charAt(0).toUpperCase() + cleanedSummary.slice(1)
        : text;
    const targetDate = getRelativeDateIso(lower);
    const hm = extractHourMinute(lower);
    const allDay = !hm;
    const start = new Date(`${targetDate}T${hm || '09:00'}:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    return {
      replyText: `Preparei o compromisso "${summary}" para ${targetDate}${hm ? ` às ${hm}` : ' (dia todo)'}. Confirme abaixo ou edite antes de salvar.`,
      actionPayload: {
        type: 'event',
        event: {
          summary,
          allDay,
          date: targetDate,
          startDateTime: start.toISOString(),
          endDateTime: end.toISOString(),
        },
      },
    };
  }

  // 4. Tarefas pendentes
  if (/\b(?:tarefas?|compromissos?|fazer|pendentes?)\b/i.test(lower) && !/\b(?:criar|adicionar|nova)\b/i.test(lower)) {
    const pending = contextData.tasks.filter((t) => !t.completed);
    if (pending.length === 0) {
      return {
        replyText: 'Você não tem nenhuma tarefa pendente no momento. Sua agenda está em dia!',
      };
    }
    const sample = pending
      .slice(0, 3)
      .map((t) => `• ${t.title}${t.dueDate ? ` (${t.dueDate})` : ''}`)
      .join('\n');
    return {
      replyText: `Você tem ${pending.length} tarefa(s) pendente(s). As próximas são:\n${sample}\nDeseja criar uma nova tarefa?`,
    };
  }

  // 5. Tentativa de Criar Tarefa via linguagem natural
  if (
    /\b(?:criar\s*tarefa|adicionar\s*tarefa|nova\s*tarefa|lembrar\s*de|anotar\s*tarefa|tarefa)\b/i.test(lower) ||
    /^(?:preciso|quero)\s+(?:fazer|comprar|pagar|enviar)\b/i.test(lower)
  ) {
    const cleanedTitle = text
      .replace(
        /^(?:criar\s*tarefa|adicionar\s*tarefa|nova\s*tarefa|lembrar\s*de|anotar\s*tarefa|tarefa|preciso|quero)\s*/i,
        ''
      )
      .trim();

    const taskTitle = cleanedTitle.length > 2 ? cleanedTitle : text;
    const targetDate = getRelativeDateIso(lower);
    const dueTime = extractHourMinute(lower);
    const taskPayload: Omit<TaskItem, 'id'> = {
      title: taskTitle.charAt(0).toUpperCase() + taskTitle.slice(1),
      dueDate: targetDate,
      ...(dueTime ? { dueTime } : {}),
      priority: 'medium',
      category: 'pessoal',
      completed: false,
      subtasks: [],
    };

    return {
      replyText: `Entendi que você deseja criar a tarefa: "${taskPayload.title}". Confirme abaixo para adicioná-la à sua Agenda:`,
      actionPayload: {
        type: 'task',
        task: taskPayload,
      },
    };
  }

  // 6. Tentativa de Transação / Gasto / Receita via linguagem natural
  const amount = extractBRLAmount(text);
  if (amount !== null && amount > 0) {
    const parsed = parseBankNotificationText({
      rawText: text,
      allowAmbiguous: true,
    });

    const isIncome = /\b(?:recebi|ganhei|sal[aá]rio|estorno|dep[oó]sito|pix\s*recebido)\b/i.test(lower);
    const txType: TransactionType = isIncome ? 'receita' : 'despesa';
    const txCategory: FinanceCategory = parsed?.category || 'outros';
    const txTitle =
      parsed && parsed.title !== 'Banco / Cartão • Transferência (Saída)'
        ? parsed.title
        : text.replace(/(?:R\$|RS|BRL)?\s*\d+[.,]\d{2}/gi, '').trim() || 'Lançamento via Assistente';

    const txPayload: Omit<Transaction, 'id'> = {
      type: txType,
      title: txTitle.charAt(0).toUpperCase() + txTitle.slice(1),
      amount,
      category: txCategory,
      date: getRelativeDateIso(lower),
      paymentMethod: /\bpix\b/i.test(lower)
        ? 'pix'
        : /\bcart[aã]o\b/i.test(lower)
        ? 'cartao_credito'
        : 'dinheiro',
      notes: 'Criado pelo Assistente IA',
      recurring: false,
    };

    const typeLabel = txType === 'receita' ? 'Receita' : 'Despesa';
    const fmtAmount = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
      amount
    );

    return {
      replyText: `Identifiquei um registro de ${typeLabel} de ${fmtAmount} (${txPayload.title}). Deseja confirmar e lançar em Finanças?`,
      actionPayload: {
        type: 'transaction',
        transaction: txPayload,
      },
    };
  }

  // 7. Saudação ou Ajuda Geral
  if (/\b(?:ol[aá]|oi|tudo\s*bem|bom\s*dia|boa\s*tarde|boa\s*noite|ajuda|help)\b/i.test(lower)) {
    return {
      replyText: `Olá! Sou seu assistente inteligente. Posso ajudar você a:\n\n• Registrar despesas ou receitas (ex.: "Gastei R$ 45 no almoço")\n• Agendar eventos e reuniões (ex.: "Marcar dentista amanhã às 15h")\n• Criar tarefas na agenda (ex.: "Lembrar de pagar a internet")\n• Consultar seus gastos e saldo do mês\n\nComo posso ajudar hoje?`,
    };
  }

  return {
    replyText: `Compreendi sua mensagem, mas para registrar um gasto tente informar o valor (ex.: "Gastei R$ 30 em Uber"), para evento diga "Marcar reunião às 14h" ou para tarefa diga "Lembrar de...".`,
  };
}
