import { Capacitor } from '@capacitor/core';
import { FinanceCategory, Transaction } from '../types';
import { extractReceiptTextOffline, parseReceiptOcrText } from './offlineReceiptOcr';
import { lookupNfceFromQrOrKey } from './nfceSefazLookupService';
import { extractNfceFallbackFromOcrText, NfceParsedReceipt } from './nfceSefazParser';
import { getConfiguredAppServerUrl } from '../utils/appServerUrl';
import { formatLocalDateIso } from '../utils/dateUtils';

export interface ParsedReceiptData {
  title: string;
  amount: number;
  date: string;
  category: FinanceCategory;
  paymentMethod?: Transaction['paymentMethod'];
  notes?: string;
}

export interface ReceiptScanDiagnostics {
  timestamp: string;
  platform: string;
  endpoint: string;
  httpStatus?: number;
  errorCode?: string;
  serverResponseSnippet?: string;
  serverErrorSummary: string;
  offlineAttempted: boolean;
  offlineEngine?: 'android-mlkit' | 'web-tesseract';
  offlineStatus: 'not_needed' | 'success' | 'no_data' | 'failed';
  offlineDetail?: string;
}

export interface ReceiptScanResult {
  data: ParsedReceiptData;
  source: 'ai' | 'offline_ocr' | 'sefaz_qr' | 'pix_qr';
  diagnostics: ReceiptScanDiagnostics;
  sefazMeta?: Pick<
    NfceParsedReceipt,
    'sefazUrl' | 'sourceStatus' | 'cnpj' | 'captchaBlocked' | 'cnaeDescription'
  >;
}

export class ReceiptScanError extends Error {
  diagnostics: ReceiptScanDiagnostics;

  constructor(message: string, diagnostics: ReceiptScanDiagnostics) {
    super(message);
    this.name = 'ReceiptScanError';
    this.diagnostics = diagnostics;
  }
}

const SERVER_TIMEOUT_MS = 16000;
const MAX_UPLOAD_DIMENSION = 1600;

let endpoint404InSession = false;

export interface ScanReceiptOptions {
  forceServerRetry?: boolean;
}

function sanitizeSnippet(raw: string): string {
  const withoutHtml = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return withoutHtml.slice(0, 240);
}

function getPlatformLabel(): string {
  if (Capacitor.isNativePlatform()) {
    return `App Nativo (${Capacitor.getPlatform()})`;
  }
  return typeof window !== 'undefined' ? `Web (${window.location.origin})` : 'Web';
}

export function formatDiagnosticsReport(diag: ReceiptScanDiagnostics): string {
  const lines = [
    '=== Relatório de Leitura de Nota Fiscal ===',
    `Data/Hora: ${new Date(diag.timestamp).toLocaleString('pt-BR')}`,
    `Plataforma: ${diag.platform}`,
    `Endpoint: ${diag.endpoint}`,
    `Status HTTP: ${diag.httpStatus !== undefined ? String(diag.httpStatus) : 'Sem resposta HTTP'}`,
    diag.errorCode ? `Código: ${diag.errorCode}` : null,
    `Motivo (Servidor): ${diag.serverErrorSummary}`,
    diag.serverResponseSnippet ? `Trecho da resposta: ${diag.serverResponseSnippet}` : null,
    `OCR Offline acionado: ${diag.offlineAttempted ? 'Sim' : 'Não'}`,
    diag.offlineEngine ? `Motor OCR Offline: ${diag.offlineEngine}` : null,
    `Resultado OCR Offline: ${diag.offlineStatus}`,
    diag.offlineDetail ? `Detalhe OCR Offline: ${diag.offlineDetail}` : null,
  ].filter(Boolean);

  return lines.join('\n');
}

