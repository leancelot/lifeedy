import React from 'react';
import {
  Cake,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Check,
  Edit3,
  Image as ImageIcon,
  ListChecks,
  MapPin,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { CalendarEventCategory, DraftNote, LocalCalendarEvent, TaskItem } from '../../types';
import { getDraftColorMeta } from '../../utils/draftConversionUtils';

export const CATEGORY_LABELS: Record<string, string> = {
  trabalho: 'Trabalho',
  pessoal: 'Pessoal',
  saude: 'Saúde',
  estudos: 'Estudos',
  financas: 'Finanças',
  outros: 'Outros',
};

export const PRIORITY_LABELS: Record<TaskItem['priority'], string> = {
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
};

export const renderAgendaCategoryIcon = (category?: CalendarEventCategory) => {
  if (category === 'birthday') {
    return <Cake className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />;
  }
  if (category === 'holiday' || category === 'commemorative') {
    return <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />;
  }
  return <Calendar className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F]" />;
};

interface AgendaFocusBarProps {
  focusTask: TaskItem;
  timerSeconds: number;
  isTimerRunning: boolean;
  onToggleRunning: () => void;
  onReset: () => void;
  onClose: () => void;
}

const formatTimer = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const AgendaFocusBar: React.FC<AgendaFocusBarProps> = ({
  focusTask,
  timerSeconds,
  isTimerRunning,
  onToggleRunning,
  onReset,
  onClose,
}) => (
  <div className="bg-[#FDF1EB] dark:bg-[#241A16] border border-[#E5CBBF] dark:border-[#4A3229] rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      <div className="px-3 py-2 rounded-xl bg-[#A9442E] dark:bg-[#E07A5F] text-white dark:text-[#13100E] font-mono tabular-nums font-bold text-sm shrink-0">
        {formatTimer(timerSeconds)}
      </div>
      <div className="min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A9442E] dark:text-[#E07A5F] block">
          Modo Foco
        </span>
        <p className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
          {focusTask.title}
        </p>
      </div>
    </div>

    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={onToggleRunning}
        className="pressable min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
      >
        {isTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        <span>{isTimerRunning ? 'Pausar' : 'Iniciar'}</span>
      </button>
      <button
        type="button"
        onClick={onReset}
        aria-label="Reiniciar cronômetro"
        className="pressable min-h-[40px] min-w-[40px] p-1.5 rounded-xl bg-[#FFFFFF] dark:bg-[#191513] text-[#5C534E] dark:text-[#AFA69F] border border-[#E5DEC9] dark:border-[#2C2522] flex items-center justify-center cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar modo foco"
        className="pressable min-h-[40px] min-w-[40px] p-1.5 rounded-xl text-[#847870] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] flex items-center justify-center cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  </div>
);

interface AgendaTaskRowProps {
  task: TaskItem;
  compact?: boolean;
  onToggleCompletion: (id: string) => void;
  onSnoozeTomorrow: (id: string) => void;
  onRescheduleDate: (id: string, nextDate: string) => void;
  onScheduleInCalendar: (task: TaskItem) => void;
  onStartFocus: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onDeleteTask: (id: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
}

export const AgendaTaskRow: React.FC<AgendaTaskRowProps> = ({
  task,
  compact = false,
  onToggleCompletion,
  onSnoozeTomorrow,
  onRescheduleDate,
  onScheduleInCalendar,
  onStartFocus,
  onEditTask,
  onDeleteTask,
  onToggleSubtask,
}) => {
  const completedSubtasks = task.subtasks.filter((st) => st.completed).length;

  return (
    <div
      className={`bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl shadow-[0_1px_2px_rgba(29,24,22,0.04)] ${
        compact ? 'p-3' : 'p-4'
      } transition-opacity ${task.completed ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => onToggleCompletion(task.id)}
          aria-label={task.completed ? 'Desmarcar tarefa' : 'Concluir tarefa'}
          className="pressable -ml-1.5 -mt-1.5 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer shrink-0 hover:bg-[#EFE9DF]/70 dark:hover:bg-[#241E1B]"
        >
          <span
            className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-colors ${
              task.completed
                ? 'bg-[#246A49] dark:bg-[#4AA878] border-[#246A49] dark:border-[#4AA878] text-white dark:text-[#13100E] animate-check-pop'
                : 'border-[#D8CFC0] dark:border-[#3A322D] hover:border-[#A9442E] dark:hover:border-[#E07A5F] text-transparent'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p
              className={`text-sm font-semibold leading-snug ${
                task.completed
                  ? 'line-through text-[#847870] dark:text-[#6D635D]'
                  : 'text-[#1D1816] dark:text-[#F5EFE6]'
              }`}
            >
              {task.title}
            </p>

            {task.dueTime && (
              <span className="text-xs font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F] shrink-0">
                {task.dueTime}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C534E] dark:text-[#AFA69F] mt-1">
            <span>{CATEGORY_LABELS[task.category] || task.category}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                task.priority === 'high'
                  ? 'text-[#B93842] dark:text-[#E06A72] font-medium'
                  : task.priority === 'medium'
                  ? 'text-[#B46914] dark:text-[#E0A148] font-medium'
                  : ''
              }
            >
              Prioridade {PRIORITY_LABELS[task.priority]}
            </span>
            {task.linkedEventId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#246A49] dark:text-[#4AA878] font-medium">
                  Na Agenda
                </span>
              </>
            )}
          </div>

          {task.description && !compact && (
            <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] mt-1.5 leading-relaxed">
              {task.description}
            </p>
          )}

          {task.subtasks.length > 0 && !compact && (
            <div className="mt-3 pt-2.5 border-t border-[#EFE9DF] dark:border-[#241E1B] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#847870] dark:text-[#AFA69F] font-mono tabular-nums">
                <span className="font-sans">Etapas</span>
                <span>
                  {completedSubtasks}/{task.subtasks.length}
                </span>
              </div>
              {task.subtasks.map((st) => (
                <label
                  key={st.id}
                  className="flex items-center gap-2 text-xs text-[#5C534E] dark:text-[#AFA69F] cursor-pointer select-none min-h-[28px]"
                >
                  <input
                    type="checkbox"
                    checked={st.completed}
                    onChange={() => {
                      hapticSelection();
                      onToggleSubtask(task.id, st.id);
                    }}
                    className="w-3.5 h-3.5 rounded-sm accent-[#A9442E] dark:accent-[#E07A5F] focus:ring-0 cursor-pointer"
                  />
                  <span className={st.completed ? 'line-through text-[#847870]' : ''}>
                    {st.title}
                  </span>
                </label>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2.5 pt-2 border-t border-[#EFE9DF] dark:border-[#241E1B] text-xs">
            {!task.completed && (
              <>
                <button
                  type="button"
                  onClick={() => onSnoozeTomorrow(task.id)}
                  title="Adiar tarefa para amanhã"
                  className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#5C534E] dark:text-[#AFA69F] hover:text-[#A9442E] dark:hover:text-[#E07A5F] font-medium cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>+1 dia</span>
                </button>
                <label
                  title="Mover tarefa para outra data"
                  className="pressable relative min-h-[36px] inline-flex items-center gap-1 text-[#5C534E] dark:text-[#AFA69F] hover:text-[#A9442E] dark:hover:text-[#E07A5F] font-medium cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Mover</span>
                  <input
                    type="date"
                    value={task.dueDate}
                    aria-label={`Reagendar ${task.title}`}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      if (!nextDate || nextDate === task.dueDate) return;
                      hapticSuccess();
                      onRescheduleDate(task.id, nextDate);
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
              </>
            )}
            {!task.linkedEventId && (
              <button
                type="button"
                onClick={() => onScheduleInCalendar(task)}
                className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#A9442E] dark:text-[#E07A5F] hover:underline font-medium cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Agendar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                hapticImpactLight();
                onStartFocus(task);
              }}
              className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#5C534E] dark:text-[#AFA69F] hover:text-[#A9442E] dark:hover:text-[#E07A5F] font-medium cursor-pointer"
            >
              <Play className="w-3 h-3" />
              <span>Foco</span>
            </button>
            <button
              type="button"
              onClick={() => onEditTask(task)}
              className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#5C534E] dark:text-[#AFA69F] hover:text-[#A9442E] dark:hover:text-[#E07A5F] font-medium cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              <span>Editar</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteTask(task.id)}
              aria-label="Excluir tarefa"
              className="pressable ml-auto w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#847870] hover:text-[#B93842] dark:hover:text-[#E06A72] hover:bg-[#F7E5E7]/70 dark:hover:bg-[#2B1719] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AgendaEventRowProps {
  event: LocalCalendarEvent;
  todayStr: string;
  compact?: boolean;
  showDateBadge?: boolean;
  getEventDateStr: (ev: LocalCalendarEvent) => string;
  getEventTimeStr: (ev: LocalCalendarEvent) => string;
  onSelectEvent: (ev: LocalCalendarEvent) => void;
  onCreateTaskFromEvent: (ev: LocalCalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
}

export const AgendaEventRow: React.FC<AgendaEventRowProps> = ({
  event,
  todayStr,
  compact = false,
  showDateBadge = false,
  getEventDateStr,
  getEventTimeStr,
  onSelectEvent,
  onCreateTaskFromEvent,
  onDeleteEvent,
}) => {
  const timeStr = getEventTimeStr(event);
  const evDate = getEventDateStr(event);
  const dateBadge =
    showDateBadge && evDate
      ? evDate === todayStr
        ? 'Hoje'
        : new Date(`${evDate}T12:00:00`).toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: 'short',
          })
      : '';
  const categoryLabel =
    event.eventCategory === 'birthday'
      ? 'Aniversário'
      : event.eventCategory === 'holiday'
      ? 'Feriado'
      : event.eventCategory === 'commemorative'
      ? 'Data comemorativa'
      : event.calendarSummary || 'Agenda Local';

  return (
    <div
      onClick={() => onSelectEvent(event)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectEvent(event);
        }
      }}
      className={`bg-[#FDF6EE] dark:bg-[#221A16] hover:bg-[#F8EBDD] dark:hover:bg-[#2A201B] border border-[#E5CBBF] dark:border-[#3D2C24] rounded-2xl shadow-[0_1px_2px_rgba(29,24,22,0.04)] ${
        compact ? 'p-3' : 'p-4'
      } flex items-start justify-between gap-3 cursor-pointer transition-colors`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            event.eventCategory === 'holiday' || event.eventCategory === 'commemorative'
              ? 'bg-[#F8ECD9] dark:bg-[#332613]'
              : 'bg-[#F4E6DF] dark:bg-[#2E201B]'
          }`}
        >
          {renderAgendaCategoryIcon(event.eventCategory)}
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] leading-snug">
            {event.summary || 'Compromisso'}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C534E] dark:text-[#AFA69F] mt-1">
            <span className="font-mono tabular-nums text-[#A9442E] dark:text-[#E07A5F] font-medium">
              {dateBadge ? `${dateBadge} · ${timeStr}` : timeStr}
            </span>
            <span aria-hidden="true">·</span>
            <span>{categoryLabel}</span>
            {event.location && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                  <MapPin className="w-3 h-3 shrink-0" />
                  {event.location}
                </span>
              </>
            )}
          </div>

          {event.description && !compact && (
            <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] mt-1.5 leading-relaxed">
              {event.description}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCreateTaskFromEvent(event);
          }}
          title="Criar tarefa para este evento"
          className="pressable h-9 px-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] text-[#A9442E] dark:text-[#E07A5F] hover:bg-[#F4E6DF] dark:hover:bg-[#2E201B] text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          + Tarefa
        </button>
        {event.editable !== false && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteEvent(event.id);
            }}
            aria-label="Excluir compromisso"
            title="Excluir"
            className="pressable w-9 h-9 rounded-lg flex items-center justify-center text-[#847870] hover:text-[#B93842] dark:hover:text-[#E06A72] hover:bg-[#F7E5E7]/70 dark:hover:bg-[#2B1719] transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

interface AgendaDraftRowProps {
  draft: DraftNote;
  compact?: boolean;
  onSelectDraft: (draft: DraftNote) => void;
}

export const AgendaDraftRow: React.FC<AgendaDraftRowProps> = ({
  draft,
  compact = false,
  onSelectDraft,
}) => {
  const items = draft.checklistItems || [];
  const doneCount = items.filter((item) => item.completed).length;
  const images = draft.images || [];
  const audios = draft.audios || [];
  const colorMeta = getDraftColorMeta(draft.color, draft.isPinned);

  const renderIcon = () => {
    if (audios.length > 0) {
      return <Mic className={`w-4 h-4 ${colorMeta.accentTextClass}`} />;
    }
    if (images.length > 0) {
      return <ImageIcon className={`w-4 h-4 ${colorMeta.accentTextClass}`} />;
    }
    if (items.length > 0) {
      return <ListChecks className={`w-4 h-4 ${colorMeta.accentTextClass}`} />;
    }
    return <StickyNote className={`w-4 h-4 ${colorMeta.accentTextClass}`} />;
  };

  return (
    <div
      onClick={() => onSelectDraft(draft)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectDraft(draft);
        }
      }}
      className={`${colorMeta.agendaRowClass} border rounded-2xl shadow-[0_1px_2px_rgba(29,24,22,0.04)] ${
        compact ? 'p-3' : 'p-4'
      } flex items-start justify-between gap-3 cursor-pointer transition-colors`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`mt-0.5 w-9 h-9 rounded-xl ${colorMeta.iconBoxClass} flex items-center justify-center shrink-0`}
        >
          {renderIcon()}
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1D1816] dark:text-[#F5EFE6] leading-snug">
            {draft.title || 'Rascunho'}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C534E] dark:text-[#AFA69F] mt-1">
            <span className={`font-semibold ${colorMeta.accentTextClass}`}>Rascunho</span>
            {items.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {doneCount}/{items.length} itens
                </span>
              </>
            )}
            {images.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{images.length} foto(s)</span>
              </>
            )}
            {audios.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{audios.length} áudio(s)</span>
              </>
            )}
          </div>

          {!compact && draft.content && draft.content !== draft.title && (
            <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] mt-1.5 leading-relaxed line-clamp-2">
              {draft.content}
            </p>
          )}
        </div>
      </div>

      <span className="text-[11px] font-semibold text-[#5C534E] dark:text-[#AFA69F] self-center shrink-0">
        Abrir
      </span>
    </div>
  );
};
