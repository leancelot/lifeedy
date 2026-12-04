import React, { useMemo } from 'react';
import { Cake, Sparkles, StickyNote } from 'lucide-react';
import { DraftNote, LocalCalendarEvent, TaskItem } from '../../types';
import { buildMonthGrid, summarizeMonthDayItems } from '../../utils/agendaMonthUtils';
import { hapticSelection } from '../../services/hapticsService';

interface MonthCalendarGridProps {
  selectedDateStr: string;
  todayStr: string;
  tasks: TaskItem[];
  events: LocalCalendarEvent[];
  draftNotes?: DraftNote[];
  onSelectDate: (dateStr: string) => void;
}

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const MonthCalendarGrid: React.FC<MonthCalendarGridProps> = ({
  selectedDateStr,
  todayStr,
  tasks,
  events,
  draftNotes = [],
  onSelectDate,
}) => {
  const anchorDate = new Date(`${selectedDateStr}T12:00:00`);
  const year = anchorDate.getFullYear();
  const monthIndex = anchorDate.getMonth();

  const cells = useMemo(() => buildMonthGrid(year, monthIndex), [year, monthIndex]);
  const summaries = useMemo(
    () => summarizeMonthDayItems(cells, tasks, events, draftNotes),
    [cells, tasks, events, draftNotes]
  );

  return (
    <div className="bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl p-3 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(17,18,21,0.03)]">
      {/* Cabeçalho dos dias da semana */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[11px] font-semibold text-[#80868B] dark:text-[#9CA3AF] tracking-wide"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Grade do Mês */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((cell) => {
          const info = summaries[cell.dateStr];
          const isSelected = cell.dateStr === selectedDateStr;
          const isToday = cell.dateStr === todayStr;
          const hasAny = info && info.total > 0;

          return (
            <button
              key={cell.dateStr}
              type="button"
              onClick={() => {
                hapticSelection();
                onSelectDate(cell.dateStr);
              }}
              aria-label={`Selecionar ${cell.dateStr}`}
              aria-pressed={isSelected}
              className={`pressable min-h-[54px] sm:min-h-[64px] p-1 sm:p-1.5 rounded-2xl border flex flex-col items-center justify-between transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                  : isToday
                  ? 'bg-[#FAF2E4] dark:bg-[#231D16] border-[#E0A148]/60 dark:border-[#6A5334] text-[#1A1B1E] dark:text-[#F4F5F7]'
                  : cell.inCurrentMonth
                  ? 'bg-[#F7F8FA] dark:bg-[#24272E]/70 border-[#E5E7EB]/80 dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#EFEFF2] dark:hover:bg-[#2D313B]'
                  : 'bg-transparent border-transparent text-[#80868B] dark:text-[#6E7681] hover:bg-[#F2F3F5]/60 dark:hover:bg-[#24272E]/40'
              }`}
            >
              <span
                className={`text-xs sm:text-sm font-mono tabular-nums font-bold leading-none mt-0.5 ${
                  isSelected ? 'text-white dark:text-[#111215]' : ''
                }`}
              >
                {cell.dayNumber}
              </span>

              {/* Indicadores compactos de conteúdo do dia */}
              <div className="flex items-center justify-center gap-0.5 min-h-[14px]">
                {hasAny ? (
                  <>
                    {info.birthdays > 0 && (
                      <Cake
                        className={`w-2.5 h-2.5 ${
                          isSelected ? 'text-white dark:text-[#111215]' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      />
                    )}
                    {info.holidays > 0 && (
                      <Sparkles
                        className={`w-2.5 h-2.5 ${
                          isSelected ? 'text-white dark:text-[#111215]' : 'text-[#B46914] dark:text-[#E0A148]'
                        }`}
                      />
                    )}
                    {info.regularEvents > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white dark:bg-[#111215]' : 'bg-[#1A1B1E] dark:bg-[#E2E4E9]'
                        }`}
                      />
                    )}
                    {info.pendingTasks > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-emerald-300 dark:bg-emerald-600' : 'bg-emerald-600 dark:bg-emerald-400'
                        }`}
                      />
                    )}
                    {info.drafts > 0 && (
                      <StickyNote
                        className={`w-2.5 h-2.5 ${
                          isSelected ? 'text-white dark:text-[#111215]' : 'text-[#B46914] dark:text-[#E0A148]'
                        }`}
                      />
                    )}
                    {info.pendingTasks === 0 &&
                      info.completedTasks > 0 &&
                      info.regularEvents === 0 &&
                      info.birthdays === 0 &&
                      info.holidays === 0 &&
                      info.drafts === 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full opacity-50 ${
                            isSelected ? 'bg-white dark:bg-[#111215]' : 'bg-[#80868B]'
                          }`}
                        />
                      )}
                  </>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Legenda limpa sem caixas */}
      <div className="pt-2 border-t border-[#F2F3F5] dark:border-[#24272E] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#5F6368] dark:text-[#9CA3AF]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#1A1B1E] dark:bg-[#E2E4E9]" />
          Compromissos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
          Tarefas pendentes
        </span>
        <span className="inline-flex items-center gap-1.5">
          <StickyNote className="w-3 h-3 text-[#B46914] dark:text-[#E0A148]" />
          Rascunhos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Cake className="w-3 h-3 text-rose-600 dark:text-rose-400" />
          Aniversários
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-[#B46914] dark:text-[#E0A148]" />
          Feriados
        </span>
      </div>
    </div>
  );
};
