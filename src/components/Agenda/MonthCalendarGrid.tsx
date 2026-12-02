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
    <div className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-3xl p-3 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(29,24,22,0.04)]">
      {/* Cabeçalho dos dias da semana */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[11px] font-semibold text-[#847870] dark:text-[#AFA69F] tracking-wide"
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
                  ? 'bg-[#A9442E] dark:bg-[#E07A5F] border-[#A9442E] dark:border-[#E07A5F] text-white dark:text-[#13100E]'
                  : isToday
                  ? 'bg-[#A9442E]/10 dark:bg-[#E07A5F]/15 border-[#A9442E]/40 dark:border-[#E07A5F]/40 text-[#A9442E] dark:text-[#E07A5F]'
                  : cell.inCurrentMonth
                  ? 'bg-[#FAF7F2] dark:bg-[#241E1B]/70 border-[#E5DEC9]/70 dark:border-[#2C2522] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B]'
                  : 'bg-transparent border-transparent text-[#847870] dark:text-[#6D635D] hover:bg-[#EFE9DF]/50 dark:hover:bg-[#241E1B]/40'
              }`}
            >
              <span
                className={`text-xs sm:text-sm font-mono tabular-nums font-bold leading-none mt-0.5 ${
                  isSelected ? 'text-white dark:text-[#13100E]' : ''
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
                          isSelected ? 'text-white dark:text-[#13100E]' : 'text-[#A9442E] dark:text-[#E07A5F]'
                        }`}
                      />
                    )}
                    {info.holidays > 0 && (
                      <Sparkles
                        className={`w-2.5 h-2.5 ${
                          isSelected ? 'text-white dark:text-[#13100E]' : 'text-[#B46914] dark:text-[#E0A148]'
                        }`}
                      />
                    )}
                    {info.regularEvents > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white dark:bg-[#13100E]' : 'bg-[#A9442E] dark:bg-[#E07A5F]'
                        }`}
                      />
                    )}
                    {info.pendingTasks > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-[#F8ECD9]' : 'bg-[#246A49] dark:bg-[#4AA878]'
                        }`}
                      />
                    )}
                    {info.drafts > 0 && (
                      <StickyNote
                        className={`w-2.5 h-2.5 ${
                          isSelected ? 'text-white dark:text-[#13100E]' : 'text-[#B46914] dark:text-[#E0A148]'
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
                            isSelected ? 'bg-white dark:bg-[#13100E]' : 'bg-[#847870]'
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
      <div className="pt-2 border-t border-[#EFE9DF] dark:border-[#241E1B] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#5C534E] dark:text-[#AFA69F]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#A9442E] dark:bg-[#E07A5F]" />
          Compromissos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#246A49] dark:bg-[#4AA878]" />
          Tarefas pendentes
        </span>
        <span className="inline-flex items-center gap-1.5">
          <StickyNote className="w-3 h-3 text-[#B46914] dark:text-[#E0A148]" />
          Rascunhos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Cake className="w-3 h-3 text-[#A9442E] dark:text-[#E07A5F]" />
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
