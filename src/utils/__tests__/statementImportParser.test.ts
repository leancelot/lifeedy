import { describe, expect, it } from 'vitest';
import {
  decodeStatementFileBuffer,
  markStatementDuplicates,
  parseCsvStatement,
  parseOfxStatement,
  parseStatementContent,
} from '../statementImportParser';
import { Transaction } from '../../types';

describe('statementImportParser', () => {
  it('interpreta OFX SGML (sem tags de fechamento) identificando banco, data, valor e meio de pagamento', () => {
    const ofxSgml = `
OFXHEADER:100
DATA:OFXSGML
<OFX>
<BANKMSGSRSV1>
<STMTTRNRS>
<STMTRS>
<BANKACCTFROM>
<BANKID>0260
<ORG>NU PAGAMENTOS
</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261114120000[-3:BRT]
<TRNAMT>-89.90
<FITID>abc-1
<MEMO>Pix enviado Supermercado Central
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261115
<TRNAMT>3500.00
<FITID>abc-2
<MEMO>Salario Empresa LTDA
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

    const res = parseStatementContent(ofxSgml, 'extrato.ofx');
    expect(res.format).toBe('ofx');
    expect(res.error).toBeUndefined();
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toMatchObject({
      date: '2026-11-14',
      amount: 89.9,
      type: 'despesa',
      paymentMethod: 'pix',
      category: 'alimentacao',
    });
    expect(res.items[1]).toMatchObject({
      date: '2026-11-15',
      amount: 3500,
      type: 'receita',
      category: 'salario',
    });
  });

  it('interpreta OFX XML com tags fechadas corretamente', () => {
    const ofxXml = `
<OFX>
  <BANKTRANLIST>
    <STMTTRN>
      <TRNTYPE>DEBIT</TRNTYPE>
      <DTPOSTED>20261118</DTPOSTED>
      <TRNAMT>-42.50</TRNAMT>
      <NAME>Uber *Trip</NAME>
    </STMTTRN>
  </BANKTRANLIST>
</OFX>`;
    const res = parseOfxStatement(ofxXml);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].title).toBe('Uber *Trip');
    expect(res.items[0].category).toBe('transporte');
    expect(res.items[0].amount).toBe(42.5);
  });

  it('interpreta CSV brasileiro com ponto-e-vírgula, formato R$ 1.234,56 e ignora linhas de saldo', () => {
    const csvBr = [
      'Data;Descrição;Valor',
      '10/11/2026;Saldo Anterior;1000,00',
      '12/11/2026;Compra Farmácia Droga Raia;-145,80',
      '15/11/2026;Recebimento Pix Cliente;"1.250,50"',
    ].join('\n');

    const res = parseCsvStatement(csvBr);
    expect(res.format).toBe('csv');
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toMatchObject({
      date: '2026-11-12',
      amount: 145.8,
      type: 'despesa',
      category: 'saude',
    });
    expect(res.items[1]).toMatchObject({
      date: '2026-11-15',
      amount: 1250.5,
      type: 'receita',
      paymentMethod: 'pix',
    });
  });

  it('faz fallback para windows-1252 quando arquivo contém acentos fora de UTF-8', async () => {
    // "Café" in ISO-8859-1 / Windows-1252: 0x43 0x61 0x66 0xE9
    const bytes = new Uint8Array([0x43, 0x61, 0x66, 0xe9]);
    const decoded = await decodeStatementFileBuffer(bytes.buffer);
    expect(decoded).toBe('Café');
  });

  it('marca possíveis duplicatas com base em tipo, valor exato e janela de ±1 dia', () => {
    const existing: Transaction[] = [
      {
        id: 'tx-exist',
        type: 'despesa',
        title: 'Mercado Extra',
        amount: 89.9,
        category: 'alimentacao',
        date: '2026-11-14',
      },
    ];
    const parsed = parseCsvStatement('Data,Title,Amount\n2026-11-15,EXTRA Hiper,-89.90\n2026-11-15,Padaria,-12.00');
    const marked = markStatementDuplicates(parsed.items, existing);
    expect(marked[0].isDuplicate).toBe(true);
    expect(marked[0].selected).toBe(false);
    expect(marked[1].isDuplicate).toBe(false);
    expect(marked[1].selected).toBe(true);
  });
});
