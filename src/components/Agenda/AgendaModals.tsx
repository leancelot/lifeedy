import React, { useState } from 'react';
import { Cake, CheckSquare, Edit3, ExternalLink, MapPin, Trash2, X } from 'lucide-react';
import { usePlanner } from '../../context/AppContext';
import { hapticSelection } from '../../services/hapticsService';
import { CalendarEventCategory, DraftImageAttachment, LocalCalendarEvent } from '../../types';
import { EntityMediaPicker } from '../Common/EntityMediaPicker';
import { ImageLightboxModal } from '../Common/ImageLightboxModal';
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
  onDeleteGoogleEvent?: (ev: LocalCalendarEvent) => void;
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
  onDeleteGoogleEvent,
}) => {
  const { updateEventImages } = usePlanner();
  const [previewImage, setPreviewImage] = useState<DraftImageAttachment | null>(null);

  if (!selectedEvent) return null;

  const isGoogle = selectedEvent.source === 'google';
  const canModifyLocal =
    (selectedEvent.source === 'local' || selectedEvent.source === 'ics_import') &&
    selectedEvent.editable !== false;
  const canModifyGoogle = isGoogle && selectedEvent.editable !== false;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E6E8EE] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl animate-bottom-sheet"
        >
          <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#EEF0F4] dark:border-[#2A2D35] shrink-0">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#3A3E48] mx-auto mb-3" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F3F4F6] dark:bg-[#24272E] flex items-center justify-center shrink-0">
                  {renderCategoryIcon(selectedEvent.eventCategory)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                    {selectedEvent.summary || 'Compromisso'}
                  </h3>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    {selectedEvent.eventCategory === 'birthday'
                      ? 'Aniversário'
                      : selectedEvent.eventCategory === 'holiday'
                        ? 'Feriado'
                        : selectedEvent.eventCategory === 'commemorative'
                          ? 'Data comemorativa'
                          : isGoogle
                            ? `Google Agenda · ${selectedEvent.calendarSummary || 'Principal'}`
                            : selectedEvent.calendarSummary || 'Agenda'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="pressable w-10 h-10 rounded-full text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F3F4F6] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4 keyboard-modal-sheet">
            <div className="space-y-2 text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              <p className="font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]">
                Data: {getEventDateStr(selectedEvent)} · {getEventTimeStr(selectedEvent)}
              </p>
              {selectedEvent.location && (
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#6B7280] shrink-0" />
                  <span>{selectedEvent.location}</span>
                </p>
              )}
              {selectedEvent.description && (
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] leading-relaxed whitespace-pre-wrap">
                  {selectedEvent.description}
                </p>
              )}
              {isGoogle && selectedEvent.htmlLink && (
                <a
                  href={selectedEvent.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:underline pt-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir no Google Agenda</span>
                </a>
              )}
            </div>

            <div className="pt-3 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
              <EntityMediaPicker
                compact
                label="Fotos do evento"
                images={selectedEvent.images || []}
                onChange={(nextImages) => updateEventImages(selectedEvent, nextImages)}
                onPreview={(img) => setPreviewImage(img)}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 pt-3 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
              <button
                type="button"
                onClick={() => {
                  onCreateTaskFromEvent(selectedEvent);
                  onClose();
                }}
                className="pressable min-h-[44px] w-full px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2A2D34] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Criar tarefa para esta data</span>
              </button>

              {(canModifyLocal || canModifyGoogle) && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onClose();
                      onEditEvent(selectedEvent);
                    }}
                    className="pressable min-h-[44px] px-3 rounded-full border border-[#E6E8EE] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F3F4F6] dark:hover:bg-[#24272E] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ev = selectedEvent;
                      onClose();
                      if (canModifyGoogle && onDeleteGoogleEvent) {
                        onDeleteGoogleEvent(ev);
                      } else {
                        onDeleteEvent(ev.id);
                      }
                    }}
                    className="pressable min-h-[44px] px-3 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
                  className="pressable min-h-[44px] w-full px-3 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover data salva</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <ImageLightboxModal
        image={previewImage}
        title={selectedEvent.summary || 'Compromisso'}
        onClose={() => setPreviewImage(null)}
      />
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
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden bg-white dark:bg-[#1A1C21] border-t sm:border border-[#E6E8EE] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl animate-bottom-sheet"
        >
          <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#EEF0F4] dark:border-[#2A2D35] shrink-0">
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#3A3E48] mx-auto mb-3" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cake className="w-5 h-5 text-[#1A1B1E] dark:text-[#F4F5F7]" />
                <h3 className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                  Novo Aniversário ou Data
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="pressable w-10 h-10 rounded-full text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F3F4F6] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer"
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
                  className={`pressable min-h-[40px] px-2 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                    specialCategory === cat.id
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                      : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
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

            <label className="flex items-center gap-2 min-h-[36px] text-xs text-[#6B7280] dark:text-[#9CA3AF] cursor-pointer">
              <input
                type="checkbox"
                checked={specialRecurring}
                onChange={(e) => setSpecialRecurring(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1A1B1E] dark:accent-[#F4F5F7]"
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

            <div className="pt-3 flex justify-end gap-2 border-t border-[#EEF0F4] dark:border-[#2A2D35]">
              <button
                type="button"
                onClick={onClose}
                className="pressable min-h-[44px] px-4 rounded-full text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] bg-[#F2F3F5] dark:bg-[#24272E] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!specialTitle.trim()}
                className="pressable min-h-[44px] px-5 rounded-full bg-[#1A1B1E] hover:bg-[#2A2D34] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
