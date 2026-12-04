import { Capacitor } from '@capacitor/core';
import { getConfiguredAppServerUrl } from '../utils/appServerUrl';
import { formatLocalDateIso } from '../utils/dateUtils';
import { LocalCalendarEvent, TaskItem, Transaction } from '../types';
import {
  analyzeUserAssistantMessage,
  AssistantActionPayload,
} from './localAiAssistantEngine';

export interface AssistantQueryContext {
  transactions: Transaction[];
  tasks: TaskItem[];
  calendarEvents?: LocalCalendarEvent[];
  customCategoryNames?: string[];
}

export interface AssistantQueryResponse {
  replyText: string;
  actionPayload?: AssistantActionPayload;
  source: 'ai' | 'offline';
}

const ASSISTANT_TIMEOUT_MS = 16000;

function sanitizeDateIso(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeTimeHm(raw: unknown): string | undefined {
  if (typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.trim())) {
    return raw.trim();
  }
  return undefined;
}

function addOneHourToIso(dateStr: string, startHm: string): { startIso: string; endIso: string } {
  const start = new Date(`${dateStr}T${startHm}:00`);
  if (Number.isNaN(start.getTime())) {
    const fallbackStart = new Date(`${dateStr}T09:00:00`);
    const fallbackEnd = new Date(fallbackStart.getTime() + 60 * 60 * 1000);
    return {
      startIso: fallbackStart.toISOString(),
      endIso: fallbackEnd.toISOString(),
    };
  }
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

function buildCompactFinancialSummary(transactions: Transaction[]): string {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();

  const monthly = transactions.filter((tx) => {
    const d = new Date(`${tx.date}T00:00:00`);
    return !Number.isNaN(d.getTime()) && d.getMonth() === month && d.getFullYear() === year && !tx.ignoreInBalance;
  });

  const income = monthly.filter((t) => t.type === 'receita').reduce((s, t) => s + t.amount, 0);
  const expense = monthly.filter((t) => t.type === 'despesa').reduce((s, t) => s + t.amount, 0);
  const byCategory: Record<string, number> = {};
  monthly
    .filter((t) => t.type === 'despesa')
    .forEach((t) => {
      byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
    });

  const topCategories = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([cat, total]) => `${cat}: R$ ${total.toFixed(2)}`)
    .join(', ');

  return `Receitas mês: R$ ${income.toFixed(2)}; Despesas mês: R$ ${expense.toFixed(2)}; Saldo mês: R$ ${(
    income - expense
  ).toFixed(2)}${topCategories ? `; Top categorias: ${topCategories}` : ''}`;
}