function sanitizeParsedReceiptData(data: Partial<ParsedReceiptData>): ParsedReceiptData {
  const amount =
    typeof data.amount === 'number'
      ? data.amount
      : Number.parseFloat(String(data.amount || '0')) || 0;
  const title = (data.title || 'Compra Nota Fiscal').trim();
  const date =
    data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
      ? data.date
      : formatLocalDateIso();

  const validCategories: FinanceCategory[] = [
    'moradia',
    'alimentacao',
    'transporte',
    'saude',
    'educacao',
    'lazer',
    'outros',
    'salario',
    'investimentos',
    'freelance',
  ];
  const category: FinanceCategory = validCategories.includes(data.category as FinanceCategory)
    ? (data.category as FinanceCategory)
    : 'alimentacao';

  const validPayments = ['pix', 'cartao_credito', 'cartao_debito', 'dinheiro', 'transferencia'];
  const paymentMethod = validPayments.includes(data.paymentMethod || '')
    ? data.paymentMethod
    : 'cartao_credito';

  return {
    title,
    amount,
    date,
    category,
    paymentMethod,
    notes: data.notes || '',
  };
}

/**
 * Sends receipt image to Gemini server endpoint, capturing diagnostics and
 * automatically falling back to on-device Offline OCR if the server fails.
 */
