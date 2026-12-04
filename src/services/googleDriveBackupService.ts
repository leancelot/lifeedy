import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { getConfiguredAppServerUrl } from '../utils/appServerUrl';

export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
] as const;

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  ...GOOGLE_CALENDAR_SCOPES,
] as const;
export const DRIVE_BACKUP_FILE_NAME = 'Lifeedy_Backup.lifeedy';
export const DRIVE_BACKUP_APP_TAG = 'lifeedy';
export const DRIVE_BACKUP_FORMAT_TAG = 'lifeedy-encrypted-backup';
export const MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX = 'com.vidaorganizada.app://google-auth';

export interface GoogleAccountProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export interface DriveBackupFileMeta {
  id: string;
  name: string;
  modifiedTime: string;
  size: number;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'A sessão do Google Drive expirou. Reconecte sua conta Google.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

let cachedFirebaseApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedAccessToken: string | null = null;
let nativeBridgeProfile: GoogleAccountProfile | null = null;
let isSigningIn = false;

export function getFirebaseAuthInstance(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedFirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  cachedAuth = getAuth(cachedFirebaseApp);
  return cachedAuth;
}

export function createGoogleDriveAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export function toGoogleAccountProfile(user: User): GoogleAccountProfile {
  return {
    uid: user.uid,
    displayName: user.displayName || null,
    email: user.email || null,
    photoURL: user.photoURL || null,
  };
}

function generateRandomNonce(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function parseMobileGoogleAuthCallbackUrl(
  rawUrl: string,
  expectedNonce: string
): {
  ok: boolean;
  profile?: GoogleAccountProfile;
  accessToken?: string;
  error?: string;
} | null {
  if (!rawUrl || !rawUrl.startsWith(MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX)) {
    return null;
  }

  const hashIdx = rawUrl.indexOf('#');
  const queryIdx = rawUrl.indexOf('?');
  const paramString =
    hashIdx >= 0
      ? rawUrl.slice(hashIdx + 1)
      : queryIdx >= 0
      ? rawUrl.slice(queryIdx + 1)
      : '';

  const params = new URLSearchParams(paramString);
  const returnedNonce = params.get('nonce') || '';
  if (!expectedNonce || returnedNonce !== expectedNonce) {
    return {
      ok: false,
      error: 'Retorno de autenticação Google inválido ou expirado. Tente novamente.',
    };
  }

  const returnedError = params.get('error');
  if (returnedError) {
    return {
      ok: false,
      error: returnedError,
    };
  }

  const accessToken = (params.get('access_token') || '').trim();
  const uid = (params.get('uid') || '').trim();
  if (!accessToken || !uid) {
    return {
      ok: false,
      error: 'O Google não retornou a autorização de acesso ao Google Drive.',
    };
  }

  return {
    ok: true,
    accessToken,
    profile: {
      uid,
      displayName: params.get('name') || null,
      email: params.get('email') || null,
      photoURL: params.get('photo') || null,
    },
  };
}

export function mapGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : '';
  const currentHost =
    typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Login cancelado antes de concluir a autenticação com o Google.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem conexão com a internet para autenticar com o Google.';
  }
  if (
    code === 'auth/unauthorized-domain' ||
    code === 'auth/bad-request' ||
    /requested action is invalid|unauthorized-domain/i.test(msg)
  ) {
    const hostInfo = currentHost ? ` (${currentHost})` : '';
    return `O domínio atual${hostInfo} não está autorizado no Firebase Authentication. Abra pela URL oficial publicada ou adicione "${currentHost || 'localhost'}" em Authentication > Settings > Authorized domains no Firebase Console.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'O provedor de login Google precisa estar ativo no Firebase Authentication.';
  }
  return msg || 'Não foi possível concluir o login com o Google.';
}

export function initGoogleAuthListener(
  onAuthenticated: (profile: GoogleAccountProfile, accessToken: string | null) => void,
  onSignedOut: () => void
): () => void {
  if (Capacitor.isNativePlatform()) {
    if (nativeBridgeProfile) {
      onAuthenticated(nativeBridgeProfile, cachedAccessToken);
    } else {
      onSignedOut();
    }
    return () => {};
  }

  const auth = getFirebaseAuthInstance();
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (!cachedAccessToken && !isSigningIn) {
        onAuthenticated(toGoogleAccountProfile(user), null);
      } else {
        onAuthenticated(toGoogleAccountProfile(user), cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      onSignedOut();
    }
  });
}

async function signInViaAndroidChromeCustomTab(): Promise<{
  profile: GoogleAccountProfile;
  accessToken: string;
}> {
  const serverUrl = getConfiguredAppServerUrl();
  if (!serverUrl) {
    throw new Error(
      'No aplicativo Android, configure primeiro a URL Web publicada do Lifeedy (em Configurações > Sistema > Servidor, ou logo abaixo) para abrir o login Google seguro pelo Chrome.'
    );
  }

  const nonce = generateRandomNonce();
  const bridgeUrl = `${serverUrl}/?mobileGoogleAuth=1&nonce=${encodeURIComponent(nonce)}`;

  return new Promise((resolve, reject) => {
    let settled = false;
    let urlHandle: PluginListenerHandle | null = null;
    let browserHandle: PluginListenerHandle | null = null;
    let cancelGraceTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (cancelGraceTimer) {
        clearTimeout(cancelGraceTimer);
        cancelGraceTimer = null;
      }
      clearTimeout(timeoutId);
      if (urlHandle) void urlHandle.remove();
      if (browserHandle) void browserHandle.remove();
    };

    const finishReject = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(message));
    };

    const finishResolve = (profile: GoogleAccountProfile, accessToken: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      nativeBridgeProfile = profile;
      cachedAccessToken = accessToken;
      void Browser.close().catch(() => {});
      resolve({ profile, accessToken });
    };

    const timeoutId = setTimeout(() => {
      finishReject('Tempo esgotado aguardando o retorno do login com o Google.');
    }, 180_000);

    void Promise.all([
      CapApp.addListener('appUrlOpen', ({ url }) => {
        const parsed = parseMobileGoogleAuthCallbackUrl(url, nonce);
        if (!parsed) return;
        if (parsed.ok && parsed.profile && parsed.accessToken) {
          finishResolve(parsed.profile, parsed.accessToken);
        } else {
          finishReject(parsed.error || 'Falha ao concluir o login com o Google.');
        }
      }),
      Browser.addListener('browserFinished', () => {
        if (settled) return;
        cancelGraceTimer = setTimeout(() => {
          finishReject('Login cancelado antes de concluir a autenticação com o Google.');
        }, 700);
      }),
    ])
      .then(([appListener, browserListener]) => {
        urlHandle = appListener;
        browserHandle = browserListener;
        if (settled) {
          cleanup();
          return;
        }
        return Browser.open({
          url: bridgeUrl,
          toolbarColor: '#1C1715',
          presentationStyle: 'popover',
        });
      })
      .catch((err) => {
        finishReject(
          err instanceof Error
            ? err.message
            : 'Não foi possível abrir o navegador para autenticar com o Google.'
        );
      });
  });
}

export async function signInWithGoogleForDrive(): Promise<{
  profile: GoogleAccountProfile;
  accessToken: string;
}> {
  if (Capacitor.isNativePlatform()) {
    try {
      isSigningIn = true;
      return await signInViaAndroidChromeCustomTab();
    } finally {
      isSigningIn = false;
    }
  }

  const auth = getFirebaseAuthInstance();
  const provider = createGoogleDriveAuthProvider();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'O Google autenticou o usuário, mas não liberou a permissão de acesso ao Google Drive.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return {
      profile: toGoogleAccountProfile(result.user),
      accessToken: cachedAccessToken,
    };
  } catch (err) {
    throw new Error(mapGoogleAuthError(err));
  } finally {
    isSigningIn = false;
  }
}

export async function signOutFromGoogle(): Promise<void> {
  cachedAccessToken = null;
  nativeBridgeProfile = null;
  if (Capacitor.isNativePlatform()) {
    return;
  }
  const auth = getFirebaseAuthInstance();
  await signOut(auth);
}

export function getCachedDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedDriveAccessToken(): void {
  cachedAccessToken = null;
}

function parseDriveFileMeta(raw: Record<string, unknown>): DriveBackupFileMeta | null {
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' && raw.name ? raw.name : DRIVE_BACKUP_FILE_NAME;
  const modifiedTime =
    typeof raw.modifiedTime === 'string' && raw.modifiedTime
      ? raw.modifiedTime
      : new Date().toISOString();
  const sizeNum = typeof raw.size === 'string' ? parseInt(raw.size, 10) : Number(raw.size || 0);
  return {
    id: raw.id,
    name,
    modifiedTime,
    size: Number.isFinite(sizeNum) && sizeNum > 0 ? sizeNum : 0,
  };
}

async function parseDriveErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    if (data?.error?.message) return data.error.message;
  } catch {
    // ignore non-json body
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function findLifeedyDriveBackup(
  accessToken: string,
  fetchFn: typeof fetch = fetch
): Promise<DriveBackupFileMeta | null> {
  if (!accessToken) {
    throw new DriveAuthExpiredError();
  }

  const query = encodeURIComponent(
    `trashed = false and (appProperties has { key='app' and value='${DRIVE_BACKUP_APP_TAG}' } or name = '${DRIVE_BACKUP_FILE_NAME}')`
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,size,appProperties)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&spaces=drive&orderBy=modifiedTime%20desc&pageSize=10&fields=${fields}`;

  const res = await fetchFn(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    clearCachedDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    throw new Error(await parseDriveErrorMessage(res, 'Falha ao consultar arquivos no Google Drive'));
  }

  const data = (await res.json()) as { files?: Array<Record<string, unknown>> };
  const files = Array.isArray(data.files) ? data.files : [];
  for (const file of files) {
    const parsed = parseDriveFileMeta(file);
    if (parsed) return parsed;
  }
  return null;
}

export async function uploadEncryptedBackupToDrive(params: {
  accessToken: string;
  encryptedContent: string;
  existingFileId?: string | null;
  fileName?: string;
  fetchFn?: typeof fetch;
}): Promise<DriveBackupFileMeta> {
  const {
    accessToken,
    encryptedContent,
    existingFileId,
    fileName = DRIVE_BACKUP_FILE_NAME,
    fetchFn = fetch,
  } = params;

  if (!accessToken) {
    throw new DriveAuthExpiredError();
  }

  const boundary = `lifeedy_drive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const metadata = {
    name: fileName,
    mimeType: 'application/octet-stream',
    description: 'Backup cifrado AES-256-GCM do Lifeedy',
    appProperties: {
      app: DRIVE_BACKUP_APP_TAG,
      format: DRIVE_BACKUP_FORMAT_TAG,
    },
  };

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/octet-stream',
    '',
    encryptedContent,
    `--${boundary}--`,
  ].join('\r\n');

  const isUpdate = Boolean(existingFileId);
  const endpoint = isUpdate
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId!)}?uploadType=multipart&fields=id,name,modifiedTime,size`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size';

  const res = await fetchFn(endpoint, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (res.status === 401) {
    clearCachedDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  if (res.status === 404 && isUpdate) {
    return uploadEncryptedBackupToDrive({
      accessToken,
      encryptedContent,
      existingFileId: null,
      fileName,
      fetchFn,
    });
  }

  if (!res.ok) {
    throw new Error(await parseDriveErrorMessage(res, 'Falha ao enviar backup para o Google Drive'));
  }

  const raw = (await res.json()) as Record<string, unknown>;
  const parsed = parseDriveFileMeta(raw);
  if (!parsed) {
    throw new Error('O Google Drive não retornou os dados do arquivo salvo.');
  }
  return parsed;
}

export async function downloadDriveBackupContent(params: {
  accessToken: string;
  fileId: string;
  fetchFn?: typeof fetch;
}): Promise<string> {
  const { accessToken, fileId, fetchFn = fetch } = params;
  if (!accessToken) {
    throw new DriveAuthExpiredError();
  }

  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetchFn(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    clearCachedDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    throw new Error(await parseDriveErrorMessage(res, 'Falha ao baixar backup do Google Drive'));
  }

  return res.text();
}

export async function deleteDriveBackupFile(params: {
  accessToken: string;
  fileId: string;
  fetchFn?: typeof fetch;
}): Promise<void> {
  const { accessToken, fileId, fetchFn = fetch } = params;
  if (!accessToken) {
    throw new DriveAuthExpiredError();
  }

  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const res = await fetchFn(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    clearCachedDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  if (!res.ok && res.status !== 404) {
    throw new Error(await parseDriveErrorMessage(res, 'Falha ao remover backup do Google Drive'));
  }
}
