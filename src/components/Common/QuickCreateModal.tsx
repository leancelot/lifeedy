import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  CheckSquare,
  CircleDollarSign,
  Lock,
  Plus,
  QrCode,
  StickyNote,
  X,
} from 'lucide-react';
import { useFinance, usePlanner } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  FinanceCategory,
  TaskItem,
  Transaction,
  TransactionType,
} from '../../types';
import { formatLocalDateIso } from '../../utils/dateUtils';

export type QuickCreateTab = 'task' | 'event' | 'transaction' | 'draft';

interface QuickCreateModalProps {
  isOpen: boolean;
  initialTab?: QuickCreateTab;
  isFinanceLocked?: boolean;
  onClose: () => void;
  onUnlockFinance?: () => void;
  onOpenQrScanner?: () => void;
  onCreated?: (message: string, targetTab?: 'dashboard' | 'agenda' | 'financas') => void;
}

const TABS: Array<{
  id: QuickCreateTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'task', label: 'Tarefa', Icon: CheckSquare },
  { id: 'event', label: 'Evento', Icon: CalendarPlus },
  { id: 'transaction', label: 'Transação', Icon: CircleDollarSign },
  { id: 'draft', label: 'Rascunho', Icon: StickyNote },
];

export const QuickCreateModal: React.FC<QuickCreateModalProps> = ({
  isOpen,
  initialTab = 'task',
  isFinanceLocked = false,
  onClose,
  onUnlockFinance,
  onOpenQrScanner,
  onCreated,
}) => {
  const { addTask, addLocalEvent, addDraftNote } = usePlanner();
  const { addTransaction } = useFinance();

  const [activeTab, setActiveTab] = useState<QuickCreateTab>(initialTab);

  // Task fields
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskDate, setTaskDate] = useState(() => formatLocalDateIso());
  const [taskTime, setTaskTime] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskItem['priority']>('medium');
  const [taskCategory, setTaskCategory] = useState<TaskItem['category']>('pessoal');

  // Event fields
  const [eventSummary, setEventSummary] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventAllDay, setEventAllDay] = useState(false);
  const [eventDate, setEventDate] = useState(() => formatLocalDateIso());
  const [eventStartTime, setEventStartTime] = useState('09:00');
  const [eventEndTime, setEventEndTime] = useState('10:00');

  // Transaction fields
  const [txType, setTxType] = useState<TransactionType>('despesa');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState<FinanceCategory>('alimentacao');
  const [txDate, setTxDate] = useState(() => formatLocalDateIso());
  const [txPaymentMethod, setTxPaymentMethod] = useState<Transaction['paymentMethod']>('pix');
  const [txNotes, setTxNotes] = useState('');
  const [txRecurring, setTxRecurring] = useState(false);
  const [txIgnoreInBalance, setTxIgnoreInBalance] = useState(false);

  // Draft fields
  const [draftMode, setDraftMode] = useState<'text' | 'list'>('text');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftItems, setDraftItems] = useState<string[]>([]);
  const [draftItemInput, setDraftItemInput] = useState('');
  const [draftPinned, setDraftPinned] = useState(true);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    if (!isOpen) return;
    const today = formatLocalDateIso();
    setActiveTab(initialTab);
    setTaskTitle('');
    setTaskDescription('');
    setTaskDate(today);
    setTaskTime('');
    setTaskPriority('medium');
    setTaskCategory('pessoal');

    setEventSummary('');
    setEventDescription('');
    setEventLocation('');
    setEventAllDay(false);
    setEventDate(today);
    setEventStartTime('09:00');
    setEventEndTime('10:00');

    setTxType('despesa');
    setTxTitle('');
    setTxAmount('');
    setTxCategory('alimentacao');
    setTxDate(today);
    setTxPaymentMethod('pix');
    setTxNotes('');
    setTxRecurring(false);
    setTxIgnoreInBalance(false);

    setDraftMode('text');
    setDraftTitle('');
    setDraftContent('');
    setDraftItems([]);
    setDraftItemInput('');
    setDraftPinned(true);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskDate) return;
    hapticSuccess();
    addTask({
      title: taskTitle.trim(),
      description: taskDescription.trim() || undefined,
      dueDate: taskDate,
      dueTime: taskTime || undefined,
      priority: taskPriority,
      category: taskCategory,
      completed: false,
      subtasks: [],
    });
    onCreated?.('Tarefa adicionada à Agenda.', 'agenda');
    onClose();
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventSummary.trim() || !eventDate) return;
    hapticSuccess();
    if (eventAllDay) {
      addLocalEvent({
        summary: eventSummary.trim(),
        description: eventDescription.trim() || undefined,
        location: eventLocation.trim() || undefined,
        allDay: true,
        date: eventDate,
        startDateTime: `${eventDate}T00:00:00Z`,
        endDateTime: `${eventDate}T23:59:59Z`,
      });
    } else {
      const startDate = new Date(`${eventDate}T${eventStartTime || '09:00'}:00`);
      let endDate = new Date(`${eventDate}T${eventEndTime || '10:00'}:00`);
      if (endDate <= startDate) {
        endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
      }
      addLocalEvent({
        summary: eventSummary.trim(),
        description: eventDescription.trim() || undefined,
        location: eventLocation.trim() || undefined,
        startDateTime: startDate.toISOString(),
        endDateTime: endDate.toISOString(),
      });
    }
    onCreated?.('Compromisso salvo na Agenda.', 'agenda');
    onClose();
  };

  const handleSubmitTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(txAmount.replace(',', '.'));
    if (!txTitle.trim() || isNaN(parsedAmount) || parsedAmount <= 0) return;
    hapticSuccess();
    addTransaction({
      type: txType,
      title: txTitle.trim(),
      amount: parsedAmount,
      category: txCategory,
      date: txDate || formatLocalDateIso(),
      paymentMethod: txPaymentMethod,
      notes: txNotes.trim() || undefined,
      recurring: txRecurring || undefined,
      ignoreInBalance: txIgnoreInBalance || undefined,
    });
    onCreated?.(
      txIgnoreInBalance
        ? 'Nota registrada em Lançamentos (sem alterar o saldo).'
        : txType === 'receita'
          ? 'Receita registrada em Finanças.'
          : 'Despesa registrada em Finanças.',
      'financas'
    );
    onClose();
  };

  const handleSubmitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftMode === 'list') {
      const extra = draftItemInput.trim();
      const allLines = extra ? [...draftItems, extra] : draftItems;
      if (allLines.length === 0) return;
      hapticSuccess();
      addDraftNote({
        title: draftTitle.trim() || allLines[0].slice(0, 44) || 'Lista rápida',
        content: '',
        kind: 'list',
        checklistItems: allLines.map((text, idx) => ({
          id: `chk-${Date.now()}-${idx}`,
          text,
          completed: false,
        })),
        isPinned: draftPinned,
      });
      onCreated?.('Lista salva nos Rascunhos.', 'dashboard');
      onClose();
      return;
    }

    if (!draftTitle.trim() && !draftContent.trim()) return;
    hapticSuccess();
    const cleanContent = draftContent.trim();
    const cleanTitle = draftTitle.trim();
    addDraftNote({
      title: cleanTitle || cleanContent.split('\n')[0].slice(0, 44) || 'Rascunho',
      content: cleanContent || cleanTitle,
      kind: 'text',
      isPinned: draftPinned,
    });
    onCreated?.('Rascunho salvo no Início.', 'dashboard');
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticSelection();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Criação Rápida"
        className="w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-zinc-900 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 keyboard-modal-sheet flex flex-col overflow-hidden animate-bottom-sheet"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3 shrink-0" />

        <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Criar Rápido
          </h3>
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onClose();
            }}
            aria-label="Fechar"
            className="pressable w-10 h-10 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Unified Tab Bar */}
        <div
          role="tablist"
          aria-label="Tipo de criação"
          className="grid grid-cols-4 gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-1 rounded-xl mt-3.5 shrink-0"
        >
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  hapticSelection();
                  setActiveTab(id);
                }}
                className={`pressable min-h-[38px] px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto pt-4 pr-0.5">
          {activeTab === 'task' && (
            <form onSubmit={handleSubmitTask} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Título da tarefa *
                </label>
                <input
                  type="text"
                  required
                  placeholder="O que precisa ser feito?"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="lifeedy-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className="lifeedy-field font-mono tabular-nums text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Horário (opcional)
                  </label>
                  <input
                    type="time"
                    value={taskTime}
                    onChange={(e) => setTaskTime(e.target.value)}
                    className="lifeedy-field font-mono tabular-nums text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Prioridade
                  </label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as TaskItem['priority'])}
                    className="lifeedy-field"
                  >
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value as TaskItem['category'])}
                    className="lifeedy-field"
                  >
                    <option value="pessoal">Pessoal</option>
                    <option value="trabalho">Trabalho</option>
                    <option value="saude">Saúde</option>
                    <option value="estudos">Estudos</option>
                    <option value="financas">Finanças</option>
                    <option value="outros">Outros</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Anotações (opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Detalhes ou lembretes"
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  className="lifeedy-field min-h-[68px] resize-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                >
                  Salvar Tarefa
                </button>
              </div>
            </form>
          )}

          {activeTab === 'event' && (
            <form onSubmit={handleSubmitEvent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Título do compromisso *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Consulta médica, Reunião..."
                  value={eventSummary}
                  onChange={(e) => setEventSummary(e.target.value)}
                  className="lifeedy-field"
                />
              </div>

              <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eventAllDay}
                  onChange={(e) => setEventAllDay(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                />
                <span>Evento de dia inteiro</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={eventAllDay ? 'sm:col-span-3' : 'sm:col-span-1'}>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="lifeedy-field font-mono tabular-nums text-xs"
                  />
                </div>
                {!eventAllDay && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        Início *
                      </label>
                      <input
                        type="time"
                        required
                        value={eventStartTime}
                        onChange={(e) => setEventStartTime(e.target.value)}
                        className="lifeedy-field font-mono tabular-nums text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        Fim *
                      </label>
                      <input
                        type="time"
                        required
                        value={eventEndTime}
                        onChange={(e) => setEventEndTime(e.target.value)}
                        className="lifeedy-field font-mono tabular-nums text-xs"
                      />
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Local ou link (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Endereço ou chamada de vídeo"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  className="lifeedy-field"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Descrição (opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Detalhes do compromisso"
                  value={eventDescription}
                  onChange={(e) => setEventDescription(e.target.value)}
                  className="lifeedy-field min-h-[64px] resize-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                >
                  Salvar Evento
                </button>
              </div>
            </form>
          )}

          {activeTab === 'transaction' &&
            (isFinanceLocked ? (
              <div className="py-6 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Finanças protegidas por biometria
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                    Desbloqueie suas finanças para registrar novos lançamentos.
                  </p>
                </div>
                {onUnlockFinance && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onClose();
                      onUnlockFinance();
                    }}
                    className="pressable min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Desbloquear em Finanças
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmitTransaction} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setTxType('despesa');
                    }}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      txType === 'despesa'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Despesa (Saída)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setTxType('receita');
                    }}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      txType === 'receita'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Receita (Entrada)
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Descrição *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Mercado, Aluguel, Freelance..."
                    value={txTitle}
                    onChange={(e) => setTxTitle(e.target.value)}
                    className="lifeedy-field"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Valor (R$) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0,00"
                      value={txAmount}
                      onChange={(e) => setTxAmount(e.target.value)}
                      className="lifeedy-field font-mono tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Data
                    </label>
                    <input
                      type="date"
                      required
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="lifeedy-field font-mono tabular-nums text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Categoria
                    </label>
                    <select
                      value={txCategory}
                      onChange={(e) => setTxCategory(e.target.value as FinanceCategory)}
                      className="lifeedy-field"
                    >
                      <option value="alimentacao">Alimentação</option>
                      <option value="moradia">Moradia & Contas</option>
                      <option value="transporte">Transporte</option>
                      <option value="saude">Saúde</option>
                      <option value="educacao">Educação</option>
                      <option value="lazer">Lazer</option>
                      <option value="salario">Salário</option>
                      <option value="freelance">Freelance</option>
                      <option value="investimentos">Investimentos</option>
                      <option value="outros">Outros</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Pagamento
                    </label>
                    <select
                      value={txPaymentMethod}
                      onChange={(e) =>
                        setTxPaymentMethod(e.target.value as Transaction['paymentMethod'])
                      }
                      className="lifeedy-field"
                    >
                      <option value="pix">Pix</option>
                      <option value="cartao_credito">Cartão de Crédito</option>
                      <option value="cartao_debito">Cartão de Débito</option>
                      <option value="dinheiro">Dinheiro</option>
                      <option value="transferencia">Transferência</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={txRecurring}
                    onChange={(e) => setTxRecurring(e.target.checked)}
                    className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                  />
                  <span>Lembrar todo mês no Resumo</span>
                </label>

                <label className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-3 flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={txIgnoreInBalance}
                    onChange={(e) => setTxIgnoreInBalance(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded accent-amber-600 cursor-pointer shrink-0"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Apenas guardar nota (não alterar o saldo do mês)
                    </span>
                    <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Salva em Lançamentos para controle, sem descontar do dinheiro atual.
                    </span>
                  </span>
                </label>

                <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800">
                  {onOpenQrScanner ? (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        onClose();
                        onOpenQrScanner();
                      }}
                      className="pressable min-h-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Ler QR Nota</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                    >
                      Salvar Transação
                    </button>
                  </div>
                </div>
              </form>
            ))}

          {activeTab === 'draft' && (
            <form onSubmit={handleSubmitDraft} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setDraftMode('text');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    draftMode === 'text'
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Nota de texto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setDraftMode('list');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    draftMode === 'list'
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Lista rápida
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Título (opcional)
                </label>
                <input
                  type="text"
                  placeholder={draftMode === 'list' ? 'Ex: Compras do mercado' : 'Título do rascunho'}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="lifeedy-field"
                />
              </div>

              {draftMode === 'text' ? (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Conteúdo *
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Anote uma ideia, lembrete ou texto rápido..."
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    className="lifeedy-field min-h-[88px] resize-none"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Itens da lista
                  </label>
                  {draftItems.length > 0 && (
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {draftItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-700 dark:text-zinc-200"
                        >
                          <span className="truncate">{item}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remover item"
                            className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftItemInput}
                      onChange={(e) => setDraftItemInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && draftItemInput.trim()) {
                          e.preventDefault();
                          setDraftItems((prev) => [...prev, draftItemInput.trim()]);
                          setDraftItemInput('');
                        }
                      }}
                      placeholder="Item (Enter para adicionar)"
                      className="lifeedy-field flex-1 min-w-0 min-h-0 h-10 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!draftItemInput.trim()) return;
                        setDraftItems((prev) => [...prev, draftItemInput.trim()]);
                        setDraftItemInput('');
                      }}
                      aria-label="Adicionar item"
                      className="pressable w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 min-h-[32px] text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftPinned}
                  onChange={(e) => setDraftPinned(e.target.checked)}
                  className="w-4 h-4 rounded accent-amber-600 cursor-pointer"
                />
                <span>Fixar no topo dos Rascunhos</span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="pressable min-h-[44px] px-4 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    draftMode === 'list'
                      ? draftItems.length === 0 && !draftItemInput.trim()
                      : !draftTitle.trim() && !draftContent.trim()
                  }
                  className="pressable min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
                >
                  Salvar Rascunho
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
