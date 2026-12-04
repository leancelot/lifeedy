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
import {
  CalendarEventCategory,
  DraftImageAttachment,
  DraftNote,
  LocalCalendarEvent,
  TaskItem,
} from '../../types';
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
    return <Cake className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
  }
  if (category === 'holiday' || category === 'commemorative') {
    return <Sparkles className="w-4 h-4 text-[#B46914] dark:text-[#E0A148]" />;
  }
  return <Calendar className="w-4 h-4 text-[#1A1B1E] dark:text-[#E2E4E9]" />;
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
  <div className="bg-[#FAF2E4] dark:bg-[#231D16] border border-[#EADBC3] dark:border-[#3D3225] rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      <div className="px-3.5 py-2 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] font-mono tabular-nums font-bold text-sm shrink-0">
        {formatTimer(timerSeconds)}
      </div>
      <div className="min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A5A19] dark:text-[#E0A148] block">
          Modo Foco
        </span>
        <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
          {focusTask.title}
        </p>
      </div>
    </div>

    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={onToggleRunning}
        className="pressable min-h-[40px] px-4 py-1.5 rounded-full bg-[#1A1B1E] hover:bg-[#2D2F34] dark:bg-[#F4F5F7] dark:text-[#111215] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
      >
        {isTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        <span>{isTimerRunning ? 'Pausar' : 'Iniciar'}</span>
      </button>
      <button
        type="button"
        onClick={onReset}
        aria-label="Reiniciar cronômetro"
        className="pressable min-h-[40px] min-w-[40px] p-1.5 rounded-full bg-white dark:bg-[#1A1C21] text-[#5F6368] dark:text-[#9CA3AF] border border-[#E5E7EB] dark:border-[#2A2D35] flex items-center justify-center cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar modo foco"
        className="pressable min-h-[40px] min-w-[40px] p-1.5 rounded-full text-[#80868B] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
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
  onPreviewImage?: (image: DraftImageAttachment, title?: string) => void;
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
  onPreviewImage,
}) => {
  const completedSubtasks = task.subtasks.filter((st) => st.completed).length;

  return (
    <div
      className={`bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl shadow-[0_1px_2px_rgba(17,18,21,0.03)] ${
        compact ? 'p-3' : 'p-4'
      } transition-opacity ${task.completed ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => onToggleCompletion(task.id)}
          aria-label={task.completed ? 'Desmarcar tarefa' : 'Concluir tarefa'}
          className="pressable -ml-1.5 -mt-1.5 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer shrink-0 hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]"
        >
          <span
            className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-colors ${
              task.completed
                ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white dark:text-[#111215] animate-check-pop'
                : 'border-[#D1D5DB] dark:border-[#3A3F4B] hover:border-[#1A1B1E] dark:hover:border-[#F4F5F7] text-transparent'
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
                  ? 'line-through text-[#80868B] dark:text-[#6E7681]'
                  : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
              }`}
            >
              {task.title}
            </p>

            {task.dueTime && (
              <span className="text-xs font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF] shrink-0">
                {task.dueTime}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5F6368] dark:text-[#9CA3AF] mt-1">
            <span>{CATEGORY_LABELS[task.category] || task.category}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                task.priority === 'high'
                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                  : task.priority === 'medium'
                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                  : ''
              }
            >
              Prioridade {PRIORITY_LABELS[task.priority]}
            </span>
            {task.linkedEventId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  Na Agenda
                </span>
              </>
            )}
          </div>

          {task.description && !compact && (
            <p className="text-xs text-[#5F6368] dark:text-[#9CA3AF] mt-1.5 leading-relaxed">
              {task.description}
            </p>
          )}

          {task.images && task.images.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5">
              {task.images.slice(0, 4).map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewImage?.(img, task.title);
                  }}
                  aria-label={`Ver foto ${idx + 1} de ${task.title}`}
                  className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F2F3F5] dark:bg-[#24272E] shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.caption || task.title}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
              {task.images.length > 4 && (
                <span className="text-[11px] font-mono font-semibold text-[#5F6368] dark:text-[#9CA3AF] px-1.5">
                  +{task.images.length - 4}
                </span>
              )}
            </div>
          )}

          {task.subtasks.length > 0 && !compact && (
            <div className="mt-3 pt-2.5 border-t border-[#F2F3F5] dark:border-[#24272E] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#80868B] dark:text-[#9CA3AF] font-mono tabular-nums">
                <span className="font-sans">Etapas</span>
                <span>
                  {completedSubtasks}/{task.subtasks.length}
                </span>
              </div>
              {task.subtasks.map((st) => (
                <label
                  key={st.id}
                  className="flex items-center gap-2 text-xs text-[#5F6368] dark:text-[#9CA3AF] cursor-pointer select-none min-h-[28px]"
                >
                  <input
                    type="checkbox"
                    checked={st.completed}
                    onChange={() => {
                      hapticSelection();
                      onToggleSubtask(task.id, st.id);
                    }}
                    className="w-3.5 h-3.5 rounded-sm accent-[#1A1B1E] dark:accent-[#F4F5F7] focus:ring-0 cursor-pointer"
                  />
                  <span className={st.completed ? 'line-through text-[#80868B]' : ''}>
                    {st.title}
                  </span>
                </label>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2.5 pt-2 border-t border-[#F2F3F5] dark:border-[#24272E] text-xs">
            {!task.completed && (
              <>
                <button
                  type="button"
                  onClick={() => onSnoozeTomorrow(task.id)}
                  title="Adiar tarefa para amanhã"
                  className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] font-medium cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>+1 dia</span>
                </button>
                <label
                  title="Mover tarefa para outra data"
                  className="pressable relative min-h-[36px] inline-flex items-center gap-1 text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] font-medium cursor-pointer"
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
                className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#1A1B1E] dark:text-[#F4F5F7] hover:underline font-medium cursor-pointer"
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
              className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] font-medium cursor-pointer"
            >
              <Play className="w-3 h-3" />
              <span>Foco</span>
            </button>
            <button
              type="button"
              onClick={() => onEditTask(task)}
              className="pressable min-h-[36px] inline-flex items-center gap-1 text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] font-medium cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              <span>Editar</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteTask(task.id)}
              aria-label="Excluir tarefa"
              className="pressable ml-auto w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#80868B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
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
  onDeleteGoogleEvent?: (ev: LocalCalendarEvent) => void;
  onPreviewImage?: (image: DraftImageAttachment, title?: string) => void;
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
  onDeleteGoogleEvent,
  onPreviewImage,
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
  const isGoogle = event.source === 'google';
  const categoryLabel =
    event.eventCategory === 'birthday'
      ? 'Aniversário'
      : event.eventCategory === 'holiday'
      ? 'Feriado'
      : event.eventCategory === 'commemorative'
      ? 'Data comemorativa'
      : event.calendarSummary || (isGoogle ? 'Google Agenda' : 'Agenda Local');

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGoogle && onDeleteGoogleEvent) {
      onDeleteGoogleEvent(event);
    } else {
      onDeleteEvent(event.id);
    }
  };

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
      className={`${
        event.eventCategory === 'holiday'
          ? 'bg-[#FAF2E4] dark:bg-[#231D16] border-[#EADBC3] dark:border-[#3D3225] hover:bg-[#F3E5CE] dark:hover:bg-[#2D251C]'
          : 'bg-white dark:bg-[#1A1C21] border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F7F8FA] dark:hover:bg-[#24272E]'
      } border rounded-2xl shadow-[0_1px_2px_rgba(17,18,21,0.03)] ${
        compact ? 'p-3' : 'p-4'
      } flex items-start justify-between gap-3 cursor-pointer transition-colors`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            event.eventCategory === 'holiday' || event.eventCategory === 'commemorative'
              ? 'bg-[#F5E6CC] dark:bg-[#33291E]'
              : 'bg-[#F2F3F5] dark:bg-[#24272E]'
          }`}
        >
          {renderAgendaCategoryIcon(event.eventCategory)}
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] leading-snug">
            {event.summary || 'Compromisso'}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5F6368] dark:text-[#9CA3AF] mt-1">
            <span className="font-mono tabular-nums text-[#1A1B1E] dark:text-[#E2E4E9] font-medium">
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
            <p className="text-xs text-[#5F6368] dark:text-[#9CA3AF] mt-1.5 leading-relaxed">
              {event.description}
            </p>
          )}

          {event.images && event.images.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5">
              {event.images.slice(0, 4).map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewImage?.(img, event.summary || 'Compromisso');
                  }}
                  aria-label={`Ver foto ${idx + 1} de ${event.summary || 'Compromisso'}`}
                  className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F2F3F5] dark:bg-[#24272E] shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.caption || event.summary || 'Compromisso'}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
              {event.images.length > 4 && (
                <span className="text-[11px] font-mono font-semibold text-[#5F6368] dark:text-[#9CA3AF] px-1.5">
                  +{event.images.length - 4}
                </span>
              )}
            </div>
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
          className="pressable h-9 px-3 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#323642] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#E5E7EB] dark:hover:bg-[#2E323B] text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          + Tarefa
        </button>
        {event.editable !== false && (
          <button
            type="button"
            onClick={handleDelete}
            aria-label="Excluir compromisso"
            title="Excluir"
            className="pressable w-9 h-9 rounded-full flex items-center justify-center text-[#80868B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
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
      className={`${colorMeta.agendaRowClass} border rounded-2xl shadow-[0_1px_2px_rgba(17,18,21,0.03)] ${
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
          <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] leading-snug">
            {draft.title || 'Rascunho'}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5F6368] dark:text-[#9CA3AF] mt-1">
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
            <p className="text-xs text-[#5F6368] dark:text-[#9CA3AF] mt-1.5 leading-relaxed line-clamp-2">
              {draft.content}
            </p>
          )}
        </div>
      </div>

      <span className="text-[11px] font-semibold text-[#5F6368] dark:text-[#9CA3AF] self-center shrink-0">
        Abrir
      </span>
    </div>
  );
};
