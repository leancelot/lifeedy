import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearCachedDriveAccessToken,
  deleteDriveBackupFile,
  downloadDriveBackupContent,
  DriveAuthExpiredError,
  DriveBackupFileMeta,
  findLifeedyDriveBackup,
  getCachedDriveAccessToken,
  GoogleAccountProfile,
  initGoogleAuthListener,
  signInWithGoogleForDrive,
  signOutFromGoogle,
  uploadEncryptedBackupToDrive,
} from '../../services/googleDriveBackupService';
import { encryptBackupPayload } from '../../services/encryptedBackupService';
import { recordAppError } from '../../services/errorJournalService';
import { AppDataPayload } from '../../types';
import { serializeAppPayloadSafely } from '../../utils/storageSanitizer';

const DRIVE_AUTOSYNC_STORAGE_KEY = 'lifeedy_drive_autosync_enabled_v1';
const DRIVE_LAST_SYNC_STORAGE_KEY = 'lifeedy_drive_last_sync_at_v1';
const DRIVE_LAST_CHECKSUM_STORAGE_KEY = 'lifeedy_drive_last_checksum_v1';

function readBoolPref(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeBoolPref(key: string, value: boolean): void {
  try {
    if (value) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // ignore storage quota errors
  }
}

function readStringPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStringPref(key: string, value: string | null): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // ignore storage quota errors
  }
}

export interface GoogleDriveBackupState {
  googleUser: GoogleAccountProfile | null;
  hasActiveDriveSession: boolean;
  isAuthBusy: boolean;
  authError: string | null;
  driveBackupFile: DriveBackupFileMeta | null;
  isCheckingDrive: boolean;
  isSyncingDrive: boolean;
  autoSyncEnabled: boolean;
  hasSessionPassphrase: boolean;
  lastSyncedAt: string | null;
  pendingCloudSync: boolean;
  driveError: string | null;
}

interface UseGoogleDriveBackupOptions {
  buildCurrentPayload: () => AppDataPayload;
  appVersion: string;
  contentChecksum: string | null;
  onboardingCompleted: boolean;
  isOnline: boolean;
  onBackupSynced?: (syncedIso: string) => void;
}

