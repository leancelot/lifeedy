import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  CheckSquare,
  Copy,
  DollarSign,
  Edit3,
  Image as ImageIcon,
  ListChecks,
  Mic,
  Pin,
  PinOff,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { usePlanner } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import { DraftNote } from '../../types';
import { formatLocalDateIso } from '../../utils/dateUtils';
import {
  DRAFT_COLOR_OPTIONS,
  formatDraftForClipboard,
  formatDraftScheduledLabel,
  getDraftColorMeta,
  normalizeDraftColor,
} from '../../utils/draftConversionUtils';
import { ModalPortal } from '../Common/ModalPortal';
import { DraftAudioPlayer } from './DraftAudioPlayer';

interface DraftDetailModalProps {
  draftId: string | null;
  onClose: () => void;
  onEdit: (draft: DraftNote) => void;
  onConvertToTask: (draft: DraftNote) => void;
  onConvertToFinance: (draft: DraftNote) => void;
  onConvertToEvent: (draft: DraftNote) => void;
  onOpenAgendaDate?: (dateStr: string) => void;
}

const addDaysIso = (dateStr: string, offset: number): string => {
  const base = new Date(`${dateStr}T12:00:00`);
  base.setDate(base.getDate() + offset);
  return formatLocalDateIso(base);
};

