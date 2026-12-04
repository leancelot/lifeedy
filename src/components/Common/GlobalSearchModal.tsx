import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  CircleDollarSign,
  FileText,
  Search,
  X,
} from 'lucide-react';
import { useFinance, usePlanner, useWorkspace } from '../../context/AppContext';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticSelection } from '../../services/hapticsService';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: 'dashboard' | 'agenda' | 'financas') => void;
  isFinanceLocked?: boolean;
}

interface SearchHit {
  id: string;
  group: 'financas' | 'tarefa' | 'agenda' | 'rascunho';
  title: string;
  subtitle: string;
  targetTab: 'dashboard' | 'agenda' | 'financas';
  badge?: string;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab,
  isFinanceLocked = false,
}) => {
  const { enabledModules } = useWorkspace();
  const { transactions, formatMoney, hideValues, financeLockEnabled } = useFinance();
  const { tasks, calendarEvents, draftNotes } = usePlanner();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useBackHandler(isOpen, () => {
    onClose();
    return true;
  });

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  const financeBlockedInSearch = Boolean(isFinanceLocked || financeLockEnabled);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hits: SearchHit[] = [];

    if (financeBlockedInSearch) {
      if (
        'finanças'.includes(q) ||
        'financas'.includes(q) ||
        'gastos'.includes(q) ||
        'transações'.includes(q) ||
        'transacoes'.includes(q) ||
        'saldo'.includes(q) ||
        'meta'.includes(q)
      ) {
        hits.push({
          id: 'tx-locked-hint',
          group: 'financas',
          title: 'Finanças protegidas por biometria',
          subtitle: 'Toque para abrir e autenticar na aba Finanças',
          targetTab: 'financas',
          badge: 'Protegido',
        });
      }
    } else {
      for (const tx of transactions) {
        const hay = `${tx.title} ${tx.category} ${tx.notes || ''} ${tx.date}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `tx-${tx.id}`,
            group: 'financas',
            title: tx.title,
            subtitle: `${tx.date} · ${tx.category}${tx.ignoreInBalance ? ' · Só registro' : ''}`,
            targetTab: 'financas',
            badge: hideValues
              ? 'R$ •••••'
              : tx.ignoreInBalance
                ? formatMoney(tx.amount)
                : `${tx.type === 'receita' ? '+' : '-'} ${formatMoney(tx.amount)}`,
          });
        }
        if (hits.length >= 24) break;
      }
    }

    for (const task of tasks) {
      const hay = `${task.title} ${task.description || ''} ${task.category} ${task.dueDate}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          id: `task-${task.id}`,
          group: 'tarefa',
          title: task.title,
          subtitle: `${task.dueDate}${task.dueTime ? ` às ${task.dueTime}` : ''} · ${
            task.completed ? 'Concluída' : 'Pendente'
          }`,
          targetTab: 'agenda',
        });
      }
      if (hits.length >= 32) break;
    }

    for (const ev of calendarEvents) {
      const hay = `${ev.summary || ''} ${ev.description || ''} ${ev.location || ''}`.toLowerCase();
      if (hay.includes(q)) {
        const rawDate = ev.start?.date || ev.start?.dateTime?.slice(0, 10) || '';
        hits.push({
          id: `ev-${ev.id}`,
          group: 'agenda',
          title: ev.summary || 'Compromisso',
          subtitle: [rawDate, ev.location].filter(Boolean).join(' · ') || 'Agenda',
          targetTab: 'agenda',
        });
      }
      if (hits.length >= 40) break;
    }

    if (enabledModules.dashboardDrafts) {
      for (const draft of draftNotes) {
        const checklistText = (draft.checklistItems || []).map((c) => c.text).join(' ');
        const hay = `${draft.title} ${draft.content} ${checklistText}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `draft-${draft.id}`,
            group: 'rascunho',
            title: draft.title || 'Rascunho sem título',
            subtitle: (draft.content || checklistText || 'Rascunho rápido').slice(0, 72),
            targetTab: 'dashboard',
          });
        }
        if (hits.length >= 48) break;
      }
    }

    return hits;
  }, [
    calendarEvents,
    draftNotes,
    enabledModules.dashboardDrafts,
    financeBlockedInSearch,
    formatMoney,
    hideValues,
    query,
    tasks,
    transactions,
  ]);

  if (!isOpen) return null;

  const renderGroupIcon = (group: SearchHit['group']) => {
    if (group === 'financas') {
      return <CircleDollarSign className="w-4 h-4 text-[#246A49] dark:text-[#4AA878] shrink-0" />;
    }
    if (group === 'tarefa') {
      return <CheckSquare className="w-4 h-4 text-[#1A1B1E] dark:text-[#F4F5F7] shrink-0" />;
    }
    if (group === 'agenda') {
      return <Calendar className="w-4 h-4 text-[#E05A47] dark:text-[#F08070] shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-[#8C5E22] dark:text-[#E2C8A0] shrink-0" />;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticSelection();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-start sm:pt-16 justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-backdrop-in keyboard-modal-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca global"
        className="w-full sm:max-w-xl bg-[#F7F8FA] dark:bg-[#111215] border-t sm:border border-[#E5E7EB] dark:border-[#2A2D35] rounded-t-3xl sm:rounded-3xl shadow-2xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-5 keyboard-modal-sheet max-h-[82vh] flex flex-col animate-bottom-sheet"
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] mx-auto mb-3 shrink-0" />

        <div className="flex items-center gap-2 bg-[#FFFFFF] dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] focus-within:border-[#1A1B1E] focus-within:ring-3 focus-within:ring-[#1A1B1E]/10 dark:focus-within:border-[#F4F5F7] dark:focus-within:ring-[#F4F5F7]/15 rounded-full pl-4 pr-2 h-12 shrink-0 transition-all shadow-xs">
          <Search className="w-4 h-4 text-[#9CA3AF] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              enabledModules.dashboardDrafts
                ? 'Buscar transações, tarefas, eventos ou rascunhos...'
                : 'Buscar transações, tarefas ou eventos...'
            }
            className="flex-1 bg-transparent text-sm text-[#1A1B1E] dark:text-[#F4F5F7] placeholder-[#9CA3AF] focus:outline-none min-w-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="pressable w-9 h-9 rounded-full flex items-center justify-center text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca"
            className="pressable w-9 h-9 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#1A1B1E] dark:text-[#A1A6B3] dark:hover:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto space-y-1.5 min-h-[150px]">
          {!query.trim() ? (
            <div className="py-10 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-[#FAF2E4] dark:bg-[#231D16] text-[#8C5E22] dark:text-[#E2C8A0] mx-auto flex items-center justify-center">
                <Search className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-balance text-[#1A1B1E] dark:text-[#F4F5F7]">
                Busca unificada em todo o aparelho
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] max-w-xs mx-auto leading-relaxed">
                Digite uma palavra-chave para filtrar finanças, agenda, tarefas e rascunhos.
              </p>
            </div>
          ) : results.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#F2F3F5] dark:bg-[#24272E] text-[#9CA3AF] mx-auto flex items-center justify-center">
                <Search className="w-5 h-5" />
              </div>
              <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3]">
                Nenhum resultado encontrado para “{query.trim()}”.
              </p>
            </div>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  hapticSelection();
                  onNavigateTab(hit.targetTab);
                  onClose();
                }}
                className="pressable w-full min-h-[56px] text-left px-3 py-2.5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2D35] bg-[#FFFFFF] dark:bg-[#1A1C21] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#F7F8FA] dark:bg-[#111215] border border-[#E5E7EB] dark:border-[#2A2D35] flex items-center justify-center shrink-0">
                    {renderGroupIcon(hit.group)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                      {hit.title}
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A6B3] truncate">
                      {hit.subtitle}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {hit.badge && (
                    <span className="text-xs font-semibold font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3]">
                      {hit.badge}
                    </span>
                  )}
                  <ArrowRight className="w-4 h-4 text-[#9CA3AF]" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
