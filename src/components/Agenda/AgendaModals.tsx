import React from 'react';
import { Cake, CheckSquare, Edit3, MapPin, Trash2, X } from 'lucide-react';
import { hapticSelection } from '../../services/hapticsService';
import { CalendarEventCategory, LocalCalendarEvent } from '../../types';
import { ModalPortal } from '../Common/ModalPortal';

interface AgendaEventDetailModalProps {
  selectedEvent: LocalCalendarEvent | null;
  renderCategoryIcon: (category?: CalendarEventCategory) => React.ReactNode;
  getEventDateStr: (ev: LocalCalendarEvent) => string;
  getEventTimeStr: (ev: LocalCalendarEvent) => string;
  onClose: () => void;
  onEditEvent: (ev: LocalCalendarEvent) => void;
  onCreateTaskFromEvent: (ev: LocalCalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
}

export const AgendaEventDetailModal: React.FC<AgendaEventDetailModalProps> = ({
  selectedEvent,
  renderCategoryIcon,
  getEventDateStr,
  getEventTimeStr,
  onClose,
  onEditEvent,
  onCreateTaskFromEvent,
  onDeleteEvent,
}) => {
  if (!selectedEvent) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl animate-bottom-sheet"
        >
          <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#EFE9DF] dark:border-[#241E1B] shrink-0">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F4E6DF] dark:bg-[#2B1F1B] flex items-center justify-center shrink-0">
                  {renderCategoryIcon(selectedEvent.eventCategory)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                    {selectedEvent.summary || 'Compromisso'}
                  </h3>
                  <p className="text-xs text-[#5C534E] dark:text-[#AFA69F]">
                    {selectedEvent.eventCategory === 'birthday'
                      ? 'Aniversário'
                      : selectedEvent.eventCategory === 'holiday'
                      ? 'Feriado'
                      : selectedEvent.eventCategory === 'commemorative'
                      ? 'Data comemorativa'
                      : selectedEvent.calendarSummary || 'Agenda'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="pressable w-10 h-10 rounded-full text-[#847870] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4 keyboard-modal-sheet">
            <div className="space-y-2 text-xs sm:text-sm text-[#5C534E] dark:text-[#AFA69F]">
              <p className="font-mono tabular-nums text-[#1D1816] dark:text-[#F5EFE6]">
                Data: {getEventDateStr(selectedEvent)} · {getEventTimeStr(selectedEvent)}
              </p>
              {selectedEvent.location && (
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#847870] shrink-0" />
                  <span>{selectedEvent.location}</span>
                </p>
              )}
              {selectedEvent.description && (
                <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] leading-relaxed whitespace-pre-wrap">
                  {selectedEvent.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 pt-3 border-t border-[#EFE9DF] dark:border-[#241E1B]">
              <button
                type="button"
                onClick={() => {
                  onCreateTaskFromEvent(selectedEvent);
                  onClose();
                }}
                className="pressable min-h-[44px] w-full px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Criar tarefa para esta data</span>
              </button>

              {(selectedEvent.source === 'local' || selectedEvent.source === 'ics_import') &&
                selectedEvent.editable !== false && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        onClose();
                        onEditEvent(selectedEvent);
                      }}
                      className="pressable min-h-[44px] px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] text-[#1D1816] dark:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedEvent.id;
                        onClose();
                        onDeleteEvent(id);
                      }}
                      className="pressable min-h-[44px] px-3 rounded-xl bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                )}

              {selectedEvent.source === 'local_special' && (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedEvent.id;
                    onClose();
                    onDeleteEvent(id);
                  }}
                  className="pressable min-h-[44px] w-full px-3 rounded-xl bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover data salva</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

interface AgendaSpecialDateModalProps {
  isOpen: boolean;
  specialTitle: string;
  setSpecialTitle: (v: string) => void;
  specialCategory: 'birthday' | 'commemorative' | 'holiday';
  setSpecialCategory: (v: 'birthday' | 'commemorative' | 'holiday') => void;
  specialDate: string;
  setSpecialDate: (v: string) => void;
  specialRecurring: boolean;
  setSpecialRecurring: (v: boolean) => void;
  specialNotes: string;
  setSpecialNotes: (v: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const AgendaSpecialDateModal: React.FC<AgendaSpecialDateModalProps> = ({
  isOpen,
  specialTitle,
  setSpecialTitle,
  specialCategory,
  setSpecialCategory,
  specialDate,
  setSpecialDate,
  specialRecurring,
  setSpecialRecurring,
  specialNotes,
  setSpecialNotes,
  onClose,
  onSubmit,
}) => {
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#191513] border-t sm:border border-[#E5DEC9] dark:border-[#2C2522] rounded-t-3xl sm:rounded-3xl shadow-2xl animate-bottom-sheet"
        >
          <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#EFE9DF] dark:border-[#241E1B] shrink-0">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] mx-auto mb-3" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cake className="w-5 h-5 text-[#A9442E] dark:text-[#E07A5F]" />
                <h3 className="font-display text-base font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
                  Novo Aniversário ou Data
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="pressable w-10 h-10 rounded-full text-[#847870] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={onSubmit}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-3 keyboard-modal-sheet"
          >
            <input
              type="text"
              required
              autoFocus
              value={specialTitle}
              onChange={(e) => setSpecialTitle(e.target.value)}
              placeholder="Nome (ex: Aniversário da Maria)"
              className="lifeedy-field"
            />

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'birthday', label: 'Aniversário' },
                  { id: 'commemorative', label: 'Comemorativa' },
                  { id: 'holiday', label: 'Feriado local' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setSpecialCategory(cat.id);
                  }}
                  className={`pressable min-h-[40px] px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                    specialCategory === cat.id
                      ? 'bg-[#A9442E] dark:bg-[#E07A5F] border-[#A9442E] dark:border-[#E07A5F] text-white dark:text-[#13100E]'
                      : 'border-[#E5DEC9] dark:border-[#2C2522] text-[#5C534E] dark:text-[#AFA69F]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <input
              type="date"
              required
              value={specialDate}
              onChange={(e) => setSpecialDate(e.target.value)}
              className="lifeedy-field font-mono tabular-nums"
            />

            <label className="flex items-center gap-2 min-h-[36px] text-xs text-[#5C534E] dark:text-[#AFA69F] cursor-pointer">
              <input
                type="checkbox"
                checked={specialRecurring}
                onChange={(e) => setSpecialRecurring(e.target.checked)}
                className="w-4 h-4 rounded accent-[#A9442E] dark:accent-[#E07A5F]"
              />
              <span>Repetir todos os anos</span>
            </label>

            <input
              type="text"
              value={specialNotes}
              onChange={(e) => setSpecialNotes(e.target.value)}
              placeholder="Observação ou ideia de presente (opcional)"
              className="lifeedy-field"
            />

            <div className="pt-3 flex justify-end gap-2 border-t border-[#EFE9DF] dark:border-[#241E1B]">
              <button
                type="button"
                onClick={onClose}
                className="pressable min-h-[44px] px-4 rounded-xl text-xs font-medium text-[#5C534E] dark:text-[#AFA69F] bg-[#EFE9DF] dark:bg-[#241E1B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!specialTitle.trim()}
                className="pressable min-h-[44px] px-5 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Salvar Data
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};
