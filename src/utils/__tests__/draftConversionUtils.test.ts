import { describe, expect, it } from 'vitest';
import {
  buildDraftSummaryNote,
  extractAmountFromDraftText,
  formatDraftForClipboard,
  formatDraftScheduledLabel,
  getDraftColorMeta,
  guessFinanceCategoryFromText,
  matchesDraftSearch,
  normalizeDraftColor,
} from '../draftConversionUtils';
import { DraftNote } from '../../types';

describe('draftConversionUtils', () => {
  it('extracts Brazilian currency amounts and ignores dates and times', () => {
    expect(extractAmountFromDraftText('17/11 às 14:30 - Mercado R$ 145,90')).toBe(145.9);
    expect(extractAmountFromDraftText('Conta de luz 1.250,45 vencimento 20/11')).toBe(1250.45);
    expect(extractAmountFromDraftText('Uber para reunião 32.50')).toBe(32.5);
    expect(extractAmountFromDraftText('Reunião dia 12/11 às 10:30')).toBeNull();
  });

  it('guesses appropriate finance categories from Portuguese keywords', () => {
    expect(guessFinanceCategoryFromText('Almoço no restaurante')).toBe('alimentacao');
    expect(guessFinanceCategoryFromText('Uber aeroporto')).toBe('transporte');
    expect(guessFinanceCategoryFromText('Farmácia remédio')).toBe('saude');
    expect(guessFinanceCategoryFromText('Aluguel apartamento')).toBe('moradia');
    expect(guessFinanceCategoryFromText('Item genérico')).toBe('outros');
  });

  it('matches draft search across title, content, and checklist items', () => {
    const draft: DraftNote = {
      id: 'd1',
      title: 'Compras da semana',
      content: 'Passar na padaria',
      kind: 'list',
      checklistItems: [
        { id: 'c1', text: 'Café em grão', completed: false },
        { id: 'c2', text: 'Leite', completed: true },
      ],
      updatedAt: '2026-11-17T10:00:00Z',
    };

    expect(matchesDraftSearch(draft, 'compras')).toBe(true);
    expect(matchesDraftSearch(draft, 'padaria')).toBe(true);
    expect(matchesDraftSearch(draft, 'café')).toBe(true);
    expect(matchesDraftSearch(draft, 'farmácia')).toBe(false);
  });

  it('builds clean summary title and notes from draft', () => {
    const draft: DraftNote = {
      id: 'd2',
      title: 'Mercado',
      content: 'Levar sacola reutilizável',
      checklistItems: [{ id: 'c1', text: 'Arroz', completed: false }],
      updatedAt: '2026-11-17T10:00:00Z',
    };
    const res = buildDraftSummaryNote(draft);
    expect(res.title).toBe('Mercado');
    expect(res.notes).toContain('Levar sacola reutilizável');
    expect(res.notes).toContain('[ ] Arroz');
  });

  it('formats draft with title, scheduled date, content, and checklist for clipboard copy', () => {
    const draft: DraftNote = {
      id: 'd3',
      title: 'Lista de viagem',
      content: 'Separar na véspera',
      scheduledDate: '2026-12-10',
      checklistItems: [
        { id: '1', text: 'Passaporte', completed: true },
        { id: '2', text: 'Carregador', completed: false },
      ],
      updatedAt: '2026-12-01T10:00:00Z',
    };

    const copied = formatDraftForClipboard(draft);
    expect(copied).toContain('Lista de viagem');
    expect(copied).toContain('Agenda: 10/12/2026');
    expect(copied).toContain('Separar na véspera');
    expect(copied).toContain('[x] Passaporte');
    expect(copied).toContain('[ ] Carregador');
  });

  it('formats scheduled draft labels relative to today and normalizes subtle colors', () => {
    expect(formatDraftScheduledLabel('2026-12-02', '2026-12-02')).toBe('Hoje');
    expect(formatDraftScheduledLabel('2026-12-03', '2026-12-02')).toBe('Amanhã');
    expect(formatDraftScheduledLabel('2026-12-01', '2026-12-02')).toBe('Ontem');
    expect(formatDraftScheduledLabel(undefined, '2026-12-02')).toBeNull();

    expect(normalizeDraftColor('sage')).toBe('sage');
    expect(normalizeDraftColor('unknown')).toBe('default');
    expect(getDraftColorMeta('amber').id).toBe('amber');
    expect(getDraftColorMeta(undefined, true).cardClass).toContain('#F8EFE2');
  });
});