export async function scanReceiptWithAI(
  file: File,
  options: ScanReceiptOptions = {}
): Promise<ReceiptScanResult> {
  const prepared = await prepareReceiptImage(file);

  const isNativeContainer =
    Capacitor.isNativePlatform() ||
    (typeof window !== 'undefined' &&
      (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:'));

  const configuredBaseUrl = getConfiguredAppServerUrl();
  const hasRemoteServer = Boolean(configuredBaseUrl) || !isNativeContainer;
  const endpoint = configuredBaseUrl
    ? `${configuredBaseUrl}/api/gemini/parse-receipt`
    : '/api/gemini/parse-receipt';
  const resolvedEndpoint = !hasRemoteServer
    ? 'offline-local (sem servidor externo configurado)'
    : endpoint.startsWith('http') || typeof window === 'undefined'
    ? endpoint
    : `${window.location.origin}${endpoint}`;

  const diagnostics: ReceiptScanDiagnostics = {
    timestamp: new Date().toISOString(),
    platform: getPlatformLabel(),
    endpoint: resolvedEndpoint,
    serverErrorSummary: '',
    offlineAttempted: false,
    offlineStatus: 'not_needed',
  };

  if (options.forceServerRetry) {
    endpoint404InSession = false;
  }

  let serverFailedMessage = '';

  if (!hasRemoteServer) {
    diagnostics.errorCode = 'SERVER_URL_NOT_CONFIGURED';
    serverFailedMessage =
      'Nenhum servidor externo de IA vinculado (leitura offline no aparelho ativa).';
  } else if (endpoint404InSession) {
    diagnostics.httpStatus = 404;
    diagnostics.errorCode = 'ENDPOINT_NOT_FOUND';
    serverFailedMessage =
      'O servidor de leitura por IA não respondeu neste endereço (HTTP 404).';
  } else {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SERVER_TIMEOUT_MS);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageBase64: prepared.dataUrl,
          mimeType: prepared.mimeType,
        }),
        signal: controller.signal,
      });

      diagnostics.httpStatus = res.status;
      const rawBody = await res.text().catch(() => '');
      const contentType = res.headers.get('content-type') || '';

      if (res.ok && contentType.includes('application/json')) {
        const jsonData = JSON.parse(rawBody || '{}');
        diagnostics.serverErrorSummary = 'OK';
        return {
          data: sanitizeParsedReceiptData(jsonData),
          source: 'ai',
          diagnostics,
        };
      }

      if (rawBody) {
        diagnostics.serverResponseSnippet = sanitizeSnippet(rawBody);
      }

      let parsedErrorMsg = '';
      if (rawBody.trim().startsWith('{')) {
        try {
          const parsedErr = JSON.parse(rawBody);
          parsedErrorMsg = typeof parsedErr?.error === 'string' ? parsedErr.error : '';
        } catch {
          // ignore JSON parse failure
        }
      }

      if (res.status === 404) {
        endpoint404InSession = true;
        diagnostics.errorCode = 'ENDPOINT_NOT_FOUND';
        serverFailedMessage =
          'O servidor de leitura por IA não respondeu neste endereço (HTTP 404).';
      } else if (
        res.status === 302 ||
        res.status === 401 ||
        res.status === 403 ||
        contentType.includes('text/html')
      ) {
        diagnostics.errorCode = 'AUTH_OR_HTML_RESPONSE';
        serverFailedMessage =
          'O servidor exigiu autenticação ou retornou página HTML em vez de JSON.';
      } else if (
        res.status === 503 ||
        parsedErrorMsg.includes('"code":503') ||
        parsedErrorMsg.includes('UNAVAILABLE') ||
        parsedErrorMsg.toLowerCase().includes('high demand')
      ) {
        diagnostics.errorCode = 'MODEL_UNAVAILABLE_503';
        serverFailedMessage =
          'O serviço de leitura por IA está com alta demanda no momento (503).';
      } else if (res.status === 429 || parsedErrorMsg.includes('RESOURCE_EXHAUSTED')) {
        diagnostics.errorCode = 'RATE_LIMIT_429';
        serverFailedMessage = 'Limite temporário de leituras atingido na IA (429).';
      } else if (parsedErrorMsg && !parsedErrorMsg.trim().startsWith('{')) {
        diagnostics.errorCode = `HTTP_${res.status}`;
        serverFailedMessage = parsedErrorMsg;
      } else {
        diagnostics.errorCode = `HTTP_${res.status}`;
        serverFailedMessage = `Falha na resposta do servidor (HTTP ${res.status}).`;
      }
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      diagnostics.errorCode = isAbort ? 'TIMEOUT' : 'NETWORK_ERROR';
      diagnostics.serverResponseSnippet = err?.message ? sanitizeSnippet(String(err.message)) : '';
      serverFailedMessage = isAbort
        ? 'Tempo limite esgotado ao aguardar resposta do servidor de IA.'
        : 'Sem conexão com o servidor de leitura por IA.';
    } finally {
      clearTimeout(timeoutId);
    }
  }

  diagnostics.serverErrorSummary = serverFailedMessage;

  // Contingency Step: Run on-device Offline OCR + QR Code recognition automatically
  diagnostics.offlineAttempted = true;
  try {
    const ocr = await extractReceiptTextOffline(prepared.dataUrl);
    diagnostics.offlineEngine = ocr.engine;

    const parsedOffline = parseReceiptOcrText(ocr.text);
    const qr = ocr.qrParsed;
    const ocrNfceFallback = extractNfceFallbackFromOcrText(ocr.text);
    const nfceLookupTarget =
      (qr?.kind === 'nfce' && ocr.qrCodes?.[0]) || ocrNfceFallback.accessKey || '';

    if (
      nfceLookupTarget &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      try {
        const sefazData = await lookupNfceFromQrOrKey(nfceLookupTarget);
        if (
          sefazData &&
          (sefazData.sourceStatus === 'sefaz_full' ||
            sefazData.sourceStatus === 'sefaz_partial_cnpj' ||
            sefazData.sourceStatus === 'cnpj_only')
        ) {
          diagnostics.offlineStatus = 'success';
          diagnostics.offlineDetail = `NFC-e consultada (${sefazData.sourceStatus})`;
          const resolvedAmount =
            sefazData.amount > 0 ? sefazData.amount : parsedOffline?.amount || 0;
          const resolvedDate =
            sefazData.sourceStatus === 'sefaz_full' && sefazData.date
              ? sefazData.date
              : parsedOffline?.date || sefazData.date || formatLocalDateIso();
          const resolvedPayment =
            sefazData.sourceStatus === 'sefaz_full'
              ? sefazData.paymentMethod
              : parsedOffline?.paymentMethod || sefazData.paymentMethod || 'cartao_credito';

          return {
            data: sanitizeParsedReceiptData({
              title: sefazData.title || parsedOffline?.title || 'Compra Nota Fiscal',
              amount: resolvedAmount,
              date: resolvedDate,
              category:
                sefazData.category !== 'outros'
                  ? sefazData.category
                  : parsedOffline?.category || 'alimentacao',
              paymentMethod: resolvedPayment,
              notes: sefazData.notes || parsedOffline?.notes || '',
            }),
            source: 'sefaz_qr',
            diagnostics,
            sefazMeta: {
              sefazUrl: sefazData.sefazUrl,
              sourceStatus: sefazData.sourceStatus,
              cnpj: sefazData.cnpj,
              captchaBlocked: sefazData.captchaBlocked,
              cnaeDescription: sefazData.cnaeDescription,
            },
          };
        }
      } catch {
        // Fall through to pure offline OCR merge below
      }
    }

    if (parsedOffline || (qr && (qr.amount || qr.title || qr.accessKey))) {
      const mergedTitle =
        parsedOffline?.title && parsedOffline.title !== 'Compra Nota Fiscal'
          ? parsedOffline.title
          : qr?.title || parsedOffline?.title || 'Compra Nota Fiscal';
      const mergedAmount =
        qr?.amount && qr.amount > 0
          ? qr.amount
          : parsedOffline?.amount || 0;
      const mergedDate = qr?.date || parsedOffline?.date || formatLocalDateIso();
      const mergedNotes = [qr?.notes, parsedOffline?.notes].filter(Boolean).join(' · ');

      diagnostics.offlineStatus = 'success';
      diagnostics.offlineDetail = [
        `${ocr.text.length} caracteres extraídos localmente`,
        qr ? `QR Code ${qr.kind.toUpperCase()} detectado` : null,
      ]
        .filter(Boolean)
        .join(' · ');

      return {
        data: sanitizeParsedReceiptData({
          title: mergedTitle,
          amount: mergedAmount,
          date: mergedDate,
          category: parsedOffline?.category || 'alimentacao',
          paymentMethod: qr?.paymentMethod || parsedOffline?.paymentMethod || 'cartao_credito',
          notes: mergedNotes,
        }),
        source: 'offline_ocr',
        diagnostics,
      };
    }

    diagnostics.offlineStatus = 'no_data';
    diagnostics.offlineDetail = ocr.text
      ? `Texto insuficiente (${ocr.text.length} caracteres)`
      : 'Nenhum texto ou QR Code legível encontrado na foto';
  } catch (ocrErr: any) {
    diagnostics.offlineStatus = 'failed';
    diagnostics.offlineDetail = ocrErr?.message
      ? sanitizeSnippet(String(ocrErr.message))
      : 'Falha no motor OCR';
  }

  const combinedMessage =
    diagnostics.offlineStatus === 'no_data'
      ? `${serverFailedMessage} O OCR offline também não encontrou texto legível na foto.`
      : `${serverFailedMessage} A leitura offline de contingência não pôde processar esta imagem.`;

  throw new ReceiptScanError(combinedMessage, diagnostics);
}

