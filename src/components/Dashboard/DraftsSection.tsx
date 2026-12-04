import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Image as ImageIcon,
  ListChecks,
  Maximize2,
  Mic,
  Pin,
  PinOff,
  Plus,
  Search,
  Square,
  StickyNote,
  X,
} from 'lucide-react';
import { usePlanner } from '../../context/AppContext';
import { DraftColorId, DraftNote } from '../../types';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  blobToDataUrl,
  compressImageToDataUrl,
  formatAudioDuration,
  MAX_DRAFT_AUDIO_SECONDS,
  pickSupportedAudioMimeType,
} from '../../services/mediaUtils';
import {
  describeMediaPermissionError,
  isAndroidNativeHealthSupported,
  openAndroidPermissionSettings,
  requestMediaPermission,
} from '../../services/appHealthBridge';
import {
  buildDraftSummaryNote,
  DRAFT_COLOR_OPTIONS,
  extractAmountFromDraftText,
  formatDraftScheduledLabel,
  getDraftColorMeta,
  guessFinanceCategoryFromText,
  matchesDraftSearch,
} from '../../utils/draftConversionUtils';
import { formatLocalDateIso } from '../../utils/dateUtils';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import type { QuickCreateRequest } from '../Common/QuickCreateModal';
import { DraftDetailModal } from './DraftDetailModal';

const RichDraftModal = lazyWithRetry(
  () => import('./RichDraftModal').then((m) => ({ default: m.RichDraftModal })),
  'rich-draft-modal'
);

interface DraftsSectionProps {
  quickFocusToken?: number;
  onOpenQuickCreate?: (req: QuickCreateRequest) => void;
  onOpenAgendaDate?: (dateStr: string) => void;
}