export const DraftDetailModal: React.FC<DraftDetailModalProps> = ({
  draftId,
  onClose,
  onEdit,
  onConvertToTask,
  onConvertToFinance,
  onConvertToEvent,
  onOpenAgendaDate,
}) => {
  const {
    draftNotes,
    updateDraftNote,
    deleteDraftNote,
    togglePinDraft,
    toggleDraftChecklistItem,
    addDraftChecklistItem,
  } = usePlanner();

  const [newItemText, setNewItemText] = useState('');
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ dataUrl: string; title: string } | null>(
    null
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const draft = useMemo(
    () => (draftId ? draftNotes.find((d) => d.id === draftId) || null : null),
    [draftId, draftNotes]
  );

  useBackHandler(Boolean(previewImage), () => {
    setPreviewImage(null);
    return true;
  });

  useBackHandler(Boolean(draft) && !previewImage, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    setNewItemText('');
    setCopiedFeedback(false);
    setPreviewImage(null);
  }, [draftId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!draft) return null;

  const todayStr = formatLocalDateIso();
  const tomorrowStr = addDaysIso(todayStr, 1);
  const items = draft.checklistItems || [];
  const completedCount = items.filter((item) => item.completed).length;
  const checklistPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
  const images = draft.images || [];
  const audios = draft.audios || [];

  const activeColor = normalizeDraftColor(draft.color);
  const colorMeta = getDraftColorMeta(draft.color, draft.isPinned);
  const scheduledLabel = formatDraftScheduledLabel(draft.scheduledDate, todayStr);
  const updatedLabel = new Date(draft.updatedAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });

  const renderKindIcon = () => {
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

  const handleCopyDraft = async () => {
    const formatted = formatDraftForClipboard(draft);
    if (!formatted) return;

    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = formatted;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      hapticSuccess();
      setCopiedFeedback(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedFeedback(false);
      }, 2200);
    }
  };

  return (
    <>
      <ModalPortal>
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
            aria-labelledby="draft-detail-modal-title"
            className="w-full sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#1A1C21] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl animate-bottom-sheet"
          >
            {/* Cabeçalho fixo espelhando AgendaEventDetailModal */}
            <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#F3F4F6] dark:border-[#22252C] shrink-0">
              <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3" />
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-9 h-9 rounded-xl ${colorMeta.iconBoxClass} flex items-center justify-center shrink-0`}
                  >
                    {renderKindIcon()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3
                      id="draft-detail-modal-title"
                      className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate"
                    >
                      {draft.title || 'Rascunho'}
                    </h3>
                    <p className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3] truncate">
                      Atualizado {updatedLabel}
                      {scheduledLabel ? ` · Agenda: ${scheduledLabel}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyDraft()}
                    title="Copiar nota"
                    aria-label="Copiar nota"
                    className={`pressable h-10 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      copiedFeedback
                        ? 'bg-[#E5F2EC] dark:bg-[#172B22] text-[#246A49] dark:text-[#4AA878]'
                        : 'text-[#6B7280] dark:text-[#A1A6B3] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                    }`}
                  >
                    {copiedFeedback ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">Copiar</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      togglePinDraft(draft.id);
                    }}
                    title={draft.isPinned ? 'Desafixar' : 'Fixar no topo'}
                    aria-label={draft.isPinned ? 'Desafixar rascunho' : 'Fixar rascunho'}
                    className={`pressable w-10 h-10 rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
                      draft.isPinned
                        ? 'text-[#8C5E22] dark:text-[#E2C8A0] bg-[#FAF2E4] dark:bg-[#231D16]'
                        : 'text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                    }`}
                  >
                    {draft.isPinned ? <Pin className="w-4 h-4" /> : <PinOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onClose();
                    }}
                    aria-label="Fechar"
                    className="pressable w-10 h-10 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Corpo rolável */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4 keyboard-modal-sheet">
              {/* Vínculo rápido com dia da Agenda + Cor sutil */}
              <div className="space-y-2.5 pb-3 border-b border-[#F3F4F6] dark:border-[#22252C]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#6B7280] dark:text-[#A1A6B3] inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#E05A47]" />
                    <span>
                      {scheduledLabel ? `Agenda: ${scheduledLabel}` : 'Vincular a um dia'}
                    </span>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        updateDraftNote(draft.id, {
                          scheduledDate: draft.scheduledDate === todayStr ? undefined : todayStr,
                        });
                      }}
                      className={`pressable min-h-[32px] px-3 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        draft.scheduledDate === todayStr
                          ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                          : 'border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                      }`}
                    >
                      Hoje
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        updateDraftNote(draft.id, {
                          scheduledDate:
                            draft.scheduledDate === tomorrowStr ? undefined : tomorrowStr,
                        });
                      }}
                      className={`pressable min-h-[32px] px-3 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        draft.scheduledDate === tomorrowStr
                          ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                          : 'border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                      }`}
                    >
                      Amanhã
                    </button>
                    <input
                      type="date"
                      value={draft.scheduledDate || ''}
                      onChange={(e) => {
                        hapticSelection();
                        updateDraftNote(draft.id, {
                          scheduledDate: e.target.value || undefined,
                        });
                      }}
                      aria-label="Data vinculada na Agenda"
                      className="h-8 px-2 rounded-lg border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] text-[11px] font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7] cursor-pointer"
                    />
                    {draft.scheduledDate && onOpenAgendaDate && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetDate = draft.scheduledDate!;
                          hapticSelection();
                          onClose();
                          onOpenAgendaDate(targetDate);
                        }}
                        className="pressable min-h-[32px] px-2.5 rounded-full text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>Ver dia</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Seletor rápido de cor sutil */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-medium text-[#9CA3AF] dark:text-[#A1A6B3]">
                    Cor da nota
                  </span>
                  <div className="flex items-center gap-1.5" role="group" aria-label="Cor da nota">
                    {DRAFT_COLOR_OPTIONS.map((opt) => {
                      const selected = activeColor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          title={opt.label}
                          aria-label={`Cor ${opt.label}`}
                          aria-pressed={selected}
                          onClick={() => {
                            hapticSelection();
                            updateDraftNote(draft.id, {
                              color: opt.id === 'default' ? undefined : opt.id,
                            });
                          }}
                          className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-transform ${
                            opt.swatchClass
                          } ${
                            selected
                              ? 'ring-2 ring-[#1A1B1E] dark:ring-[#F4F5F7] ring-offset-1 ring-offset-[#FFFFFF] dark:ring-offset-[#1A1C21] scale-105'
                              : 'opacity-85 hover:opacity-100'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 text-[#1A1B1E] dark:text-[#F4F5F7]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Texto completo legível */}
              {draft.content && draft.content !== draft.title && (
                <p className="text-xs sm:text-sm text-[#1A1B1E] dark:text-[#F4F5F7] leading-relaxed whitespace-pre-wrap">
                  {draft.content}
                </p>
              )}

              {/* Checklist interativo completo + campo para novos itens */}
              <div className="space-y-1.5">
                {items.length > 0 && (
                  <>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3]">
                      <span>Checklist</span>
                      <span
                        className={
                          completedCount === items.length
                            ? 'text-[#246A49] dark:text-[#4AA878] font-semibold'
                            : ''
                        }
                      >
                        {completedCount}/{items.length} ({checklistPct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] overflow-hidden mb-1">
                      <div
                        className="h-full rounded-full bg-[#246A49] dark:bg-[#4AA878] transition-[width] duration-200"
                        style={{ width: `${checklistPct}%` }}
                      />
                    </div>

                    <div className="space-y-0.5">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleDraftChecklistItem(draft.id, item.id)}
                          className="w-[calc(100%+0.75rem)] min-h-[44px] py-1.5 px-1.5 -mx-1.5 rounded-xl hover:bg-[#F7F8FA] dark:hover:bg-[#24272E] flex items-center gap-2.5 text-left cursor-pointer transition-colors"
                        >
                          <span
                            className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 transition-colors border ${
                              item.completed
                                ? 'bg-[#246A49] border-[#246A49] text-white animate-check-pop'
                                : 'border-[#D1D5DB] dark:border-[#363A45]'
                            }`}
                          >
                            {item.completed && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span
                            className={`text-xs sm:text-sm leading-snug ${
                              item.completed
                                ? 'line-through text-[#9CA3AF]'
                                : 'text-[#1A1B1E] dark:text-[#F4F5F7]'
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {(items.length > 0 || draft.kind === 'list') && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newItemText.trim()) return;
                      addDraftChecklistItem(draft.id, newItemText);
                      setNewItemText('');
                    }}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={newItemText}
                      onChange={(e) => setNewItemText(e.target.value)}
                      placeholder="+ Item..."
                      className="lifeedy-field flex-1 min-w-0 min-h-0 h-10 px-3 text-xs sm:text-sm"
                    />
                    {newItemText.trim() && (
                      <button
                        type="submit"
                        aria-label="Adicionar item"
                        className="pressable h-10 px-3.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </form>
                )}
              </div>

              {/* Galeria de imagens */}
              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {images.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setPreviewImage({ dataUrl: img.dataUrl, title: draft.title })}
                      className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F2F3F5] dark:bg-[#24272E] ring-1 ring-black/5 dark:ring-white/10 cursor-pointer group"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.caption || draft.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Reprodutores de áudio */}
              {audios.length > 0 && (
                <div className="space-y-1.5">
                  {audios.map((aud) => (
                    <DraftAudioPlayer key={aud.id} audio={aud} />
                  ))}
                </div>
              )}

              {/* Rodapé de ações rápidas espelhando AgendaEventDetailModal */}
              <div className="grid grid-cols-1 gap-2 pt-3 border-t border-[#F3F4F6] dark:border-[#22252C]">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSuccess();
                      onConvertToTask(draft);
                      onClose();
                    }}
                    className="pressable min-h-[44px] px-2.5 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>Tarefa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onClose();
                      onConvertToFinance(draft);
                    }}
                    className="pressable min-h-[44px] px-2.5 rounded-full border border-[#BFE0CC] dark:border-[#284D3C] bg-[#E7F3EC] dark:bg-[#172820] text-[#246A49] dark:text-[#4AA878] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <DollarSign className="w-3.5 h-3.5 shrink-0" />
                    <span>Gasto</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onClose();
                      onConvertToEvent(draft);
                    }}
                    className="pressable min-h-[44px] px-2.5 rounded-full border border-[#E9D9BE] dark:border-[#4A3B26] bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Evento</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const currentDraft = draft;
                      hapticSelection();
                      onClose();
                      onEdit(currentDraft);
                    }}
                    className="pressable min-h-[44px] px-3 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const id = draft.id;
                      hapticSelection();
                      onClose();
                      deleteDraftNote(id);
                    }}
                    className="pressable min-h-[44px] px-3 rounded-full bg-[#F7E5E7] dark:bg-[#2B1719] text-[#B93842] dark:text-[#E06A72] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ModalPortal>

      {previewImage && (
        <ModalPortal>
          <div
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-backdrop-in"
          >
            <div className="w-full max-w-2xl flex items-center justify-between text-white pb-3">
              <span className="text-sm font-semibold truncate">{previewImage.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Fechar visualização"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewImage.dataUrl}
              alt={previewImage.title}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </ModalPortal>
      )}
    </>
  );
};