function normalizeClientImageMime(rawMime: string): string {
  const lower = String(rawMime || '').toLowerCase().trim();
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  return lower || 'image/jpeg';
}

async function prepareReceiptImage(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const originalDataUrl = await fileToBase64(file);
  const originalMime = normalizeClientImageMime(file.type);
  const hasStandardDataPrefix =
    /^data:image\/(jpeg|png|webp);base64,/i.test(originalDataUrl);

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { dataUrl: originalDataUrl, mimeType: originalMime };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Image load failed'));
      element.src = originalDataUrl;
    });

    const maxSide = Math.max(img.width, img.height);
    const isStandardDirect =
      hasStandardDataPrefix &&
      (originalMime === 'image/jpeg' || originalMime === 'image/png' || originalMime === 'image/webp');

    if (isStandardDirect && maxSide <= MAX_UPLOAD_DIMENSION && file.size <= 700 * 1024) {
      return { dataUrl: originalDataUrl, mimeType: originalMime };
    }

    const scale = maxSide > MAX_UPLOAD_DIMENSION ? MAX_UPLOAD_DIMENSION / maxSide : 1;
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: originalDataUrl, mimeType: originalMime };
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const compressedUrl = canvas.toDataURL('image/jpeg', 0.88);
    if (!compressedUrl || compressedUrl === 'data:,') {
      return { dataUrl: originalDataUrl, mimeType: originalMime };
    }

    if (!isStandardDirect || compressedUrl.length < originalDataUrl.length || maxSide > MAX_UPLOAD_DIMENSION) {
      return { dataUrl: compressedUrl, mimeType: 'image/jpeg' };
    }
    return { dataUrl: originalDataUrl, mimeType: originalMime };
  } catch {
    return { dataUrl: originalDataUrl, mimeType: originalMime };
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result);
    };
    reader.onerror = (error) => reject(error);
  });
}
