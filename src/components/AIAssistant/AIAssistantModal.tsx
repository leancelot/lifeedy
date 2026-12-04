import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CornerDownRight,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance, usePlanner } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticImpactLight, hapticSuccess, hapticWarning } from '../../services/hapticsService';
import { askAssistantWithGemini } from '../../services/aiAssistantService';
import { AssistantMessage } from '../../services/localAiAssistantEngine';
import { ModalPortal } from '../Common/ModalPortal';

const STORAGE_KEY_ASSISTANT_CHAT = 'vidaorganizada_assistant_chat_v1';

interface AIAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AIAssistantModal: React.FC<AIAssistantModalProps> = ({ isOpen, onClose }) => {
  const { transactions, addTransaction, customCategories } = useFinance();
  const {
    tasks,
    addTask,
    calendarEvents,
    addLocalEvent,
    googleCalendarState,
    createGoogleEvent,
  } = usePlanner();

  const [messages, setMessages] = useState<AssistantMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ASSISTANT_CHAT);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'msg-welcome',
        sender: 'assistant',
        text: 'Olá! Sou o seu assistente inteligente. Como posso ajudar com suas finanças ou agenda hoje?',
        timestamp: new Date().toISOString(),
      },
    ];
  });

  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ASSISTANT_CHAT, JSON.stringify(messages.slice(-50)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen) {
      setVoiceError(null);
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages]);

  // Speech Recognition setup
  useEffect(() => {
    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognitionAPI) {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'pt-BR';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        const speechText = event.results[0]?.[0]?.transcript || '';
        if (speechText.trim()) {
          setInputText(speechText);
          void handleSendMessage(speechText);
        }
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleListening = () => {
    setVoiceError(null);
    if (!recognitionRef.current) {
      hapticWarning();
      setVoiceError('Reconhecimento de voz não suportado neste navegador.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      hapticImpactLight();
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawText = textToSend !== undefined ? textToSend : inputText;
    const cleanText = rawText.trim();
    if (!cleanText || isTyping) return;

    hapticImpactLight();
    const userMsg: AssistantMessage = {
      id: 'msg-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      sender: 'user',
      text: cleanText,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (textToSend === undefined) {
      setInputText('');
    }

    setIsTyping(true);

    try {
      const analysis = await askAssistantWithGemini(cleanText, {
        transactions,
        tasks,
        calendarEvents,
        customCategoryNames: customCategories.map((c) => c.name),
      });
      const assistantMsg: AssistantMessage = {
        id: 'msg-reply-' + Date.now(),
        sender: 'assistant',
        text: analysis.replyText,
        timestamp: new Date().toISOString(),
        actionPayload: analysis.actionPayload,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      hapticSuccess();
    } catch (err) {
      const errMsg =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Não foi possível consultar o assistente agora.';
      setMessages((prev) => [
        ...prev,
        {
          id: 'msg-err-' + Date.now(),
          sender: 'assistant',
          text: errMsg,
          timestamp: new Date().toISOString(),
        },
      ]);
      hapticWarning();
    } finally {
      setIsTyping(false);
    }
  };

  const handleExecuteAction = async (msgId: string, payload: AssistantMessage['actionPayload']) => {
    if (!payload) return;
    hapticSuccess();

    if (payload.type === 'transaction' && payload.transaction) {
      addTransaction(payload.transaction);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                text: `${m.text}\n\nLançamento efetuado com sucesso em Finanças.`,
                actionPayload: undefined,
              }
            : m
        )
      );
    } else if (payload.type === 'task' && payload.task) {
      addTask(payload.task);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                text: `${m.text}\n\nTarefa criada com sucesso na sua Agenda.`,
                actionPayload: undefined,
              }
            : m
        )
      );
    } else if (payload.type === 'event' && payload.event) {
      if (googleCalendarState.isConnectedAccount && googleCalendarState.hasLiveSession) {
        const res = await createGoogleEvent(payload.event);
        if (!res.ok) {
          addLocalEvent(payload.event);
        }
      } else {
        addLocalEvent(payload.event);
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                text: `${m.text}\n\nCompromisso salvo na sua Agenda.`,
                actionPayload: undefined,
              }
            : m
        )
      );
    }
  };

  const clearChatHistory = () => {
    hapticWarning();
    const fresh: AssistantMessage[] = [
      {
        id: 'msg-welcome-' + Date.now(),
        sender: 'assistant',
        text: 'Histórico limpo. Como posso ajudar agora?',
        timestamp: new Date().toISOString(),
      },
    ];
    setMessages(fresh);
  };

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop-in keyboard-modal-backdrop"
      >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-assistant-title"
        className="bg-[#FFFFFF] dark:bg-[#1A1C21] w-full sm:max-w-xl h-[88dvh] sm:h-[620px] rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] shadow-2xl flex flex-col overflow-hidden keyboard-modal-sheet animate-bottom-sheet"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#2A2D35] flex items-center justify-between gap-2 bg-[#FFFFFF] dark:bg-[#1A1C21] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] border border-[#E9D9BE] dark:border-[#4A3B26] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="ai-assistant-title"
                className="font-display text-base font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate"
              >
                Assistente Inteligente
              </h2>
              <p className="text-xs text-[#9CA3AF] dark:text-[#A1A6B3] truncate">
                Assistente para finanças e agenda
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={clearChatHistory}
              title="Limpar conversa"
              aria-label="Limpar conversa"
              className="pressable w-10 h-10 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Fechar assistente"
              aria-label="Fechar assistente"
              className="pressable w-10 h-10 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick Suggestions */}
        <div className="px-4 py-2.5 bg-[#F7F8FA] dark:bg-[#111215] border-b border-[#E5E7EB] dark:border-[#2A2D35] flex items-center gap-2 overflow-x-auto shrink-0 no-scrollbar">
          {[
            'Quanto gastei no mês?',
            'Gastei R$ 40 em almoço',
            'Criar tarefa reunião amanhã',
            'Dica de economia',
          ].map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => void handleSendMessage(pill)}
              className="pressable min-h-[36px] px-3.5 py-1.5 rounded-full bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] text-xs font-medium text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#1A1B1E] hover:text-white dark:hover:bg-[#F4F5F7] dark:hover:text-[#111215] shrink-0 cursor-pointer transition-colors whitespace-nowrap"
            >
              {pill}
            </button>
          ))}
        </div>

        {/* Chat Messages */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4 bg-[#F7F8FA] dark:bg-[#111215]">
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 sm:gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${
                    isUser
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215]'
                      : 'bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] border border-[#E9D9BE] dark:border-[#4A3B26]'
                  }`}
                >
                  {isUser ? 'EU' : <Bot className="w-4 h-4" />}
                </div>

                <div
                  className={`max-w-[82%] sm:max-w-md rounded-2xl px-3.5 sm:px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] rounded-tr-xs'
                      : 'bg-[#FFFFFF] dark:bg-[#1A1C21] text-[#1A1B1E] dark:text-[#F4F5F7] rounded-tl-xs border border-[#E5E7EB] dark:border-[#2A2D35]'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                  {msg.actionPayload && (
                    <div className="mt-3 pt-3 border-t border-[#E5E7EB] dark:border-[#2A2D35] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#E05A47] dark:text-[#F08070]">
                        {msg.actionPayload.type === 'transaction'
                          ? 'Gerenciar Lançamento'
                          : msg.actionPayload.type === 'event'
                            ? 'Compromisso na Agenda'
                            : 'Adicionar à Agenda'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleExecuteAction(msg.id, msg.actionPayload)}
                        className="pressable min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#246A49] hover:bg-[#1D563B] dark:bg-[#4AA878] dark:hover:bg-[#3C9166] text-white dark:text-[#111215] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Confirmar no App</span>
                      </button>
                    </div>
                  )}

                  <span
                    className={`block mt-1.5 text-[10px] font-mono tabular-nums ${
                      isUser ? 'text-white/75 dark:text-[#111215]/70 text-right' : 'text-[#6B7280] dark:text-[#A1A6B3]'
                    }`}
                  >
                    {new Date(msg.timestamp).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex items-start gap-2.5 sm:gap-3">
              <div className="w-8 h-8 rounded-full bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] border border-[#E9D9BE] dark:border-[#4A3B26] flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl px-4 py-3 text-xs text-[#6B7280] dark:text-[#A1A6B3] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] animate-bounce" />
                <span
                  className="w-2 h-2 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] animate-bounce"
                  style={{ animationDelay: '0.15s' }}
                />
                <span
                  className="w-2 h-2 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] animate-bounce"
                  style={{ animationDelay: '0.3s' }}
                />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:pb-4 bg-white dark:bg-[#1A1C21] border-t border-[#E5E7EB] dark:border-[#2A2D35] shrink-0 space-y-2">
          {voiceError && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-200">
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                aria-label="Fechar aviso"
                className="text-amber-600 dark:text-amber-300 hover:opacity-80 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleListening}
              title="Falar por voz"
              aria-label={isListening ? 'Parar ditado por voz' : 'Falar por voz'}
              className={`pressable w-11 h-11 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isListening
                  ? 'bg-rose-500 border-rose-600 text-white animate-pulse'
                  : 'bg-[#F2F3F5] dark:bg-[#24272E] border-[#E5E7EB] dark:border-[#2A2D35] text-[#6B7280] dark:text-[#A1A6B3] hover:bg-[#E5E7EB] dark:hover:bg-[#2F333C]'
              }`}
            >
              {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={isListening ? 'Ouvindo sua voz...' : 'Digite seu comando ou dúvida...'}
              aria-label="Mensagem para o assistente"
              className="flex-1 min-w-0 min-h-[44px] px-4 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] text-sm text-[#1A1B1E] dark:text-[#F4F5F7] placeholder-[#9CA3AF] focus:outline-hidden focus:ring-2 focus:ring-[#1A1B1E] dark:focus:ring-[#F4F5F7]"
            />

            <button
              type="submit"
              disabled={!inputText.trim()}
              aria-label="Enviar mensagem"
              className="pressable w-11 h-11 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] text-white dark:text-[#111215] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors flex items-center justify-center shrink-0"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
};