export const DraftsSection: React.FC<DraftsSectionProps> = ({
  quickFocusToken = 0,
  onOpenQuickCreate,
  onOpenAgendaDate,
}) => {
  const {
    draftNotes,
    addDraftNote,
    updateDraftNote,
    togglePinDraft,
    convertDraftToTask,
  } = usePlanner();

  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'pinned' | 'lists' | 'media'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);
  const [conversionFeedback, setConversionFeedback] = useState<string | null>(null);

  // Keep-style unified capture bar state
  const [composerMode, setComposerMode] = useState<'idle' | 'text' | 'list'>('idle');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickText, setQuickText] = useState('');
  const [quickListDraft, setQuickListDraft] = useState<string[]>([]);
  const [quickListInput, setQuickListInput] = useState('');
  const [quickScheduledDate, setQuickScheduledDate] = useState('');
  const [quickColor, setQuickColor] = useState<DraftColorId>('default');

  // Rich Editor Modal state (for mixed/editing)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<DraftNote | null>(null);
  const [modalInitialMode, setModalInitialMode] = useState<'text' | 'list' | 'image' | 'audio'>(
    'text'
  );

  // One-tap inline audio recording right from the Keep bar
  const [isQuickRecording, setIsQuickRecording] = useState(false);
  const [quickRecordingSec, setQuickRecordingSec] = useState(0);
  const [quickMediaError, setQuickMediaError] = useState<string | null>(null);
  const [quickMicDenied, setQuickMicDenied] = useState(false);
  const quickImageInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recStartRef = useRef<number>(0);

  const todayStr = formatLocalDateIso();

  const showTempFeedback = (msg: string) => {
    setConversionFeedback(msg);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      feedbackTimerRef.current = null;
      setConversionFeedback(null);
    }, 3200);
  };

  const openFinanceConversion = (draft: DraftNote) => {
    hapticSelection();
    const { title, notes } = buildDraftSummaryNote(draft);
    const fullText = `${draft.title}\n${draft.content}\n${notes}`;
    const detectedAmount = extractAmountFromDraftText(fullText);
    const guessedCategory = guessFinanceCategoryFromText(fullText);
    const guessedType =
      guessedCategory === 'salario' || guessedCategory === 'freelance' ? 'receita' : 'despesa';

    onOpenQuickCreate?.({
      tab: 'transaction',
      pastedBankPrefill: {
        type: guessedType,
        title,
        amount: detectedAmount !== null ? detectedAmount : 0,
        category: guessedCategory,
        date: draft.scheduledDate || formatLocalDateIso(),
        paymentMethod: 'pix',
        notes: notes || undefined,
      },
    });
  };

  const openEventConversion = (draft: DraftNote) => {
    hapticSelection();
    const { title, notes } = buildDraftSummaryNote(draft);
    onOpenQuickCreate?.({
      tab: 'event',
      eventPrefill: {
        summary: title,
        description: notes || undefined,
        date: draft.scheduledDate || formatLocalDateIso(),
      },
    });
  };

  const sortedDrafts = useMemo(() => {
    const base = [...draftNotes]
      .filter((d) => matchesDraftSearch(d, searchQuery))
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
          return a.isPinned ? -1 : 1;
        }
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    if (filterMode === 'today') {
      return base.filter((d) => d.scheduledDate === todayStr);
    }
    if (filterMode === 'pinned') return base.filter((d) => d.isPinned);
    if (filterMode === 'lists') {
      return base.filter((d) => (d.checklistItems?.length || 0) > 0);
    }
    if (filterMode === 'media') {
      return base.filter((d) => (d.images?.length || 0) > 0 || (d.audios?.length || 0) > 0);
    }
    return base;
  }, [draftNotes, filterMode, searchQuery, todayStr]);

  const stopQuickAudioTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (quickFocusToken > 0) {
      setComposerMode('text');
    }
  }, [quickFocusToken]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.onstop = null;
          recorderRef.current.stop();
        } catch {
          // ignore cleanup stop errors
        }
      }
      stopQuickAudioTracks();
    };
  }, []);

  const resetComposer = () => {
    setQuickTitle('');
    setQuickText('');
    setQuickListDraft([]);
    setQuickListInput('');
    setQuickScheduledDate('');
    setQuickColor('default');
    setComposerMode('idle');
  };

  const handleSaveInlineComposer = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedColor = quickColor === 'default' ? undefined : quickColor;
    const normalizedDate = quickScheduledDate || undefined;

    if (composerMode === 'list') {
      const extra = quickListInput.trim();
      const lines = extra ? [...quickListDraft, extra] : quickListDraft;
      if (lines.length === 0) return;
      hapticSuccess();
      addDraftNote({
        title: quickTitle.trim() || lines[0].slice(0, 44) || 'Lista rápida',
        content: '',
        kind: 'list',
        checklistItems: lines.map((text, idx) => ({
          id: `chk-${Date.now()}-${idx}`,
          text,
          completed: false,
        })),
        color: normalizedColor,
        scheduledDate: normalizedDate,
        isPinned: true,
      });
      resetComposer();
      return;
    }

    const content = quickText.trim();
    const title = quickTitle.trim();
    if (!content && !title) return;
    hapticSuccess();
    addDraftNote({
      title: title || content.split('\n')[0].slice(0, 44) || 'Rascunho',
      content: content || title,
      kind: 'text',
      color: normalizedColor,
      scheduledDate: normalizedDate,
      isPinned: true,
    });
    resetComposer();
  };

  const handleQuickImagePick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setQuickMediaError(null);
    try {
      const compressed = await compressImageToDataUrl(files[0]);
      addDraftNote({
        title: quickTitle.trim() || 'Imagem salva',
        content: quickText.trim(),
        kind: 'media',
        images: [
          {
            id: `img-${Date.now()}`,
            dataUrl: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
          },
        ],
        color: quickColor === 'default' ? undefined : quickColor,
        scheduledDate: quickScheduledDate || undefined,
        isPinned: true,
      });
      resetComposer();
      hapticSuccess();
    } catch (err: any) {
      setQuickMediaError(err?.message || 'Não foi possível anexar a imagem.');
    }
  };

  const handleToggleQuickAudio = async () => {
    setQuickMediaError(null);
    setQuickMicDenied(false);
    if (isQuickRecording) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      } else {
        stopQuickAudioTracks();
        setIsQuickRecording(false);
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setQuickMediaError('Microfone não disponível neste navegador.');
      return;
    }

    if (isAndroidNativeHealthSupported()) {
      const perm = await requestMediaPermission('microphone');
      if (!perm.granted) {
        setQuickMicDenied(true);
        setQuickMediaError('Permita o uso do microfone nas configurações do app para gravar notas de voz.');
        return;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      chunksRef.current = [];
      recStartRef.current = Date.now();
      setQuickRecordingSec(0);
      setIsQuickRecording(true);
      hapticImpactLight();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stopQuickAudioTracks();
        setIsQuickRecording(false);
        const durationSec = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        const usedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: usedMime });
        chunksRef.current = [];
        if (blob.size < 100) return;
        try {
          const dataUrl = await blobToDataUrl(blob);
          const timeLabel = new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          });
          addDraftNote({
            title: quickTitle.trim() || `Áudio · ${timeLabel}`,
            content: quickText.trim(),
            kind: 'media',
            audios: [
              {
                id: `aud-${Date.now()}`,
                dataUrl,
                mimeType: usedMime,
                durationSec,
                createdAt: new Date().toISOString(),
              },
            ],
            color: quickColor === 'default' ? undefined : quickColor,
            scheduledDate: quickScheduledDate || undefined,
            isPinned: true,
          });
          resetComposer();
          hapticSuccess();
        } catch {
          setQuickMediaError('Não foi possível salvar a gravação de áudio.');
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recStartRef.current) / 1000);
        setQuickRecordingSec(elapsed);
        if (elapsed >= MAX_DRAFT_AUDIO_SECONDS) {
          recorder.stop();
        }
      }, 250);
    } catch (err) {
      stopQuickAudioTracks();
      setIsQuickRecording(false);
      setQuickMicDenied(true);
      setQuickMediaError(describeMediaPermissionError(err, 'microphone'));
    }
  };

  const openEditor = (draft: DraftNote | null, mode: 'text' | 'list' | 'image' | 'audio' = 'text') => {
    hapticSelection();
    setEditingDraft(draft);
    setModalInitialMode(mode);
    setIsModalOpen(true);
  };

  const handleSaveFromModal = (
    draftData: Omit<DraftNote, 'id' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      updateDraftNote(existingId, draftData);
    } else {
      addDraftNote(draftData);
    }
  };

  return (
    <section className="space-y-2.5">
      {/* Cabeçalho editorial */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <h2 className="font-display text-base font-bold tracking-tight text-[#1A1B1E] dark:text-[#F4F5F7]">
            Rascunhos
          </h2>
          {draftNotes.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-[#5F6368] dark:text-[#9CA3AF]">
              · {draftNotes.length}
            </span>
          )}
        </div>

        {draftNotes.length > 0 && (
          <div className="inline-flex items-center gap-1.5 text-[11px] overflow-x-auto no-scrollbar py-0.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'today', label: 'Do dia' },
                { id: 'pinned', label: 'Fixos' },
                { id: 'lists', label: 'Listas' },
                { id: 'media', label: 'Mídia' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setFilterMode(tab.id);
                }}
                className={`pressable h-7 px-3 rounded-full cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center transition-colors ${
                  filterMode === tab.id
                    ? 'bg-[#1A1B1E] text-white dark:bg-[#F4F5F7] dark:text-[#111215] font-semibold'
                    : 'bg-[#F2F3F5] text-[#6B7280] hover:text-[#1A1B1E] dark:bg-[#24272E] dark:text-[#A1A6B3] dark:hover:text-[#F4F5F7] font-medium'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Busca rápida nos Rascunhos */}
      {draftNotes.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar rascunhos ou itens de lista..."
            aria-label="Buscar rascunhos"
            className="lifeedy-field min-h-0 h-10 pl-9 pr-9 text-xs bg-[#FFFFFF] dark:bg-[#1A1C21]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca de rascunhos"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {conversionFeedback && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#E7F3EC] dark:bg-[#172820] border border-[#BFE0CC] dark:border-[#244434] text-xs font-medium text-[#246A49] dark:text-[#4AA878]">
          {conversionFeedback}
        </div>
      )}

      {/* Barra Única de Captura Rápida: Digitar direto + Lista, Foto e Áudio à direita */}
      <div className="bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-2.5 space-y-2 shadow-xs">
        <input
          ref={quickImageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleQuickImagePick(e.target.files);
            e.target.value = '';
          }}
        />

        {composerMode === 'idle' ? (
          <div className="flex items-center gap-0.5 sm:gap-1">
            <input
              type="text"
              value={quickText}
              onFocus={() => setComposerMode('text')}
              onChange={(e) => {
                setQuickText(e.target.value);
                setComposerMode('text');
              }}
              placeholder="Anotar rascunho..."
              className="flex-1 min-w-0 h-10 px-2 sm:px-2.5 text-xs sm:text-sm bg-transparent text-[#1A1B1E] dark:text-[#F4F5F7] placeholder-[#9CA3AF] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setComposerMode('list');
              }}
              title="Nova lista concluível"
              aria-label="Nova lista"
              className="pressable w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ListChecks className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                quickImageInputRef.current?.click();
              }}
              title="Anexar imagem"
              aria-label="Anexar imagem"
              className="pressable w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] hover:text-[#8C5E22] dark:hover:text-[#E2C8A0] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleQuickAudio}
              title={isQuickRecording ? 'Parar e salvar áudio' : 'Gravar áudio rápido'}
              aria-label={isQuickRecording ? 'Parar e salvar áudio' : 'Gravar áudio rápido'}
              className={`pressable h-9 sm:h-10 rounded-xl flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                isQuickRecording
                  ? 'px-2.5 bg-[#B93842] text-white text-xs font-semibold'
                  : 'w-9 sm:w-10 text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] hover:text-[#B93842] dark:hover:text-[#E06A72]'
              }`}
            >
              {isQuickRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono tabular-nums">
                    {formatAudioDuration(quickRecordingSec)}
                  </span>
                </>
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openEditor(null, 'text')}
              title="Abrir rascunho completo"
              aria-label="Abrir rascunho completo"
              className="pressable w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : composerMode === 'text' ? (
          <form onSubmit={handleSaveInlineComposer} className="space-y-2 p-0.5">
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Título (opcional)"
                className="lifeedy-field flex-1 min-w-0 min-h-0 h-9 px-2.5 text-xs sm:text-sm font-semibold"
              />
              <button
                type="button"
                onClick={() => setComposerMode('list')}
                title="Converter em lista"
                aria-label="Converter em lista"
                className="pressable w-9 h-9 rounded-lg text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
              >
                <ListChecks className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => quickImageInputRef.current?.click()}
                title="Anexar imagem"
                aria-label="Anexar imagem"
                className="pressable w-9 h-9 rounded-lg text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleQuickAudio}
                title={isQuickRecording ? 'Parar áudio' : 'Gravar áudio'}
                aria-label={isQuickRecording ? 'Parar áudio' : 'Gravar áudio'}
                className={`pressable h-9 rounded-lg flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                  isQuickRecording
                    ? 'px-2 bg-[#B93842] text-white text-xs font-semibold'
                    : 'w-9 text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                }`}
              >
                {isQuickRecording ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span className="font-mono tabular-nums">
                      {formatAudioDuration(quickRecordingSec)}
                    </span>
                  </>
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => openEditor(null, 'text')}
                title="Expandir editor"
                aria-label="Expandir editor"
                className="pressable w-9 h-9 rounded-lg text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              autoFocus
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="Escreva sua nota..."
              className="lifeedy-field min-h-0 px-3 py-2 text-xs sm:text-sm resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setQuickScheduledDate((prev) => (prev === todayStr ? '' : todayStr));
                  }}
                  className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                    quickScheduledDate === todayStr
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                      : 'border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#A1A6B3]'
                  }`}
                >
                  Hoje
                </button>
                <input
                  type="date"
                  value={quickScheduledDate}
                  onChange={(e) => setQuickScheduledDate(e.target.value)}
                  aria-label="Dia na Agenda"
                  className="h-[30px] px-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] text-[11px] font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]"
                />
                <div className="flex items-center gap-1 pl-1">
                  {DRAFT_COLOR_OPTIONS.map((opt) => {
                    const selected = quickColor === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        aria-label={`Cor ${opt.label}`}
                        aria-pressed={selected}
                        onClick={() => {
                          hapticSelection();
                          setQuickColor(opt.id);
                        }}
                        className={`w-6 h-6 rounded-md border flex items-center justify-center cursor-pointer ${
                          opt.swatchClass
                        } ${selected ? 'ring-2 ring-[#1A1B1E] dark:ring-[#F4F5F7]' : 'opacity-80'}`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 text-[#1A1B1E] dark:text-[#F4F5F7]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={resetComposer}
                  className="min-h-[36px] px-3 rounded-full text-xs font-medium text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!quickText.trim() && !quickTitle.trim()}
                  className="pressable min-h-[36px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSaveInlineComposer} className="space-y-2 p-0.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Título da lista..."
                className="lifeedy-field flex-1 min-w-0 min-h-0 h-9 px-2.5 text-xs sm:text-sm font-semibold"
              />
              <button
                type="button"
                onClick={() => openEditor(null, 'list')}
                title="Expandir editor completo"
                aria-label="Expandir editor completo"
                className="pressable w-9 h-9 rounded-lg text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {quickListDraft.length > 0 && (
              <div className="space-y-1">
                {quickListDraft.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] text-xs text-[#1A1B1E] dark:text-[#F4F5F7]"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuickListDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remover item"
                      className="text-[#9CA3AF] hover:text-[#B93842] cursor-pointer shrink-0"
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
                autoFocus
                value={quickListInput}
                onChange={(e) => setQuickListInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && quickListInput.trim()) {
                    e.preventDefault();
                    setQuickListDraft((prev) => [...prev, quickListInput.trim()]);
                    setQuickListInput('');
                  }
                }}
                placeholder="Item da lista (Enter para adicionar)"
                className="lifeedy-field flex-1 min-w-0 min-h-0 h-9 px-2.5 text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (!quickListInput.trim()) return;
                  setQuickListDraft((prev) => [...prev, quickListInput.trim()]);
                  setQuickListInput('');
                }}
                aria-label="Adicionar item na lista"
                className="pressable w-9 h-9 rounded-lg bg-[#F2F3F5] dark:bg-[#24272E] text-[#1A1B1E] dark:text-[#F4F5F7] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setQuickScheduledDate((prev) => (prev === todayStr ? '' : todayStr));
                  }}
                  className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                    quickScheduledDate === todayStr
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                      : 'border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#A1A6B3]'
                  }`}
                >
                  Hoje
                </button>
                <input
                  type="date"
                  value={quickScheduledDate}
                  onChange={(e) => setQuickScheduledDate(e.target.value)}
                  aria-label="Dia na Agenda"
                  className="h-[30px] px-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#F7F8FA] dark:bg-[#111215] text-[11px] font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7]"
                />
                <div className="flex items-center gap-1 pl-1">
                  {DRAFT_COLOR_OPTIONS.map((opt) => {
                    const selected = quickColor === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        aria-label={`Cor ${opt.label}`}
                        aria-pressed={selected}
                        onClick={() => {
                          hapticSelection();
                          setQuickColor(opt.id);
                        }}
                        className={`w-6 h-6 rounded-md border flex items-center justify-center cursor-pointer ${
                          opt.swatchClass
                        } ${selected ? 'ring-2 ring-[#1A1B1E] dark:ring-[#F4F5F7]' : 'opacity-80'}`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 text-[#1A1B1E] dark:text-[#F4F5F7]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={resetComposer}
                  className="min-h-[36px] px-3 rounded-full text-xs font-medium text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={quickListDraft.length === 0 && !quickListInput.trim()}
                  className="pressable min-h-[36px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Salvar lista
                </button>
              </div>
            </div>
          </form>
        )}

        {quickMediaError && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-xs text-[#B93842] dark:text-[#E06A72]">
            <span>{quickMediaError}</span>
            {quickMicDenied && isAndroidNativeHealthSupported() && (
              <button
                type="button"
                onClick={() => void openAndroidPermissionSettings('appDetails')}
                className="px-2.5 py-1 rounded-full bg-[#B93842] hover:bg-[#9C2E37] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                Abrir ajustes
              </button>
            )}
          </div>
        )}
      </div>

      {/* Cards de Rascunho Diferenciados por Tipo & Estado */}
      {sortedDrafts.length === 0 ? (
        <div className="py-8 px-4 text-center bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl space-y-2.5">
          <div className="w-11 h-11 rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] flex items-center justify-center mx-auto">
            <StickyNote className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7]">
              {draftNotes.length === 0
                ? 'Nenhum rascunho criado ainda'
                : 'Nenhum rascunho neste filtro'}
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-[#A1A6B3] max-w-xs mx-auto">
              Capture notas rápidas, listas de compras, fotos ou gravações de voz em um toque.
            </p>
          </div>
          {draftNotes.length === 0 && (
            <button
              type="button"
              onClick={() => openEditor(null, 'text')}
              className="pressable min-h-[40px] px-4 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar rascunho</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5 items-stretch">
          {sortedDrafts.map((draft) => {
            const items = draft.checklistItems || [];
            const completedCount = items.filter((i) => i.completed).length;
            const checklistPct =
              items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
            const images = draft.images || [];
            const audios = draft.audios || [];
            const colorMeta = getDraftColorMeta(draft.color, draft.isPinned);
            const scheduledLabel = formatDraftScheduledLabel(draft.scheduledDate, todayStr);

            return (
              <article
                key={draft.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  hapticSelection();
                  setSelectedDraftId(draft.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    hapticSelection();
                    setSelectedDraftId(draft.id);
                  }
                }}
                className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col gap-2 transition-colors cursor-pointer min-w-0 hover:brightness-[0.985] dark:hover:brightness-110 ${colorMeta.cardClass}`}
              >
                {/* Cabeçalho do card */}
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs sm:text-sm font-bold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                      {draft.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1 text-[11px] text-[#5F6368] dark:text-[#9CA3AF] font-mono tabular-nums">
                      <span>
                        {new Date(draft.updatedAt).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                      {items.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              completedCount === items.length
                                ? 'text-[#246A49] dark:text-[#4AA878] font-semibold'
                                : ''
                            }
                          >
                            {completedCount}/{items.length}
                          </span>
                        </>
                      )}
                      {images.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{images.length} foto(s)</span>
                        </>
                      )}
                      {audios.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{audios.length} áudio(s)</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      hapticSelection();
                      togglePinDraft(draft.id);
                    }}
                    title={draft.isPinned ? 'Desafixar' : 'Fixar no topo'}
                    aria-label={draft.isPinned ? 'Desafixar rascunho' : 'Fixar rascunho'}
                    className={`pressable w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                      draft.isPinned
                        ? 'text-[#8C5E22] dark:text-[#E2C8A0] bg-[#FAF2E4] dark:bg-[#231D16]'
                        : 'text-[#9CA3AF] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E]'
                    }`}
                  >
                    {draft.isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Selo discreto da data vinculada na Agenda */}
                {scheduledLabel && (
                  <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums font-semibold text-[#1A1B1E] dark:text-[#F4F5F7]">
                    <Calendar className="w-3 h-3 shrink-0 text-[#E05A47]" />
                    <span className="truncate">Agenda · {scheduledLabel}</span>
                  </div>
                )}

                {/* Progresso visual de checklist */}
                {items.length > 0 && (
                  <div className="w-full h-1 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#246A49] dark:bg-[#4AA878] transition-[width] duration-200"
                      style={{ width: `${checklistPct}%` }}
                    />
                  </div>
                )}

                {/* Prévia de Texto ou Checklist */}
                {draft.content && draft.content !== draft.title ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] whitespace-pre-wrap leading-relaxed line-clamp-2">
                    {draft.content}
                  </p>
                ) : items.length > 0 ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] leading-relaxed line-clamp-2">
                    {items
                      .slice(0, 2)
                      .map((item) => `${item.completed ? '✓' : '•'} ${item.text}`)
                      .join(' · ')}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal de Detalhes no padrão dos Feriados da Agenda */}
      <DraftDetailModal
        draftId={selectedDraftId}
        onClose={() => setSelectedDraftId(null)}
        onEdit={(draft) => openEditor(draft, 'text')}
        onConvertToTask={(draft) => {
          convertDraftToTask(draft);
          showTempFeedback(`"${draft.title}" adicionado às Tarefas.`);
        }}
        onConvertToFinance={openFinanceConversion}
        onConvertToEvent={openEventConversion}
        onOpenAgendaDate={onOpenAgendaDate}
      />

      {/* Modal Completo (carregado sob demanda) */}
      {isModalOpen && (
        <Suspense fallback={null}>
          <RichDraftModal
            isOpen={isModalOpen}
            onClose={() => {
              setIsModalOpen(false);
              setEditingDraft(null);
            }}
            editingDraft={editingDraft}
            initialMode={modalInitialMode}
            onSave={handleSaveFromModal}
          />
        </Suspense>
      )}
    </section>
  );
};
