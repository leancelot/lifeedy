import { describe, expect, it } from 'vitest';
import {
  detectBankNameFromText,
  extractBRLAmount,
  parseBankNotificationText,
} from '../bankNotificationParser';

describe('bankNotificationParser', () => {
  it('extrai corretamente valores brasileiros ignorando final de cartão e horários', () => {
    expect(
      extractBRLAmount('Compra aprovada no cartão final 4821 em 14/11 às 18:30 de R$ 1.250,90')
    ).toBe(1250.9);
    expect(extractBRLAmount('Pix enviado no valor de 84,50 para Padaria')).toBe(84.5);
    expect(extractBRLAmount('Seu cartão terminado em 9012 teve compra de 45,00')).toBe(45);
  });

  it('identifica bancos brasileiros conhecidos', () => {
    expect(detectBankNameFromText('Nubank: Compra aprovada')).toBe('Nubank');
    expect(detectBankNameFromText('Banco Inter - Pix recebido')).toBe('Banco Inter');
    expect(detectBankNameFromText('Itaú Unibanco: Compra no crédito')).toBe('Itaú');
    expect(detectBankNameFromText('Notificação do Mercado Pago')).toBe('Mercado Pago');
  });

  it('interpreta compra aprovada no cartão de crédito com estabelecimento e categoria', () => {
    const parsed = parseBankNotificationText({
      title: 'Compra aprovada',
      rawText: 'Nubank: Compra no crédito aprovada de R$ 134,80 em SUPERMERCADO EXTRA em 14/11/2026.',
      timestamp: new Date('2026-11-14T15:00:00Z').getTime(),
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('despesa');
    expect(parsed?.amount).toBe(134.8);
    expect(parsed?.bankName).toBe('Nubank');
    expect(parsed?.paymentMethod).toBe('cartao_credito');
    expect(parsed?.category).toBe('alimentacao');
    expect(parsed?.title).toContain('SUPERMERCADO EXTRA');
    expect(parsed?.date).toBe('2026-11-14');
  });

  it('interpreta Pix recebido e estorno como receita', () => {
    const pix = parseBankNotificationText({
      rawText: 'Banco Inter: Você recebeu um Pix de R$ 450,00 de Maria Silva.',
      timestamp: new Date('2026-11-14T12:00:00Z').getTime(),
    });

    expect(pix).not.toBeNull();
    expect(pix?.type).toBe('receita');
    expect(pix?.amount).toBe(450);
    expect(pix?.paymentMethod).toBe('pix');
    expect(pix?.title).toBe('Recebido de Maria Silva');

    const refund = parseBankNotificationText({
      rawText: 'Nubank: Estorno aprovado de R$ 79,90 em Amazon.',
    });
    expect(refund?.type).toBe('receita');
    expect(refund?.amount).toBe(79.9);
  });

  it('descarta notificações de segurança, OTP, faturas fechadas e promoções', () => {
    expect(
      parseBankNotificationText({
        rawText: 'Seu código de verificação OTP é 482910. Não compartilhe.',
      })
    ).toBeNull();

    expect(
      parseBankNotificationText({
        rawText: 'Sua fatura fechada de R$ 1.890,00 vence em 20/11.',
      })
    ).toBeNull();

    expect(
      parseBankNotificationText({
        rawText: 'Empréstimo pré-aprovado de R$ 15.000,00 disponível no app!',
      })
    ).toBeNull();
  });

  it('gera assinaturas idênticas para notificações duplicadas dentro da janela', () => {
    const first = parseBankNotificationText({
      rawText: 'Itaú: Compra aprovada no débito de R$ 28,00 em Uber em 14/11/2026.',
    });
    const duplicate = parseBankNotificationText({
      rawText: 'Itaú: Compra aprovada no débito de R$ 28,00 em Uber em 14/11/2026.',
    });

    expect(first?.signature).toBeTruthy();
    expect(first?.signature).toBe(duplicate?.signature);
  });

  it('reconhece pagamentos por aproximação do Google Wallet e Samsung Wallet sem verbos explícitos', () => {
    const wallet = parseBankNotificationText({
      title: 'Padaria Central',
      rawText: 'R$ 24,50 com Visa •••• 1234',
      bankName: 'Google Wallet',
      sourceKind: 'wallet',
      timestamp: new Date('2026-11-23T10:30:00Z').getTime(),
    });

    expect(wallet).not.toBeNull();
    expect(wallet?.bankName).toBe('Google Wallet');
    expect(wallet?.sourceKind).toBe('wallet');
    expect(wallet?.type).toBe('despesa');
    expect(wallet?.amount).toBe(24.5);
    expect(wallet?.title).toBe('Padaria Central');
    expect(wallet?.category).toBe('alimentacao');
    expect(wallet?.paymentMethod).toBe('cartao_credito');
  });

  it('reconhece formatos compactos de SMS bancário brasileiro e ignora números de telefone/NSU', () => {
    const caixaSms = parseBankNotificationText({
      title: '+55 11 98765-4321',
      rawText: 'CAIXA: Compra aprovada R$62,40 MERCADO BOM DIA 23/11 NSU 482910',
      bankName: 'Mensagens (SMS)',
      sourceKind: 'sms',
      timestamp: new Date('2026-11-23T11:00:00Z').getTime(),
    });

    expect(caixaSms).not.toBeNull();
    expect(caixaSms?.bankName).toBe('Caixa');
    expect(caixaSms?.sourceKind).toBe('sms');
    expect(caixaSms?.amount).toBe(62.4);
    expect(caixaSms?.title).toContain('MERCADO BOM DIA');
    expect(caixaSms?.category).toBe('alimentacao');

    const bbSms = parseBankNotificationText({
      rawText: 'BB: Compra a vista no cartao Visa xxxx 9876 de BRL 145,00 em POSTO SHELL',
      bankName: 'Mensagens (SMS)',
      sourceKind: 'sms',
    });

    expect(bbSms).not.toBeNull();
    expect(bbSms?.bankName).toBe('Banco do Brasil');
    expect(bbSms?.amount).toBe(145);
    expect(bbSms?.category).toBe('transporte');
  });

  it('reconhece mensagens programadas e faturas apenas quando includeScheduledMessages está ativo', () => {
    const refTs = new Date('2026-12-28T10:00:00Z').getTime();

    const blocked = parseBankNotificationText({
      rawText: 'Nubank: Pix agendado de R$ 450,00 para Condominio para 05/01',
      timestamp: refTs,
      includeScheduledMessages: false,
    });
    expect(blocked).toBeNull();

    const scheduledPix = parseBankNotificationText({
      rawText: 'Nubank: Pix agendado de R$ 450,00 para Condominio para 05/01',
      timestamp: refTs,
      includeScheduledMessages: true,
    });
    expect(scheduledPix).not.toBeNull();
    expect(scheduledPix?.isScheduled).toBe(true);
    expect(scheduledPix?.amount).toBe(450);
    expect(scheduledPix?.date).toBe('2027-01-05');
    expect(scheduledPix?.scheduledLabel).toBe('Agendado para 05/01');

    const executedScheduled = parseBankNotificationText({
      rawText: 'Itaú: Pagamento agendado realizado de R$ 310,00 para Energia Enel',
      timestamp: refTs,
      includeScheduledMessages: true,
    });
    expect(executedScheduled).not.toBeNull();
    expect(executedScheduled?.isScheduled).toBeUndefined();
    expect(executedScheduled?.amount).toBe(310);
  });

  it('reconhece InfinitePay e classifica cashback (1,5%) como receita priorizando o valor do retorno', () => {
    expect(detectBankNameFromText('InfinitePay: Retorno na conta')).toBe('InfinitePay');
    expect(detectBankNameFromText('CloudWalk InfinitePay')).toBe('InfinitePay');

    const cashbackWithPurchase = parseBankNotificationText({
      title: 'Cashback recebido',
      rawText: 'InfinitePay: Você ganhou R$ 1,50 de cashback pela sua compra de R$ 100,00 em Farmácia Central.',
      bankName: 'InfinitePay',
    });

    expect(cashbackWithPurchase).not.toBeNull();
    expect(cashbackWithPurchase?.bankName).toBe('InfinitePay');
    expect(cashbackWithPurchase?.type).toBe('receita');
    expect(cashbackWithPurchase?.amount).toBe(1.5);
    expect(cashbackWithPurchase?.title).toContain('Cashback');

    const cashbackRateMsg = parseBankNotificationText({
      rawText: 'InfinitePay • Cashback de 1,5% creditado: R$ 3,75',
    });
    expect(cashbackRateMsg).not.toBeNull();
    expect(cashbackRateMsg?.bankName).toBe('InfinitePay');
    expect(cashbackRateMsg?.type).toBe('receita');
    expect(cashbackRateMsg?.amount).toBe(3.75);

    const purchaseMentioningRate = parseBankNotificationText({
      rawText: 'InfinitePay: Compra aprovada de R$ 100,00 em Padaria (1,5% de cashback)',
      bankName: 'InfinitePay',
    });
    expect(purchaseMentioningRate).not.toBeNull();
    expect(purchaseMentioningRate?.type).toBe('despesa');
    expect(purchaseMentioningRate?.amount).toBe(100);

    const promoCashback = parseBankNotificationText({
      rawText: 'InfinitePay: Ganhe até 5% de cashback (R$ 50,00) indicando amigos! Aproveite já',
    });
    expect(promoCashback).toBeNull();
  });
});