export async function askAssistantWithGemini(
  inputMessage: string,
  context: AssistantQueryContext
): Promise<AssistantQueryResponse> {
  const trimmed = inputMessage.trim();
  const todayIso = formatLocalDateIso();

  const offlineFallback = (): AssistantQueryResponse => {
    const res = analyzeUserAssistantMessage(trimmed, {
      transactions: context.transactions,
      tasks: context.tasks,
    });
    return { ...res, source: 'offline' };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return offlineFallback();
  }

  const configuredBaseUrl = getConfiguredAppServerUrl();
  if (Capacitor.isNativePlatform() && !configuredBaseUrl) {
    return offlineFallback();
  }

  const endpoint = `${configuredBaseUrl}/api/gemini/assistant`;
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), ASSISTANT_TIMEOUT_MS);

  try {
    const pendingTasks = context.tasks
      .filter((t) => !t.completed)
      .slice(0, 6)
      .map((t) => `${t.title} (${t.dueDate}${t.dueTime ? ` ${t.dueTime}` : ''})`);

    const upcomingEvents = (context.calendarEvents || [])
      .filter((ev) => {
        const d = ev.start?.date?.slice(0, 10) || ev.start?.dateTime?.slice(0, 10) || '';
        return d >= todayIso;
      })
      .slice(0, 6)
      .map((ev) => `${ev.summary} (${ev.start?.date?.slice(0, 10) || ev.start?.dateTime?.slice(0, 10)})`);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message: trimmed,
        todayIso,
        financialSummary: buildCompactFinancialSummary(context.transactions),
        agendaSummary: {
          pendingTasksCount: context.tasks.filter((t) => !t.completed).length,
          nextTasks: pendingTasks,
          nextEvents: upcomingEvents,
        },
        customCategoryNames: context.customCategoryNames || [],
      }),
    });

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!response.ok) {
      if (response.status === 404 || response.status === 502 || response.status === 504) {
        return offlineFallback();
      }
      let serverMsg = 'Não foi possível consultar o assistente agora.';
      if (contentType.includes('application/json')) {
        const errBody = await response.json().catch(() => null);
        if (errBody && typeof errBody.error === 'string' && errBody.error.trim()) {
          serverMsg = errBody.error.trim();
        }
      }
      throw new Error(serverMsg);
    }

    if (!contentType.includes('application/json')) {
      return offlineFallback();
    }

    const data = (await response.json()) as Record<string, unknown>;
    const replyText =
      typeof data.replyText === 'string' && data.replyText.trim()
        ? data.replyText.trim()
        : 'Solicitação analisada.';

    if (data.intent === 'task' && data.task && typeof data.task === 'object') {
      const t = data.task as Record<string, unknown>;
      const title = typeof t.title === 'string' && t.title.trim() ? t.title.trim() : trimmed;
      const priority = t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium';
      const category =
        t.category === 'trabalho' ||
        t.category === 'pessoal' ||
        t.category === 'saude' ||
        t.category === 'estudos' ||
        t.category === 'financas'
          ? t.category
          : 'pessoal';
      return {
        replyText,
        source: 'ai',
        actionPayload: {
          type: 'task',
          task: {
            title,
            description: typeof t.description === 'string' ? t.description.trim() || undefined : undefined,
            dueDate: sanitizeDateIso(t.dueDate, todayIso),
            dueTime: sanitizeTimeHm(t.dueTime),
            priority,
            category,
            completed: false,
            subtasks: [],
          },
        },
      };
    }

    if (data.intent === 'event' && data.event && typeof data.event === 'object') {
      const ev = data.event as Record<string, unknown>;
      const summary =
        typeof ev.summary === 'string' && ev.summary.trim() ? ev.summary.trim() : trimmed;
      const dateStr = sanitizeDateIso(ev.date, todayIso);
      const startTime = sanitizeTimeHm(ev.startTime);
      const endTime = sanitizeTimeHm(ev.endTime);
      const allDay = ev.allDay === true || !startTime;

      let startDateTime = '';
      let endDateTime = '';
      if (!allDay && startTime) {
        if (endTime) {
          const s = new Date(`${dateStr}T${startTime}:00`);
          const e = new Date(`${dateStr}T${endTime}:00`);
          startDateTime = !Number.isNaN(s.getTime()) ? s.toISOString() : addOneHourToIso(dateStr, startTime).startIso;
          endDateTime =
            !Number.isNaN(e.getTime()) && e > s
              ? e.toISOString()
              : addOneHourToIso(dateStr, startTime).endIso;
        } else {
          const range = addOneHourToIso(dateStr, startTime);
          startDateTime = range.startIso;
          endDateTime = range.endIso;
        }
      } else {
        startDateTime = `${dateStr}T09:00:00`;
        endDateTime = `${dateStr}T10:00:00`;
      }

      return {
        replyText,
        source: 'ai',
        actionPayload: {
          type: 'event',
          event: {
            summary,
            description:
              typeof ev.description === 'string' ? ev.description.trim() || undefined : undefined,
            location:
              typeof ev.location === 'string' ? ev.location.trim() || undefined : undefined,
            allDay,
            date: dateStr,
            startDateTime,
            endDateTime,
          },
        },
      };
    }

    if (data.intent === 'transaction' && data.transaction && typeof data.transaction === 'object') {
      const tx = data.transaction as Record<string, unknown>;
      const amount = Number(tx.amount);
      if (Number.isFinite(amount) && amount > 0) {
        const paymentMethod =
          tx.paymentMethod === 'pix' ||
          tx.paymentMethod === 'cartao_credito' ||
          tx.paymentMethod === 'cartao_debito' ||
          tx.paymentMethod === 'dinheiro' ||
          tx.paymentMethod === 'transferencia'
            ? tx.paymentMethod
            : 'pix';
        return {
          replyText,
          source: 'ai',
          actionPayload: {
            type: 'transaction',
            transaction: {
              type: tx.type === 'receita' ? 'receita' : 'despesa',
              title:
                typeof tx.title === 'string' && tx.title.trim()
                  ? tx.title.trim()
                  : 'Lançamento via IA',
              amount: Math.round(amount * 100) / 100,
              category:
                typeof tx.category === 'string' && tx.category.trim()
                  ? tx.category.trim()
                  : 'outros',
              date: sanitizeDateIso(tx.date, todayIso),
              paymentMethod,
              notes:
                typeof tx.notes === 'string' && tx.notes.trim()
                  ? tx.notes.trim()
                  : 'Criado pelo Assistente IA',
              recurring: false,
            },
          },
        };
      }
    }

    return {
      replyText,
      source: 'ai',
    };
  } catch (err) {
    if (err instanceof TypeError || (err instanceof Error && err.name === 'AbortError')) {
      return offlineFallback();
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}