export function useGoogleDriveBackup({
  buildCurrentPayload,
  appVersion,
  contentChecksum,
  onboardingCompleted,
  isOnline,
  onBackupSynced,
}: UseGoogleDriveBackupOptions) {
  const [googleUser, setGoogleUser] = useState<GoogleAccountProfile | null>(null);
  const [hasActiveDriveSession, setHasActiveDriveSession] = useState(false);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [driveBackupFile, setDriveBackupFile] = useState<DriveBackupFileMeta | null>(null);
  const [isCheckingDrive, setIsCheckingDrive] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() =>
    readBoolPref(DRIVE_AUTOSYNC_STORAGE_KEY)
  );
  const [hasSessionPassphrase, setHasSessionPassphrase] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() =>
    readStringPref(DRIVE_LAST_SYNC_STORAGE_KEY)
  );
  const [pendingCloudSync, setPendingCloudSync] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Kept strictly in memory for the current session
  const sessionPassphraseRef = useRef<string | null>(null);
  const lastSyncedChecksumRef = useRef<string | null>(readStringPref(DRIVE_LAST_CHECKSUM_STORAGE_KEY));
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const driveBackupFileRef = useRef<DriveBackupFileMeta | null>(null);
  driveBackupFileRef.current = driveBackupFile;

  const refreshDriveBackupFile = useCallback(async (tokenOverride?: string | null) => {
    const token = tokenOverride ?? getCachedDriveAccessToken();
    if (!token) {
      setHasActiveDriveSession(false);
      return null;
    }
    setIsCheckingDrive(true);
    setDriveError(null);
    try {
      const found = await findLifeedyDriveBackup(token);
      setDriveBackupFile(found);
      return found;
    } catch (err: unknown) {
      if (err instanceof DriveAuthExpiredError) {
        setHasActiveDriveSession(false);
      }
      const msg = err instanceof Error ? err.message : 'Erro ao verificar backup no Google Drive.';
      setDriveError(msg);
      recordAppError('googleDrive.findBackup', err);
      return null;
    } finally {
      setIsCheckingDrive(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuthListener(
      (profile, token) => {
        setGoogleUser(profile);
        setAuthError(null);
        const hasToken = Boolean(token);
        setHasActiveDriveSession(hasToken);
        if (hasToken) {
          void refreshDriveBackupFile(token);
        }
      },
      () => {
        setGoogleUser(null);
        setHasActiveDriveSession(false);
        setDriveBackupFile(null);
        sessionPassphraseRef.current = null;
        setHasSessionPassphrase(false);
        setPendingCloudSync(false);
      }
    );
    return unsubscribe;
  }, [refreshDriveBackupFile]);

  const signInWithGoogleAccount = useCallback(async (): Promise<{
    ok: boolean;
    profile?: GoogleAccountProfile;
    driveFile?: DriveBackupFileMeta | null;
    error?: string;
  }> => {
    setIsAuthBusy(true);
    setAuthError(null);
    setDriveError(null);
    try {
      const { profile, accessToken } = await signInWithGoogleForDrive();
      setGoogleUser(profile);
      setHasActiveDriveSession(true);
      const found = await refreshDriveBackupFile(accessToken);
      return { ok: true, profile, driveFile: found };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível entrar com o Google.';
      setAuthError(msg);
      recordAppError('googleAuth.signIn', err);
      return { ok: false, error: msg };
    } finally {
      setIsAuthBusy(false);
    }
  }, [refreshDriveBackupFile]);

  const signOutGoogleAccount = useCallback(async (): Promise<void> => {
    setIsAuthBusy(true);
    setAuthError(null);
    setDriveError(null);
    try {
      await signOutFromGoogle();
      setGoogleUser(null);
      setHasActiveDriveSession(false);
      setDriveBackupFile(null);
      sessionPassphraseRef.current = null;
      setHasSessionPassphrase(false);
      setPendingCloudSync(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar conta Google.';
      setAuthError(msg);
      recordAppError('googleAuth.signOut', err);
    } finally {
      setIsAuthBusy(false);
    }
  }, []);

  const setDriveSessionPassphrase = useCallback((passphrase: string): boolean => {
    const clean = passphrase.trim();
    if (clean.length < 4) {
      setDriveError('Defina uma senha com pelo menos 4 caracteres para cifrar o backup no Drive.');
      return false;
    }
    sessionPassphraseRef.current = clean;
    setHasSessionPassphrase(true);
    setDriveError(null);
    return true;
  }, []);

  const enableDriveAutoSync = useCallback(
    (enabled: boolean, passphrase?: string) => {
      if (enabled && typeof passphrase === 'string' && passphrase.trim().length >= 4) {
        sessionPassphraseRef.current = passphrase.trim();
        setHasSessionPassphrase(true);
      }
      setAutoSyncEnabled(enabled);
      writeBoolPref(DRIVE_AUTOSYNC_STORAGE_KEY, enabled);
      if (!enabled) {
        setPendingCloudSync(false);
      }
      setDriveError(null);
    },
    []
  );

  const saveBackupToDriveNow = useCallback(
    async (
      passphraseOverride?: string
    ): Promise<{ ok: boolean; file?: DriveBackupFileMeta; error?: string }> => {
      const token = getCachedDriveAccessToken();
      if (!token) {
        setHasActiveDriveSession(false);
        const msg = 'Conecte ou reconecte sua conta Google para enviar o backup ao Drive.';
        setDriveError(msg);
        return { ok: false, error: msg };
      }

      const activePassphrase = (passphraseOverride ?? sessionPassphraseRef.current ?? '').trim();
      if (activePassphrase.length < 4) {
        const msg = 'Informe uma senha com pelo menos 4 caracteres para proteger o backup (.lifeedy).';
        setDriveError(msg);
        return { ok: false, error: msg };
      }

      if (passphraseOverride && passphraseOverride.trim().length >= 4) {
        sessionPassphraseRef.current = activePassphrase;
        setHasSessionPassphrase(true);
      }

      if (!isOnline) {
        setPendingCloudSync(true);
        const msg = 'Sem internet no momento. O backup será enviado assim que a conexão voltar.';
        setDriveError(msg);
        return { ok: false, error: msg };
      }

      setIsSyncingDrive(true);
      setDriveError(null);
      try {
        const payload = buildCurrentPayload();
        const { contentChecksum: nextChecksum } = serializeAppPayloadSafely(payload);
        const encryptedContent = await encryptBackupPayload(payload, activePassphrase, appVersion);

        let targetFileId = driveBackupFileRef.current?.id || null;
        if (!targetFileId) {
          const existing = await findLifeedyDriveBackup(token);
          if (existing) targetFileId = existing.id;
        }

        const uploaded = await uploadEncryptedBackupToDrive({
          accessToken: token,
          encryptedContent,
          existingFileId: targetFileId,
        });

        setDriveBackupFile(uploaded);
        const syncedIso = uploaded.modifiedTime || new Date().toISOString();
        setLastSyncedAt(syncedIso);
        writeStringPref(DRIVE_LAST_SYNC_STORAGE_KEY, syncedIso);
        lastSyncedChecksumRef.current = nextChecksum;
        writeStringPref(DRIVE_LAST_CHECKSUM_STORAGE_KEY, nextChecksum);
        setPendingCloudSync(false);
        onBackupSynced?.(syncedIso);
        return { ok: true, file: uploaded };
      } catch (err: unknown) {
        if (err instanceof DriveAuthExpiredError) {
          clearCachedDriveAccessToken();
          setHasActiveDriveSession(false);
          setPendingCloudSync(true);
        }
        const msg =
          err instanceof Error ? err.message : 'Não foi possível salvar o backup no Google Drive.';
        setDriveError(msg);
        recordAppError('googleDrive.uploadBackup', err);
        return { ok: false, error: msg };
      } finally {
        setIsSyncingDrive(false);
      }
    },
    [appVersion, buildCurrentPayload, isOnline, onBackupSynced]
  );

  const downloadDriveBackupForRestore = useCallback(
    async (
      fileIdOverride?: string
    ): Promise<{ ok: boolean; name?: string; size?: number; content?: string; error?: string }> => {
      const token = getCachedDriveAccessToken();
      if (!token) {
        setHasActiveDriveSession(false);
        const msg = 'Conecte sua conta Google antes de restaurar do Drive.';
        setDriveError(msg);
        return { ok: false, error: msg };
      }

      setIsCheckingDrive(true);
      setDriveError(null);
      try {
        let targetMeta = driveBackupFileRef.current;
        if (!targetMeta || (fileIdOverride && targetMeta.id !== fileIdOverride)) {
          targetMeta = await findLifeedyDriveBackup(token);
          setDriveBackupFile(targetMeta);
        }
        const targetId = fileIdOverride || targetMeta?.id;
        if (!targetId) {
          const msg = 'Nenhum arquivo Lifeedy_Backup.lifeedy encontrado no seu Google Drive.';
          setDriveError(msg);
          return { ok: false, error: msg };
        }

        const content = await downloadDriveBackupContent({
          accessToken: token,
          fileId: targetId,
        });

        return {
          ok: true,
          name: targetMeta?.name || 'Lifeedy_Backup.lifeedy',
          size: targetMeta?.size || content.length,
          content,
        };
      } catch (err: unknown) {
        if (err instanceof DriveAuthExpiredError) {
          clearCachedDriveAccessToken();
          setHasActiveDriveSession(false);
        }
        const msg =
          err instanceof Error ? err.message : 'Erro ao baixar o backup do Google Drive.';
        setDriveError(msg);
        recordAppError('googleDrive.downloadBackup', err);
        return { ok: false, error: msg };
      } finally {
        setIsCheckingDrive(false);
      }
    },
    []
  );

  const deleteDriveBackupNow = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const token = getCachedDriveAccessToken();
    const targetId = driveBackupFileRef.current?.id;
    if (!token) {
      setHasActiveDriveSession(false);
      return { ok: false, error: 'Reconecte sua conta Google para remover o arquivo do Drive.' };
    }
    if (!targetId) {
      setDriveBackupFile(null);
      return { ok: true };
    }

    setIsSyncingDrive(true);
    setDriveError(null);
    try {
      await deleteDriveBackupFile({ accessToken: token, fileId: targetId });
      setDriveBackupFile(null);
      lastSyncedChecksumRef.current = null;
      writeStringPref(DRIVE_LAST_CHECKSUM_STORAGE_KEY, null);
      setPendingCloudSync(false);
      return { ok: true };
    } catch (err: unknown) {
      if (err instanceof DriveAuthExpiredError) {
        clearCachedDriveAccessToken();
        setHasActiveDriveSession(false);
      }
      const msg =
        err instanceof Error ? err.message : 'Erro ao excluir arquivo do Google Drive.';
      setDriveError(msg);
      recordAppError('googleDrive.deleteBackup', err);
      return { ok: false, error: msg };
    } finally {
      setIsSyncingDrive(false);
    }
  }, []);

  const resetLocalDriveSyncState = useCallback(() => {
    setAutoSyncEnabled(false);
    writeBoolPref(DRIVE_AUTOSYNC_STORAGE_KEY, false);
    setPendingCloudSync(false);
    lastSyncedChecksumRef.current = null;
    writeStringPref(DRIVE_LAST_CHECKSUM_STORAGE_KEY, null);
    setLastSyncedAt(null);
    writeStringPref(DRIVE_LAST_SYNC_STORAGE_KEY, null);
  }, []);

  // Sincronização automática após alterações (quando conectado, online e com senha na sessão)
  useEffect(() => {
    if (!onboardingCompleted || !autoSyncEnabled || !contentChecksum) return;

    const needsSync =
      pendingCloudSync || lastSyncedChecksumRef.current !== contentChecksum;
    if (!needsSync) return;

    if (!isOnline || !hasActiveDriveSession || !hasSessionPassphrase) {
      setPendingCloudSync(true);
      return;
    }

    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
    }

    autoSyncTimerRef.current = setTimeout(() => {
      void saveBackupToDriveNow();
    }, 3500);

    return () => {
      if (autoSyncTimerRef.current) {
        clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [
    autoSyncEnabled,
    contentChecksum,
    hasActiveDriveSession,
    hasSessionPassphrase,
    isOnline,
    onboardingCompleted,
    pendingCloudSync,
    saveBackupToDriveNow,
  ]);

  const googleDriveState: GoogleDriveBackupState = {
    googleUser,
    hasActiveDriveSession,
    isAuthBusy,
    authError,
    driveBackupFile,
    isCheckingDrive,
    isSyncingDrive,
    autoSyncEnabled,
    hasSessionPassphrase,
    lastSyncedAt,
    pendingCloudSync,
    driveError,
  };

  return {
    googleDriveState,
    signInWithGoogleAccount,
    signOutGoogleAccount,
    refreshDriveBackupFile,
    setDriveSessionPassphrase,
    enableDriveAutoSync,
    saveBackupToDriveNow,
    downloadDriveBackupForRestore,
    deleteDriveBackupNow,
    resetLocalDriveSyncState,
  };
}
