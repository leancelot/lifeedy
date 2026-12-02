import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckSquare,
  DollarSign,
  Edit3,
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
  Trash2,
  X,
} from 'lucide-react';
import { usePlanner } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { DraftNote } from '../../types';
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
  extractAmountFromDraftText,
  guessFinanceCategoryFromText,
  matchesDraftSearch,
} from '../../utils/draftConversionUtils';
import { formatLocalDateIso } from '../../utils/dateUtils';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { DraftAudioPlayer } from './DraftAudioPlayer';
import { ModalPortal } from '../Common/ModalPortal';
import type { QuickCreateRequest } from '../Common/QuickCreateModal';

const RichDraftModal = lazyWithRetry(
  () => import('./RichDraftModal').then((m) => ({ default: m.RichDraftModal })),
  'rich-draft-modal'
);

interface DraftsSectionProps {
  quickFocusToken?: number;
  onOpenQuickCreate?: (req: QuickCreateRequest) => void;
}

export const DraftsSection: React.FC<DraftsSectionProps> = ({
  quickFocusToken = 0,
  onOpenQuickCreate,
}) => {
  const {
    draftNotes,
    addDraftNote,
    updateDraftNote,
    deleteDraftNote,
    togglePinDraft,
    toggleDraftChecklistItem,
    addDraftChecklistItem,
    convertDraftToTask,
  } = usePlanner();

  const [filterMode, setFilterMode] = useState<'all' | 'pinned' | 'lists' | 'media'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDrafts, setExpandedDrafts] = useState<Record<string, boolean>>({});
  const [conversionFeedback, setConversionFeedback] = useState<string | null>(null);

  // Keep-style unified capture bar state
  const [composerMode, setComposerMode] = useState<'idle' | 'text' | 'list'>('idle');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickText, setQuickText] = useState('');
  const [quickListDraft, setQuickListDraft] = useState<string[]>([]);
  const [quickListInput, setQuickListInput] = useState('');

  // Inline checklist addition per card
  const [cardItemInputs, setCardItemInputs] = useState<Record<string, string>>({});

  // Rich Editor Modal state (for mixed/editing)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<DraftNote | null>(null);
  const [modalInitialMode, setModalInitialMode] = useState<'text' | 'list' | 'image' | 'audio'>(
    'text'
  );

  // Full-screen image preview Lightbox
  const [previewImage, setPreviewImage] = useState<{ dataUrl: string; title: string } | null>(null);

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

  useBackHandler(Boolean(previewImage), () => {
    setPreviewImage(null);
    return true;
  });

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
        date: formatLocalDateIso(),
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
        date: formatLocalDateIso(),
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

    if (filterMode === 'pinned') return base.filter((d) => d.isPinned);
    if (filterMode === 'lists') {
      return base.filter((d) => (d.checklistItems?.length || 0) > 0);
    }
    if (filterMode === 'media') {
      return base.filter((d) => (d.images?.length || 0) > 0 || (d.audios?.length || 0) > 0);
    }
    return base;
  }, [draftNotes, filterMode, searchQuery]);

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
    setComposerMode('idle');
  };

  const handleSaveInlineComposer = (e: React.FormEvent) => {
    e.preventDefault();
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
          <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#1D1816] dark:text-[#F5EFE6]">
            Rascunhos
          </h2>
          {draftNotes.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-[#8D827A]">
              · {draftNotes.length}
            </span>
          )}
        </div>

        {draftNotes.length > 0 && (
          <div className="inline-flex items-center gap-3 border-b border-[#E5DEC9] dark:border-[#2C2522] text-[11px]">
            {(
              [
                { id: 'all', label: 'Todos' },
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
                className={`pressable h-7 px-0.5 border-b-2 -mb-px cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center transition-colors ${
                  filterMode === tab.id
                    ? 'border-[#A9442E] dark:border-[#E07A5F] text-[#1D1816] dark:text-[#F5EFE6] font-semibold'
                    : 'border-transparent text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] font-medium'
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
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8D827A] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar rascunhos ou itens de lista..."
            aria-label="Buscar rascunhos"
            className="lifeedy-field min-h-0 h-10 pl-8 pr-9 text-xs bg-[#FFFFFF] dark:bg-[#191513]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca de rascunhos"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-[#8D827A] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] flex items-center justify-center cursor-pointer"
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
      <div className="bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl p-2.5 space-y-2">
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
              className="flex-1 min-w-0 h-10 px-2 sm:px-2.5 text-xs sm:text-sm bg-transparent text-[#1D1816] dark:text-[#F5EFE6] placeholder-[#8D827A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setComposerMode('list');
              }}
              title="Nova lista concluível"
              aria-label="Nova lista"
              className="pressable w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] hover:text-[#A9442E] dark:hover:text-[#E07A5F] flex items-center justify-center cursor-pointer shrink-0"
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
              className="pressable w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] hover:text-[#B46914] dark:hover:text-[#E0A148] flex items-center justify-center cursor-pointer shrink-0"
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
                  : 'w-9 sm:w-10 text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] hover:text-[#B93842] dark:hover:text-[#E06A72]'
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
              className="pressable w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#8D827A] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] flex items-center justify-center cursor-pointer shrink-0"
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
                className="pressable w-9 h-9 rounded-lg text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <ListChecks className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => quickImageInputRef.current?.click()}
                title="Anexar imagem"
                aria-label="Anexar imagem"
                className="pressable w-9 h-9 rounded-lg text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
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
                    : 'w-9 text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B]'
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
                className="pressable w-9 h-9 rounded-lg text-[#8D827A] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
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
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={resetComposer}
                className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!quickText.trim() && !quickTitle.trim()}
                className="pressable min-h-[36px] px-3.5 rounded-lg bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Salvar
              </button>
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
                className="pressable w-9 h-9 rounded-lg text-[#8D827A] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {quickListDraft.length > 0 && (
              <div className="space-y-1">
                {quickListDraft.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-[#13100E] border border-[#E5DEC9]/70 dark:border-[#2C2522] text-xs text-[#1D1816] dark:text-[#F5EFE6]"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuickListDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remover item"
                      className="text-[#8D827A] hover:text-[#B93842] cursor-pointer shrink-0"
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
                className="pressable w-9 h-9 rounded-lg bg-[#EFE9DF] dark:bg-[#241E1B] text-[#1D1816] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={resetComposer}
                className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={quickListDraft.length === 0 && !quickListInput.trim()}
                className="pressable min-h-[36px] px-3.5 rounded-lg bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Salvar lista
              </button>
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
                className="px-2.5 py-1 rounded-lg bg-[#B93842] hover:bg-[#9C2E37] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                Abrir ajustes
              </button>
            )}
          </div>
        )}
      </div>

      {/* Cards de Rascunho Diferenciados por Tipo & Estado */}
      {sortedDrafts.length === 0 ? (
        <div className="py-8 px-4 text-center bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl space-y-2.5">
          <div className="w-11 h-11 rounded-2xl bg-[#F8EFE2] dark:bg-[#2C2317] text-[#B46914] dark:text-[#E0A148] flex items-center justify-center mx-auto">
            <StickyNote className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold text-[#1D1816] dark:text-[#F5EFE6]">
              {draftNotes.length === 0
                ? 'Nenhum rascunho criado ainda'
                : 'Nenhum rascunho neste filtro'}
            </p>
            <p className="text-[11px] text-[#5C534E] dark:text-[#AFA69F] max-w-xs mx-auto">
              Capture notas rápidas, listas de compras, fotos ou gravações de voz em um toque.
            </p>
          </div>
          {draftNotes.length === 0 && (
            <button
              type="button"
              onClick={() => openEditor(null, 'text')}
              className="pressable min-h-[40px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar rascunho</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 grid-flow-dense gap-2.5 items-stretch">
          {sortedDrafts.map((draft) => {
            const items = draft.checklistItems || [];
            const completedCount = items.filter((i) => i.completed).length;
            const checklistPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
            const images = draft.images || [];
            const audios = draft.audios || [];
            const inlineInputVal = cardItemInputs[draft.id] || '';
            const isExpanded = Boolean(expandedDrafts[draft.id]);

            return (
              <article
                key={draft.id}
                onClick={() => {
                  hapticSelection();
                  setExpandedDrafts((prev) => ({ ...prev, [draft.id]: !prev[draft.id] }));
                }}
                aria-expanded={isExpanded}
                className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col gap-2 transition-colors cursor-pointer min-w-0 ${
                  isExpanded
                    ? 'col-span-2 ring-1 ring-[#A9442E]/40 border-[#A9442E]/60 dark:border-[#E07A5F]/60'
                    : 'col-span-1 hover:border-[#D8CFC0] dark:hover:border-[#3A322D]'
                } ${
                  draft.isPinned
                    ? 'bg-[#F8EFE2]/55 dark:bg-[#241E15] border-[#E7D3B3] dark:border-[#4A3B26]'
                    : 'bg-[#FFFFFF] dark:bg-[#191513] border-[#E5DEC9] dark:border-[#2C2522]'
                }`}
              >
                {/* Cabeçalho do card */}
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs sm:text-sm font-bold text-[#1D1816] dark:text-[#F5EFE6] truncate">
                      {draft.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-[11px] text-[#8D827A] font-mono tabular-nums">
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
                        ? 'text-[#B46914] dark:text-[#E0A148] bg-[#F8EFE2] dark:bg-[#2C2317]'
                        : 'text-[#8D827A] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B]'
                    }`}
                  >
                    {draft.isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Progresso visual de checklist */}
                {items.length > 0 && (
                  <div className="w-full h-1 rounded-full bg-[#EFE9DF] dark:bg-[#241E1B] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#246A49] dark:bg-[#4AA878] transition-[width] duration-200"
                      style={{ width: `${checklistPct}%` }}
                    />
                  </div>
                )}

                {/* Texto */}
                {draft.content && draft.content !== draft.title && (
                  <p
                    className={`text-xs text-[#5C534E] dark:text-[#AFA69F] whitespace-pre-wrap leading-relaxed ${
                      !isExpanded ? 'line-clamp-2' : ''
                    }`}
                  >
                    {draft.content}
                  </p>
                )}

                {/* Conteúdo completo ao expandir */}
                {isExpanded && (
                  <>
                    {/* Checklist Interativo */}
                    {items.length > 0 && (
                      <div className="space-y-0.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleDraftChecklistItem(draft.id, item.id)}
                            className="w-[calc(100%+0.75rem)] min-h-[40px] py-1 px-1.5 -mx-1.5 rounded-lg hover:bg-[#EFE9DF]/70 dark:hover:bg-[#241E1B] flex items-center gap-2 text-left cursor-pointer transition-colors"
                          >
                            <span
                              className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 transition-colors border ${
                                item.completed
                                  ? 'bg-[#246A49] border-[#246A49] text-white animate-check-pop'
                                  : 'border-[#D8CFC0] dark:border-[#3A322D]'
                              }`}
                            >
                              {item.completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <span
                              className={`text-xs leading-snug ${
                                item.completed
                                  ? 'line-through text-[#8D827A]'
                                  : 'text-[#1D1816] dark:text-[#F5EFE6]'
                              }`}
                            >
                              {item.text}
                            </span>
                          </button>
                        ))}

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!inlineInputVal.trim()) return;
                            addDraftChecklistItem(draft.id, inlineInputVal);
                            setCardItemInputs((prev) => ({ ...prev, [draft.id]: '' }));
                          }}
                          className="flex items-center gap-1.5 pt-1"
                        >
                          <input
                            type="text"
                            value={inlineInputVal}
                            onChange={(e) =>
                              setCardItemInputs((prev) => ({ ...prev, [draft.id]: e.target.value }))
                            }
                            placeholder="+ Item..."
                            className="lifeedy-field flex-1 min-w-0 min-h-0 h-9 px-2.5 text-xs"
                          />
                          {inlineInputVal.trim() && (
                            <button
                              type="submit"
                              aria-label="Adicionar item"
                              className="pressable h-9 px-2.5 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold cursor-pointer shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </form>
                      </div>
                    )}

                    {/* Miniaturas de Imagens */}
                    {images.length > 0 && (
                      <div className="grid grid-cols-3 gap-2" onClick={(e) => e.stopPropagation()}>
                        {images.slice(0, 3).map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() =>
                              setPreviewImage({ dataUrl: img.dataUrl, title: draft.title })
                            }
                            className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#EFE9DF] dark:bg-[#241E1B] ring-1 ring-black/5 dark:ring-white/10 cursor-pointer group"
                          >
                            <img
                              src={img.dataUrl}
                              alt={draft.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Reprodutor de Áudio */}
                    {audios.length > 0 && (
                      <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                        {audios.map((aud) => (
                          <DraftAudioPlayer key={aud.id} audio={aud} />
                        ))}
                      </div>
                    )}

                    {/* Ações diretas compactas roteadas para o motor único */}
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#E5DEC9]/70 dark:border-[#2C2522]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditor(draft, 'text')}
                        className="pressable min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#5C534E] dark:text-[#AFA69F] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticSuccess();
                          convertDraftToTask(draft);
                          showTempFeedback(`"${draft.title}" adicionado às Tarefas.`);
                        }}
                        title="Transformar em tarefa"
                        className="pressable min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#A9442E] dark:text-[#E07A5F] hover:bg-[#F4E6DF] dark:hover:bg-[#2B1F1B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Tarefa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openFinanceConversion(draft)}
                        title="Lançar em Finanças"
                        className="pressable min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#246A49] dark:text-[#4AA878] hover:bg-[#E7F3EC] dark:hover:bg-[#172820] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>Gasto</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEventConversion(draft)}
                        title="Agendar compromisso"
                        className="pressable min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#B46914] dark:text-[#E0A148] hover:bg-[#F8EFE2] dark:hover:bg-[#2C2317] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Evento</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          deleteDraftNote(draft.id);
                        }}
                        aria-label={`Excluir ${draft.title}`}
                        className="pressable ml-auto w-9 h-9 rounded-lg text-[#8D827A] hover:text-[#B93842] dark:hover:text-[#E06A72] hover:bg-[#F7E5E7] dark:hover:bg-[#2B1719] inline-flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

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

      {/* Lightbox de Imagem */}
      {previewImage && (
        <ModalPortal>
          <div
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-backdrop-in"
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
    </section>
  );
};
